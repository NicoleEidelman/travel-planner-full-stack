const fetch = require('node-fetch');
const logger = require('../config/logger');

const ORS_KEY = process.env.ORS_API_KEY || '';
if (!ORS_KEY) {
  logger.warn('Missing ORS_API_KEY - route planning will fail');
}

// --- generic fetch with retry ---
async function fetchWithRetry(url, options = {}, retries = 2) {
  for (let i = 0; i <= retries; i++) {
    try {
      const res = await fetch(url, options);
      if (!res.ok) throw new Error(`HTTP ${res.status}: ${await res.text()}`);
      return await res.json();
    } catch (err) {
      logger.warn(`Fetch attempt ${i + 1} failed`, {
        error: err.message,
        url: url.split('?')[0],
      });
      if (i === retries) throw err;
      await new Promise(r => setTimeout(r, 1000 * (i + 1)));
    }
  }
}

// --- geocode (ORS Pelias) ---
async function geocodeCity(cityName) {
  const url = `https://api.openrouteservice.org/geocode/search?api_key=${ORS_KEY}&text=${encodeURIComponent(cityName)}&size=1`;
  try {
    const data = await fetchWithRetry(url, { headers: { Accept: 'application/json' } });
    if (!data.features?.length) throw new Error(`No results for "${cityName}"`);
    const feature = data.features[0];
    const [lon, lat] = feature.geometry.coordinates;
    const label = feature.properties.label || cityName;
    logger.info('Geocoding successful', { query: cityName, result: label });
    return { lat, lon, label };
  } catch (e) {
    logger.error('Geocoding failed', { error: e.message, city: cityName });
    throw new Error(`Failed to geocode "${cityName}": ${e.message}`);
  }
}

// --- low-level directions request ---
async function requestRoute(profile, coordinates, { options } = {}) {
  const url = `https://api.openrouteservice.org/v2/directions/${profile}`;
  const body = {
    coordinates,
    ...(options ? { options } : {}),
  };

  const res = await fetch(url, {
    method: 'POST',
    headers: {
      Authorization: ORS_KEY, // בלי "Bearer "
      'Content-Type': 'application/json',
      Accept: 'application/json',
    },
    body: JSON.stringify(body),
  });

  if (!res.ok) {
    const txt = await res.text();
    throw new Error(`ORS routing failed: ${res.status} - ${txt}`);
  }
  const data = await res.json();
  if (!data.features?.length) throw new Error('No route found');
  return data.features[0];
}

// --- waypoints generator for hiking (רדיוס מעט קטן יותר להפחתת כשלים) ---
async function generateHikingWaypoints(center, targetKm = 8) {
  const points = [];
  const num = 6;
  const baseRadiusKm = targetKm / (2.5 * Math.PI); // מעט קטן יותר מהגרסה הקודמת

  for (let i = 0; i < num; i++) {
    const angle = (2 * Math.PI * i) / num;
    const r = baseRadiusKm * (0.85 + Math.random() * 0.4);
    const dLat = (r / 111) * Math.cos(angle);
    const dLon = (r / (111 * Math.cos(center.lat * Math.PI / 180))) * Math.sin(angle);
    points.push({ lat: center.lat + dLat, lon: center.lon + dLon });
  }
  return points;
}

// --- hiking loop (תיקון: משתמשים ב-foot-hiking ומחזירים מספרים) ---
// --- hiking loop: try foot-hiking, then fallback to foot-walking before final fallback ---
async function buildHikeLoop(start) {
  try {
    logger.info('Building hiking loop', { start: start.label });

    // ניסיון 1: foot-walking ~8km
    let feature;
    try {
      feature = await requestRoundTrip('foot-walking', start, 8000);
    } catch (e1) {
      logger.warn('foot-walking round_trip failed, retrying with foot-hiking', { error: e1.message, start: start.label });
      // ניסיון 2: foot-hiking ~8km
      feature = await requestRoundTrip('foot-hiking', start, 8000);
    }

    // וולידציה על המרחק; אם לא בטווח – ניסיון עדין לכוון
    const seg = feature.properties.segments?.[0] || {};
    let distanceKm = (seg.distance || 0) / 1000;
    let durationMin = Math.round((seg.duration || 0) / 60);

    if (distanceKm < 5 || distanceKm > 15) {
      const target = distanceKm < 5 ? 6000 : 12000; // לכוון לטווח 5–15
      logger.warn('Adjusting round_trip length', { currentKm: distanceKm.toFixed(1), targetMeters: target });
      feature = await requestRoundTrip(feature.properties.profile || 'foot-walking', start, target);
      const seg2 = feature.properties.segments?.[0] || {};
      distanceKm = (seg2.distance || 0) / 1000;
      durationMin = Math.round((seg2.duration || 0) / 60);
    }

    if (distanceKm < 5 || distanceKm > 15) {
      throw new Error(`Route outside hiking range (${distanceKm.toFixed(1)} km)`);
    }

    logger.info('Hiking loop created successfully', {
      distance: `${distanceKm.toFixed(1)}km`,
      duration: `${durationMin}min`,
    });

    return [{
      day: 1,
      distanceKm: Number(distanceKm.toFixed(1)),
      durationMin,
      geometry: feature.geometry,
      description: `Hiking loop in ${start.label}`,
    }];
  } catch (e) {
    logger.warn('Hiking loop creation failed', { error: e.message, start: start.label });
    throw e; // ישאר ה-fallback הכללי למעלה
  }
}

