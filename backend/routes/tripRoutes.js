// backend/routes/tripRoutes.js

const express = require('express');
const router = express.Router();
const Trip = require('../models/Trip');
const protect = require('../middleware/authMiddleware');
const { tripPlanValidation, createTripValidation, validateRouteDistance } = require('../middleware/validation');
const logger = require('../config/logger');

const {
  buildHikeLoop,
  buildBikeTwoDays,
  buildOutAndBackFallback,
} = require('../services/orsService');

const { geocodeCityWithTranslation } = require('../services/geocodeWithTranslation');
const { getThreeDayForecast } = require('../services/weatherService');

const fetch = require('node-fetch');
const { randomUUID } = require('crypto');

// OpenAI optional (for textual description)
let getTripPlanFromOpenAI;
try { ({ getTripPlanFromOpenAI } = require('../services/openaiService')); }
catch { /* continue without description */ }

/* ============== Helpers ============== */
function normalizeType(input) {
  const t = (input || '').toString().toLowerCase().trim();
  if (['bike', 'bicycle', 'cycling'].includes(t)) return 'bike';
  return 'hiking';
}

// Haversine distance in km
function haversineKm(a, b) {
  const R = 6371;
  const toRad = d => (d * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLon = toRad(b.lon - a.lon);
  const lat1 = toRad(a.lat);
  const lat2 = toRad(b.lat);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

/**
 * Improved destination resolution (כפי שהיה)
 */
async function resolveStartFromInput(q) {
  logger.info('Resolving start location', { query: q });

  const primary = await geocodeCityWithTranslation(q);
  logger.info('Primary geocoding result', {
    query: q,
    result: primary.label,
    country: primary.countryEn
  });

  const queryLower = q.toLowerCase().trim();
  const isLikelyCountry = (
    queryLower.length <= 15 &&
    !queryLower.includes('city') &&
    !queryLower.includes('town') &&
    !queryLower.includes(' ') &&
    primary.countryEn &&
    (primary.label.toLowerCase().includes(queryLower) ||
     primary.countryEn.toLowerCase().includes(queryLower))
  );

  if (isLikelyCountry) {
    try {
      logger.info('Attempting capital lookup for country', { query: q });
      const capitalTry = await geocodeCityWithTranslation(`${primary.countryEn} capital city`);
      const dist = haversineKm(primary, capitalTry);

      if (dist > 50 && capitalTry.countryCode === primary.countryCode) {
        logger.info('Using capital city instead of country center', {
          original: primary.label,
          capital: capitalTry.label,
          distance: `${dist.toFixed(1)}km`
        });
        return capitalTry;
      } else {
        logger.info('Keeping original result - capital not suitable', {
          distance: `${dist.toFixed(1)}km`,
          samePrimary: dist <= 50
        });
      }
    } catch (capitalErr) {
      logger.warn('Capital lookup failed, using primary result', {
        error: capitalErr.message
      });
    }
  } else {
    logger.info('Query appears to be city name, skipping capital lookup', {
      query: q,
      reason: 'specific_location'
    });
  }

  return primary;
}

/* ====== Core planner (DRY) ====== */
async function planTripCore(cityRaw, typeRaw, userIdForLog) {
  const type = normalizeType(typeRaw);
  logger.info('Route planning request', { city: cityRaw, type, userId: userIdForLog || null });

  const start = await resolveStartFromInput(cityRaw);

  let days;
  try {
    days = (type === 'bike') ? await buildBikeTwoDays(start) : await buildHikeLoop(start);

    // Validate route distances
    days.forEach(day => validateRouteDistance(day, type));

  } catch (planErr) {
    logger.warn('Primary route failed, using fallback', {
      error: planErr.message,
      city: cityRaw,
      type
    });
    const km = (type === 'bike') ? 20 : 8;
    days = buildOutAndBackFallback(start, { type, km });
  }

  // Generate trip description
  let planText = '';
  if (getTripPlanFromOpenAI) {
    try {
      planText = await getTripPlanFromOpenAI(start.label, type);
      logger.info('Trip description generated', { city: start.label });
    }
    catch (e) {
      logger.warn('Trip description generation failed', { error: e.message });
    }
  }

  // Weather (best effort)
  let forecast = [];
  try {
    forecast = await getThreeDayForecast(start.lat, start.lon, { lang: 'en' });
  } catch (wErr) {
    logger.warn('Weather fetch failed', { error: wErr.message });
  }

  logger.info('Route planning completed successfully', {
    city: start.label,
    daysCount: days.length,
    userId: userIdForLog || null
  });

  return {
    city: start.label,
    type,
    start,
    days,
    plan: planText,
    weather: { forecast }
  };
}

/* ========== Test route (public) ========== */
router.get('/test-ors', async (req, res) => {
  try {
    const cityRaw = req.query.city || 'Jerusalem';
    const type = normalizeType(req.query.type || 'hiking');
    const result = await planTripCore(cityRaw, type, null);
    return res.json(result);
  } catch (err) {
    logger.error('Test ORS failed', { error: err.message });
    return res.status(500).json({ message: 'ORS test failed', detail: err.message });
  }
});

/* ========== Place photo (public) – sessiontoken + status checks ========== */
router.get('/place-photo', async (req, res) => {
  try {
    const GOOGLE_PLACES_API_KEY = process.env.GOOGLE_PLACES_API_KEY || '';
    if (!GOOGLE_PLACES_API_KEY) {
      return res.status(500).json({ message: 'Missing GOOGLE_PLACES_API_KEY in env' });
    }

    const cityRaw = (req.query.city || '').trim();
    if (!cityRaw) return res.status(400).json({ message: 'city is required' });

    logger.info('Fetching place photo', { city: cityRaw });

    const sessiontoken = (typeof randomUUID === 'function' ? randomUUID() : Math.random().toString(36).slice(2));

    // 1) Autocomplete
    const autoUrl =
      `https://maps.googleapis.com/maps/api/place/autocomplete/json` +
      `?input=${encodeURIComponent(cityRaw)}&types=(cities)&key=${GOOGLE_PLACES_API_KEY}&sessiontoken=${sessiontoken}`;
    const autoResp = await fetch(autoUrl, { headers: { accept: 'application/json' } });
    const autoJson = await autoResp.json();

    if (autoJson.status !== 'OK' || !autoJson.predictions?.length) {
      return res.status(404).json({ message: `City not found (autocomplete): ${autoJson.status}` });
    }

    const placeId = autoJson.predictions[0].place_id;

    // 2) Details (photos)
    const detailsUrl =
      `https://maps.googleapis.com/maps/api/place/details/json` +
      `?place_id=${encodeURIComponent(placeId)}&fields=photo,name,formatted_address&key=${GOOGLE_PLACES_API_KEY}&sessiontoken=${sessiontoken}`;
    const detailsResp = await fetch(detailsUrl, { headers: { accept: 'application/json' } });
    const detailsJson = await detailsResp.json();

    if (detailsJson.status !== 'OK') {
      return res.status(404).json({ message: `Place details failed: ${detailsJson.status}` });
    }

    const photoRef = detailsJson?.result?.photos?.[0]?.photo_reference;
    if (!photoRef) {
      return res.status(404).json({ message: 'Photo not found (details)' });
    }

    // 3) Photo URL
    const photoUrl =
      `https://maps.googleapis.com/maps/api/place/photo?maxwidth=1280&photoreference=${encodeURIComponent(photoRef)}&key=${GOOGLE_PLACES_API_KEY}`;

    const cityLabel = detailsJson?.result?.name || cityRaw;

    logger.info('Place photo retrieved successfully', { city: cityLabel });

    return res.json({
      city: cityLabel,
      coverImageUrl: photoUrl,
    });
  } catch (err) {
    logger.error('Place photo error', { error: err.message });
    return res.status(500).json({ message: err.message || 'Server error' });
  }
});

/* ========== API for route planning (protected) — /plan ========== */
router.post('/plan', protect, tripPlanValidation, async (req, res) => {
  try {
    const { city, type } = req.body;
    const result = await planTripCore(city, type, req.user ? String(req.user._id) : null);
    return res.json(result);
  } catch (err) {
    logger.error('Route planning failed', {
      error: err.message,
      userId: req.user ? String(req.user._id) : null
    });
    return res.status(500).json({ message: err.message || 'Server error' });
  }
});

/* ========== /generate (compat) – ממחזר את אותה לוגיקה ========== */
router.post('/generate', protect, tripPlanValidation, async (req, res) => {
  try {
    const { city, type } = req.body;
    const result = await planTripCore(city, type, req.user ? String(req.user._id) : null);
    return res.json(result);
  } catch (err) {
    logger.error('Route generation failed', {
      error: err.message,
      userId: req.user ? String(req.user._id) : null
    });
    return res.status(500).json({ message: 'Failed to generate route', detail: err.message });
  }
});

/* ========== CRUD Operations ========== */
router.post('/', protect, createTripValidation, async (req, res) => {
  const { title, destinations } = req.body;

  try {
    logger.info('Creating new trip', {
      title,
      destinationsCount: destinations.length,
      userId: req.user ? String(req.user._id) : null
    });

    const newTrip = new Trip({ user: req.user._id, title, destinations });
    const savedTrip = await newTrip.save();

    logger.info('Trip created successfully', {
      tripId: String(savedTrip._id),
      userId: req.user ? String(req.user._id) : null
    });

    return res.status(201).json(savedTrip);
  } catch (err) {
    logger.error('Create trip error', {
      error: err.message,
      userId: req.user ? String(req.user._id) : null
    });
    return res.status(500).json({ message: 'Server error' });
  }
});

router.get('/', protect, async (req, res) => {
  try {
    logger.info('Fetching trips', { userId: req.user ? String(req.user._id) : null });
    const trips = await Trip.find({ user: req.user._id });
    return res.json(trips);
  } catch (err) {
    logger.error('Get trips error', {
      error: err.message,
      userId: req.user ? String(req.user._id) : null
    });
    return res.status(500).json({ message: 'Server error' });
  }
});

router.get('/:id', protect, async (req, res) => {
  try {
    const trip = await Trip.findOne({ _id: req.params.id, user: req.user._id });
    if (!trip) {
      logger.warn('Trip not found', {
        tripId: req.params.id,
        userId: req.user ? String(req.user._id) : null
      });
      return res.status(404).json({ message: 'Trip not found' });
    }
    return res.json(trip);
  } catch (err) {
    logger.error('Get trip error', {
      error: err.message,
      tripId: req.params.id,
      userId: req.user ? String(req.user._id) : null
    });
    return res.status(500).json({ message: 'Server error' });
  }
});

router.put('/:id', protect, createTripValidation, async (req, res) => {
  const { title, destinations } = req.body;

  try {
    const trip = await Trip.findById(req.params.id);
    if (!trip) {
      return res.status(404).json({ message: 'Trip not found' });
    }
    if (String(trip.user) !== String(req.user._id)) {
      logger.warn('Unauthorized trip update attempt', {
        tripId: req.params.id,
        userId: req.user ? String(req.user._id) : null,
        tripOwner: String(trip.user)
      });
      return res.status(403).json({ message: 'Not authorized to update this trip' });
    }

    trip.title = title;
    trip.destinations = destinations;
    const updated = await trip.save();

    logger.info('Trip updated successfully', {
      tripId: req.params.id,
      userId: req.user ? String(req.user._id) : null
    });

    return res.json(updated);
  } catch (err) {
    logger.error('Update trip error', {
      error: err.message,
      tripId: req.params.id,
      userId: req.user ? String(req.user._id) : null
    });
    return res.status(500).json({ message: 'Server error' });
  }
});

router.delete('/:id', protect, async (req, res) => {
  try {
    const trip = await Trip.findById(req.params.id);
    if (!trip) {
      return res.status(404).json({ message: 'Trip not found' });
    }
    if (String(trip.user) !== String(req.user._id)) {
      logger.warn('Unauthorized trip deletion attempt', {
        tripId: req.params.id,
        userId: req.user ? String(req.user._id) : null,
        tripOwner: String(trip.user)
      });
      return res.status(403).json({ message: 'Not authorized to delete this trip' });
    }

    await trip.deleteOne();

    logger.info('Trip deleted successfully', {
      tripId: req.params.id,
      userId: req.user ? String(req.user._id) : null
    });

    return res.json({ message: 'Trip deleted successfully' });
  } catch (err) {
    logger.error('Delete trip error', {
      error: err.message,
      tripId: req.params.id,
      userId: req.user ? String(req.user._id) : null
    });
    return res.status(500).json({ message: 'Server error' });
  }
});

module.exports = router;






/*
const express = require('express');
const router = express.Router();
const Trip = require('../models/Trip');
const protect = require('../middleware/authMiddleware');
const { tripPlanValidation, createTripValidation, validateRouteDistance } = require('../middleware/validation');
const logger = require('../config/logger');

const {
  buildHikeLoop,
  buildBikeTwoDays,
  buildOutAndBackFallback,
} = require('../services/orsService');

const { geocodeCityWithTranslation } = require('../services/geocodeWithTranslation');
const { getThreeDayForecast } = require('../services/weatherService');

const fetch = require('node-fetch');
/
// OpenAI optional (for textual description)
let getTripPlanFromOpenAI;
try { ({ getTripPlanFromOpenAI } = require('../services/openaiService')); }
catch { /* continue without description */ 
/*
}

/* ============== Helpers ============== */
/*
function normalizeType(input) {
  const t = (input || '').toString().toLowerCase().trim();
  if (['bike', 'bicycle', 'cycling'].includes(t)) return 'bike';
  return 'hiking';
}

// Haversine distance in km
function haversineKm(a, b) {
  const R = 6371;
  const toRad = d => (d * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLon = toRad(b.lon - a.lon);
  const lat1 = toRad(a.lat);
  const lat2 = toRad(b.lat);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

/**
 * FIXED: Improved destination resolution
 * Only try capital lookup for country names, not city names
 */
/*
async function resolveStartFromInput(q) {
  logger.info('Resolving start location', { query: q });
  
  const primary = await geocodeCityWithTranslation(q);
  logger.info('Primary geocoding result', { 
    query: q, 
    result: primary.label,
    country: primary.countryEn 
  });

  // Only try capital lookup if:
  // 1. The query is very short (likely a country name)
  // 2. OR the result label is the same as country name
  // 3. AND the query doesn't contain obvious city indicators
  
  const queryLower = q.toLowerCase().trim();
  const isLikelyCountry = (
    queryLower.length <= 15 && // Short queries are more likely countries
    !queryLower.includes('city') &&
    !queryLower.includes('town') &&
    !queryLower.includes(' ') && // Single word is more likely a country
    primary.countryEn && 
    (primary.label.toLowerCase().includes(queryLower) || 
     primary.countryEn.toLowerCase().includes(queryLower))
  );

  if (isLikelyCountry) {
    try {
      logger.info('Attempting capital lookup for country', { query: q });
      const capitalTry = await geocodeCityWithTranslation(`${primary.countryEn} capital city`);
      const dist = haversineKm(primary, capitalTry);
      
      // Only use capital if it's significantly different (>50km away)
      // and in the same country
      if (dist > 50 && capitalTry.countryCode === primary.countryCode) {
        logger.info('Using capital city instead of country center', { 
          original: primary.label,
          capital: capitalTry.label,
          distance: `${dist.toFixed(1)}km`
        });
        return capitalTry;
      } else {
        logger.info('Keeping original result - capital not suitable', { 
          distance: `${dist.toFixed(1)}km`,
          samePrimary: dist <= 50
        });
      }
    } catch (capitalErr) {
      logger.warn('Capital lookup failed, using primary result', { 
        error: capitalErr.message 
      });
    }
  } else {
    logger.info('Query appears to be city name, skipping capital lookup', { 
      query: q,
      reason: 'specific_location'
    });
  }

  return primary;
}

/* ========== Test route (public) ========== */
/*
router.get('/test-ors', async (req, res) => {
  try {
    const cityRaw = req.query.city || 'Jerusalem';
    const type = normalizeType(req.query.type || 'hiking');

    logger.info('Test ORS request', { city: cityRaw, type });

    const start = await resolveStartFromInput(cityRaw);

    let days;
    try {
      days = (type === 'bike') ? await buildBikeTwoDays(start) : await buildHikeLoop(start);
      
      // Validate route distances
      days.forEach(day => validateRouteDistance(day, type));
      
    } catch (planErr) {
      logger.warn('Primary route failed, using fallback', { 
        error: planErr.message,
        city: cityRaw,
        type 
      });
      const km = (type === 'bike') ? 20 : 8;
      days = buildOutAndBackFallback(start, { type, km });
    }

    // Generate trip description
    let planText = '';
    if (getTripPlanFromOpenAI) {
      try { 
        planText = await getTripPlanFromOpenAI(start.label, type); 
        logger.info('Trip description generated', { city: start.label });
      }
      catch (e) { 
        logger.warn('Trip description generation failed', { error: e.message }); 
      }
    }

    let forecast = [];
    try {
      forecast = await getThreeDayForecast(start.lat, start.lon, { lang: 'en' });
    } catch (wErr) {
      logger.warn('Weather fetch failed', { error: wErr.message });
    }

    logger.info('Test ORS completed successfully', { 
      city: start.label,
      daysCount: days.length 
    });

    res.json({
      city: start.label,
      type,
      start,
      days,
      plan: planText, // Include description
      weather: { forecast },
    });
  } catch (err) {
    logger.error('Test ORS failed', { error: err.message });
    res.status(500).json({ message: 'ORS test failed', detail: err.message });
  }
});

/* ========== Place photo route (public) — no saving, display only ========== */
/*
router.get('/place-photo', async (req, res) => {
  try {
    const GOOGLE_PLACES_API_KEY = process.env.GOOGLE_PLACES_API_KEY || '';
    if (!GOOGLE_PLACES_API_KEY) {
      return res.status(500).json({ message: 'Missing GOOGLE_PLACES_API_KEY in env' });
    }

    const cityRaw = (req.query.city || '').trim();
    if (!cityRaw) return res.status(400).json({ message: 'city is required' });

    logger.info('Fetching place photo', { city: cityRaw });

    // 1) Autocomplete
    const autoUrl = `https://maps.googleapis.com/maps/api/place/autocomplete/json?input=${encodeURIComponent(cityRaw)}&types=(cities)&key=${GOOGLE_PLACES_API_KEY}`;
    const autoResp = await fetch(autoUrl, { headers: { accept: 'application/json' } });
    const autoJson = await autoResp.json();
    const placeId = autoJson?.predictions?.[0]?.place_id;
    if (!placeId) {
      return res.status(404).json({ message: 'City not found (autocomplete)' });
    }

    // 2) Details (photos)
    const detailsUrl = `https://maps.googleapis.com/maps/api/place/details/json?place_id=${encodeURIComponent(placeId)}&fields=photo,name,formatted_address&key=${GOOGLE_PLACES_API_KEY}`;
    const detailsResp = await fetch(detailsUrl, { headers: { accept: 'application/json' } });
    const detailsJson = await detailsResp.json();
    const photoRef = detailsJson?.result?.photos?.[0]?.photo_reference;
    if (!photoRef) {
      return res.status(404).json({ message: 'Photo not found (details)' });
    }

    // 3) Photo URL (browser will redirect to actual image)
    const photoUrl = `https://maps.googleapis.com/maps/api/place/photo?maxwidth=1280&photoreference=${encodeURIComponent(photoRef)}&key=${GOOGLE_PLACES_API_KEY}`;

    const cityLabel = detailsJson?.result?.name || cityRaw;

    logger.info('Place photo retrieved successfully', { city: cityLabel });

    res.json({
      city: cityLabel,
      coverImageUrl: photoUrl,
    });
  } catch (err) {
    logger.error('Place photo error', { error: err.message });
    res.status(500).json({ message: err.message || 'Server error' });
  }
});

/* ========== API for route planning (protected) — /plan ========== */
/*
router.post('/plan', protect, tripPlanValidation, async (req, res) => {
  try {
    const { city, type } = req.body;
    const normType = normalizeType(type);

    logger.info('Route planning request', { 
      city, 
      type: normType, 
      userId: req.user._id.toString() 
    });

    const start = await resolveStartFromInput(city);

    let days;
    try {
      days = (normType === 'bike') ? await buildBikeTwoDays(start) : await buildHikeLoop(start);
      
      // Validate route distances
      days.forEach(day => validateRouteDistance(day, normType));
      
    } catch (planErr) {
      logger.warn('Primary route failed, using fallback', { 
        error: planErr.message,
        city,
        type: normType 
      });
      const km = (normType === 'bike') ? 20 : 8;
      days = buildOutAndBackFallback(start, { type: normType, km });
    }

    // Generate trip description
    let planText = '';
    if (getTripPlanFromOpenAI) {
      try { 
        planText = await getTripPlanFromOpenAI(start.label, normType); 
        logger.info('Trip description generated', { city: start.label });
      }
      catch (e) { 
        logger.warn('Trip description generation failed', { error: e.message }); 
      }
    }

    let forecast = [];
    try {
      forecast = await getThreeDayForecast(start.lat, start.lon, { lang: 'en' });
    } catch (wErr) {
      logger.warn('Weather fetch failed', { error: wErr.message });
    }

    logger.info('Route planning completed successfully', { 
      city: start.label,
      daysCount: days.length,
      userId: req.user._id.toString()
    });

    res.json({
      city: start.label,
      type: normType,
      start,
      days,
      plan: planText, // Include the description
      weather: { forecast },
    });
  } catch (err) {
    logger.error('Route planning failed', { 
      error: err.message,
      userId: req.user._id.toString()
    });
    res.status(500).json({ message: err.message || 'Server error' });
  }
});

/* ========== /generate for compatibility (protected) ========== */
/*
router.post('/generate', protect, tripPlanValidation, async (req, res) => {
  const { city, type } = req.body;

  try {
    const normType = normalizeType(type);

    logger.info('Route generation request', { 
      city, 
      type: normType, 
      userId: req.user._id.toString() 
    });

    const start = await resolveStartFromInput(city);

    let days;
    try {
      days = (normType === 'bike') ? await buildBikeTwoDays(start) : await buildHikeLoop(start);
      
      // Validate route distances
      days.forEach(day => validateRouteDistance(day, normType));
      
    } catch (planErr) {
      logger.warn('Primary route failed, using fallback', { 
        error: planErr.message,
        city,
        type: normType 
      });
      const km = (normType === 'bike') ? 20 : 8;
      days = buildOutAndBackFallback(start, { type: normType, km });
    }

    let planText = '';
    if (getTripPlanFromOpenAI) {
      try { 
        planText = await getTripPlanFromOpenAI(start.label, normType); 
        logger.info('OpenAI plan generated', { city: start.label });
      }
      catch (e) { 
        logger.warn('OpenAI plan skipped', { error: e.message }); 
      }
    }

    let forecast = [];
    try {
      forecast = await getThreeDayForecast(start.lat, start.lon, { lang: 'en' });
    } catch (wErr) {
      logger.warn('Weather fetch failed', { error: wErr.message });
    }

    logger.info('Route generation completed successfully', { 
      city: start.label,
      daysCount: days.length,
      userId: req.user._id.toString()
    });

    res.json({
      city: start.label,
      type: normType,
      start,
      days,
      plan: planText,
      weather: { forecast },
    });
  } catch (err) {
    logger.error('Route generation failed', { 
      error: err.message,
      userId: req.user._id.toString()
    });
    res.status(500).json({ message: 'Failed to generate route', detail: err.message });
  }
});

/* ========== CRUD Operations ========== */
/*
router.post('/', protect, createTripValidation, async (req, res) => {
  const { title, destinations } = req.body;
  
  try {
    logger.info('Creating new trip', { 
      title, 
      destinationsCount: destinations.length,
      userId: req.user._id.toString() 
    });

    const newTrip = new Trip({ user: req.user._id, title, destinations });
    const savedTrip = await newTrip.save();
    
    logger.info('Trip created successfully', { 
      tripId: savedTrip._id.toString(),
      userId: req.user._id.toString() 
    });

    res.status(201).json(savedTrip);
  } catch (err) {
    logger.error('Create trip error', { 
      error: err.message,
      userId: req.user._id.toString() 
    });
    res.status(500).json({ message: 'Server error' });
  }
});

router.get('/', protect, async (req, res) => {
  try {
    logger.info('Fetching trips', { userId: req.user._id.toString() });
    const trips = await Trip.find({ user: req.user._id });
    res.json(trips);
  } catch (err) {
    logger.error('Get trips error', { 
      error: err.message,
      userId: req.user._id.toString() 
    });
    res.status(500).json({ message: 'Server error' });
  }
});

router.get('/:id', protect, async (req, res) => {
  try {
    const trip = await Trip.findOne({ _id: req.params.id, user: req.user._id });
    if (!trip) {
      logger.warn('Trip not found', { 
        tripId: req.params.id,
        userId: req.user._id.toString() 
      });
      return res.status(404).json({ message: 'Trip not found' });
    }
    res.json(trip);
  } catch (err) {
    logger.error('Get trip error', { 
      error: err.message,
      tripId: req.params.id,
      userId: req.user._id.toString() 
    });
    res.status(500).json({ message: 'Server error' });
  }
});

router.put('/:id', protect, createTripValidation, async (req, res) => {
  const { title, destinations } = req.body;
  
  try {
    const trip = await Trip.findById(req.params.id);
    if (!trip) {
      return res.status(404).json({ message: 'Trip not found' });
    }
    if (trip.user.toString() !== req.user._id.toString()) {
      logger.warn('Unauthorized trip update attempt', { 
        tripId: req.params.id,
        userId: req.user._id.toString(),
        tripOwner: trip.user.toString() 
      });
      return res.status(403).json({ message: 'Not authorized to update this trip' });
    }
    
    trip.title = title;
    trip.destinations = destinations;
    const updated = await trip.save();
    
    logger.info('Trip updated successfully', { 
      tripId: req.params.id,
      userId: req.user._id.toString() 
    });
    
    res.json(updated);
  } catch (err) {
    logger.error('Update trip error', { 
      error: err.message,
      tripId: req.params.id,
      userId: req.user._id.toString() 
    });
    res.status(500).json({ message: 'Server error' });
  }
});

router.delete('/:id', protect, async (req, res) => {
  try {
    const trip = await Trip.findById(req.params.id);
    if (!trip) {
      return res.status(404).json({ message: 'Trip not found' });
    }
    if (trip.user.toString() !== req.user._id.toString()) {
      logger.warn('Unauthorized trip deletion attempt', { 
        tripId: req.params.id,
        userId: req.user._id.toString(),
        tripOwner: trip.user.toString() 
      });
      return res.status(403).json({ message: 'Not authorized to delete this trip' });
    }
    
    await trip.deleteOne();
    
    logger.info('Trip deleted successfully', { 
      tripId: req.params.id,
      userId: req.user._id.toString() 
    });
    
    res.json({ message: 'Trip deleted successfully' });
  } catch (err) {
    logger.error('Delete trip error', { 
      error: err.message,
      tripId: req.params.id,
      userId: req.user._id.toString() 
    });
    res.status(500).json({ message: 'Server error' });
  }
});

module.exports = router;
*/