// --- single route helper ---
async function createSingleRoute(startPoint, endPoint, profile) {
  const coords = [
    [startPoint.lon, startPoint.lat],
    [endPoint.lon, endPoint.lat],
  ];

  const options = profile === 'cycling-regular' ? { avoid_features: ['ferries'] } : undefined;

  const feature = await requestRoute(profile, coords, { options });
  return feature;
}

// --- bike, two days (תיקון: מספרים) ---
async function buildBikeTwoDays(start) {
  try {
    logger.info('Building bike route (2 days)', { start: start.label });

    const target = 45; // km
    const angle = Math.random() * 2 * Math.PI;
    const dLat = (target / 111) * Math.cos(angle);
    const dLon = (target / (111 * Math.cos(start.lat * Math.PI / 180))) * Math.sin(angle);
    const mid = { lat: start.lat + dLat, lon: start.lon + dLon };

    const day1 = await createSingleRoute(start, mid, 'cycling-regular');
    const day2 = await createSingleRoute(mid, start, 'cycling-regular');

    const seg1 = day1.properties.segments?.[0] || {};
    const seg2 = day2.properties.segments?.[0] || {};

    const d1 = (seg1.distance || 0) / 1000;
    const t1 = Math.round((seg1.duration || 0) / 60);
    const d2 = (seg2.distance || 0) / 1000;
    const t2 = Math.round((seg2.duration || 0) / 60);

    logger.info('Bike route created successfully', {
      day1: `${d1.toFixed(1)}km`,
      day2: `${d2.toFixed(1)}km`,
      totalDistance: `${(d1 + d2).toFixed(1)}km`,
    });

    return [
      {
        day: 1,
        distanceKm: Number(d1.toFixed(1)),
        durationMin: t1,
        geometry: day1.geometry,
        description: `Cycling from ${start.label} - Day 1`,
      },
      {
        day: 2,
        distanceKm: Number(d2.toFixed(1)),
        durationMin: t2,
        geometry: day2.geometry,
        description: `Return to ${start.label} - Day 2`,
      },
    ];
  } catch (e) {
    logger.error('Bike route creation failed', { error: e.message, start: start.label });
    throw e;
  }
}

// --- fallback straight line ---
function buildOutAndBackFallback(start, { type = 'hiking', km = 8 } = {}) {
  logger.info('Using fallback route generation', { type, distance: `${km}km` });

  const half = km / 2;
  const bearing = Math.random() * 2 * Math.PI;

  const endLat = start.lat + (half / 111) * Math.cos(bearing);
  const endLon = start.lon + (half / (111 * Math.cos(start.lat * Math.PI / 180))) * Math.sin(bearing);

  const duration = type === 'bike' ? Math.round(km * 3) : Math.round(km * 12);

  return [
    {
      day: 1,
      distanceKm: Number(km),
      durationMin: duration,
      geometry: {
        type: 'LineString',
        coordinates: [
          [start.lon, start.lat],
          [endLon, endLat],
          [start.lon, start.lat],
        ],
      },
      description: `${type === 'bike' ? 'Cycling' : 'Hiking'} route in ${start.label} (fallback)`,
    },
  ];
}
async function requestRoundTrip(profile, start, meters, seed = Math.floor(Math.random()*10000)) {
  const url = `https://api.openrouteservice.org/v2/directions/${profile}`;
  const body = {
    coordinates: [[start.lon, start.lat]],
    options: { round_trip: { length: Math.max(3000, Math.min(meters, 20000)), seed } } // 3–20km
  };
  const res = await fetch(url, {
    method: 'POST',
    headers: {
      Authorization: ORS_KEY,
      'Content-Type': 'application/json',
      Accept: 'application/json',
    },
    body: JSON.stringify(body),
  });
  if (!res.ok) throw new Error(`ORS round_trip failed: ${res.status} - ${await res.text()}`);
  const data = await res.json();
  if (!data.features?.length) throw new Error('No round_trip route found');
  return data.features[0];
}

module.exports = {
  geocodeCity,
  buildHikeLoop,
  buildBikeTwoDays,
  buildOutAndBackFallback,
};





// backend/services/orsService.js
/*

const fetch = require('node-fetch');

const logger = require('../config/logger');

const ORS_KEY = process.env.ORS_API_KEY || '';
if (!ORS_KEY) {
  logger.warn('Missing ORS_API_KEY - route planning will fail');
}



// --- generic fetch with retry ---
async function fetchWithRetry(url, options = {}, retries = 2) {
  for (let i = 0; i <= retries; i++) {
    try {
      const res = await fetch(url, options);
      if (!res.ok) throw new Error(`HTTP ${res.status}: ${await res.text()}`);
      return await res.json();
    } catch (err) {
      logger.warn(`Fetch attempt ${i + 1} failed`, {
        error: err.message,
        url: url.split('?')[0],
      });
      if (i === retries) throw err;
      await new Promise(r => setTimeout(r, 1000 * (i + 1)));
    }
  }
}

// --- geocode (ORS Pelias) ---
async function geocodeCity(cityName) {
  const url = `https://api.openrouteservice.org/geocode/search?api_key=${ORS_KEY}&text=${encodeURIComponent(cityName)}&size=1`;
  try {
    const data = await fetchWithRetry(url, { headers: { Accept: 'application/json' } });
    if (!data.features?.length) throw new Error(`No results for "${cityName}"`);
    const feature = data.features[0];
    const [lon, lat] = feature.geometry.coordinates;
    const label = feature.properties.label || cityName;
    logger.info('Geocoding successful', { query: cityName, result: label });
    return { lat, lon, label };
  } catch (e) {
    logger.error('Geocoding failed', { error: e.message, city: cityName });
    throw new Error(`Failed to geocode "${cityName}": ${e.message}`);
  }
}

/* =========================
   Directions helpers (V2)
   ========================= */

// NOTE: ב־ORS לא שמים "Bearer " לפני המפתח.
// וגם לא שולחים profile/format בתוך ה־body.
// פרופיל נמצא ב־URL, ו־JSON מוחזר כברירת־מחדל.
/*
async function requestRoute(profile, coordinates, { options } = {}) {
  const url = `https://api.openrouteservice.org/v2/directions/${profile}`;
  const body = {
    coordinates,
    // אל תוסיפו כאן: profile, format, instructions, elevation — ברירת מחדל מספיקה
    // options: רק מה שתואם לפרופיל
    ...(options ? { options } : {}),
  };

  const res = await fetch(url, {
    method: 'POST',
    headers: {
      Authorization: ORS_KEY,          // <— בלי "Bearer "
      'Content-Type': 'application/json',
      Accept: 'application/json',
    },
    body: JSON.stringify(body),
  });

  if (!res.ok) {
    const txt = await res.text();
    throw new Error(`ORS routing failed: ${res.status} - ${txt}`);
  }
  const data = await res.json();
  if (!data.features?.length) throw new Error('No route found');
  return data.features[0];
}

// מעט לוגיקה לבניית נקודות הליכה בסביבה
async function generateHikingWaypoints(center, targetKm = 8) {
  const points = [];
  const num = 6;
  const baseRadiusKm = targetKm / (2 * Math.PI); // רדיוס קטן יותר כדי להישאר קרוב-יבשה

  for (let i = 0; i < num; i++) {
    const angle = (2 * Math.PI * i) / num;
    const r = baseRadiusKm * (0.8 + Math.random() * 0.5);
    const dLat = (r / 111) * Math.cos(angle);
    const dLon = (r / (111 * Math.cos(center.lat * Math.PI / 180))) * Math.sin(angle);
    points.push({ lat: center.lat + dLat, lon: center.lon + dLon });
  }
  return points;
}

// --- hiking loop ---
async function buildHikeLoop(start) {
  try {
    logger.info('Building hiking loop', { start: start.label });

    const waypoints = await generateHikingWaypoints(start, 8);
    const coords = [
      [start.lon, start.lat],
      ...waypoints.map(p => [p.lon, p.lat]),
      [start.lon, start.lat],
    ];

    // ל־foot-walking לא שולחים avoid_features לא חוקיים (כמו 'highways').
    // אפשר להשאיר בלי options, או לכל היותר להימנע מ־ferries (גם זה לא חובה להליכה).
    const feature = await requestRoute('foot-walking', coords, {
      options: undefined,
    });

    const seg = feature.properties.segments?.[0] || {};
    const distanceKm = (seg.distance || 0) / 1000;
    const durationMin = Math.round((seg.duration || 0) / 60);

    if (distanceKm < 5) throw new Error('Route too short');
    if (distanceKm > 15) throw new Error('Route too long for hiking');

    logger.info('Hiking loop created successfully', {
      distance: `${distanceKm.toFixed(1)}km`,
      duration: `${durationMin}min`,
      waypoints: waypoints.length,
    });

    return [
      {
        day: 1,
        distanceKm: distanceKm.toFixed(1),
        durationMin,
        geometry: feature.geometry,
        description: `Hiking loop in ${start.label}`,
      },
    ];
  } catch (e) {
    logger.error('Hiking loop creation failed', { error: e.message, start: start.label });
    throw e;
  }
}

// --- single route helper ---
async function createSingleRoute(startPoint, endPoint, profile) {
  const coords = [
    [startPoint.lon, startPoint.lat],
    [endPoint.lon, endPoint.lat],
  ];

  // באופניים אפשר להימנע ממעבורות; בהליכה אין צורך לשלוח כלום.
  const options =
    profile === 'cycling-regular'
      ? { avoid_features: ['ferries'] }
      : undefined;

  const feature = await requestRoute(profile, coords, { options });
  return feature;
}

// --- bike, two days ---
async function buildBikeTwoDays(start) {
  try {
    logger.info('Building bike route (2 days)', { start: start.label });

    // יעד אקראי ~45 ק״מ
    const target = 45; // km
    const angle = Math.random() * 2 * Math.PI;
    const dLat = (target / 111) * Math.cos(angle);
    const dLon = (target / (111 * Math.cos(start.lat * Math.PI / 180))) * Math.sin(angle);
    const mid = { lat: start.lat + dLat, lon: start.lon + dLon };

    const day1 = await createSingleRoute(start, mid, 'cycling-regular');
    const day2 = await createSingleRoute(mid, start, 'cycling-regular');

    const seg1 = day1.properties.segments?.[0] || {};
    const seg2 = day2.properties.segments?.[0] || {};

    const d1 = (seg1.distance || 0) / 1000;
    const t1 = Math.round((seg1.duration || 0) / 60);
    const d2 = (seg2.distance || 0) / 1000;
    const t2 = Math.round((seg2.duration || 0) / 60);

    logger.info('Bike route created successfully', {
      day1: `${d1.toFixed(1)}km`,
      day2: `${d2.toFixed(1)}km`,
      totalDistance: `${(d1 + d2).toFixed(1)}km`,
    });

    return [
      {
        day: 1,
        distanceKm: d1.toFixed(1),
        durationMin: t1,
        geometry: day1.geometry,
        description: `Cycling from ${start.label} - Day 1`,
      },
      {
        day: 2,
        distanceKm: d2.toFixed(1),
        durationMin: t2,
        geometry: day2.geometry,
        description: `Return to ${start.label} - Day 2`,
      },
    ];
  } catch (e) {
    logger.error('Bike route creation failed', { error: e.message, start: start.label });
    throw e;
  }
}

// --- fallback straight line (as last resort) ---
function buildOutAndBackFallback(start, { type = 'hiking', km = 8 } = {}) {
  logger.info('Using fallback route generation', { type, distance: `${km}km` });

  const half = km / 2;
  const bearing = Math.random() * 2 * Math.PI;

  const endLat = start.lat + (half / 111) * Math.cos(bearing);
  const endLon = start.lon + (half / (111 * Math.cos(start.lat * Math.PI / 180))) * Math.sin(bearing);

  const duration = type === 'bike' ? Math.round(km * 3) : Math.round(km * 12);

  return [
    {
      day: 1,
      distanceKm: km.toString(),
      durationMin: duration,
      geometry: {
        type: 'LineString',
        coordinates: [
          [start.lon, start.lat],
          [endLon, endLat],
          [start.lon, start.lat],
        ],
      },
      description: `${type === 'bike' ? 'Cycling' : 'Hiking'} route in ${start.label} (fallback)`,
    },
  ];
}

module.exports = {
  geocodeCity,
  buildHikeLoop,
  buildBikeTwoDays,
  buildOutAndBackFallback,
};*/
