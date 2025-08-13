const axios = require('axios');
const logger = require('../config/logger');

const OPENWEATHER_API_KEY = process.env.OPENWEATHER_API_KEY;
if (!OPENWEATHER_API_KEY) {
  logger.warn('Missing OPENWEATHER_API_KEY in .env — weather will fail until you add it');
}

/**
 * Get timezone for coordinates using OpenWeather's geocoding API
 */
async function getTimezoneForCoordinates(lat, lon) {
  try {
    const url = `https://api.openweathermap.org/data/2.5/weather?lat=${lat}&lon=${lon}&appid=${OPENWEATHER_API_KEY}`;
    const { data } = await axios.get(url);
    return data.timezone; // UTC offset in seconds
  } catch (error) {
    logger.warn('Failed to get timezone, using UTC', { error: error.message });
    return 0; // Default to UTC
  }
}

/**
 * Get local date string for coordinates
 */
function getLocalDateString(utcOffsetSeconds) {
  const now = new Date();
  const localTime = new Date(now.getTime() + (utcOffsetSeconds * 1000));
  return localTime.toISOString().slice(0, 10);
}

/**
 * Fetches 3-day weather forecast starting from tomorrow (based on local timezone)
 * Uses OpenWeather "5 day / 3 hour" forecast and filters to 3 days with average temp, humidity, and typical noon description
 */
async function getThreeDayForecast(lat, lon, { lang = 'en' } = {}) {
  if (!OPENWEATHER_API_KEY) {
    throw new Error('OPENWEATHER_API_KEY missing');
  }

  try {
    logger.info('Fetching weather forecast', { lat, lon, lang });

    // Get timezone for accurate date calculation
    const timezoneOffset = await getTimezoneForCoordinates(lat, lon);
    const todayStr = getLocalDateString(timezoneOffset);

    const url =
      `https://api.openweathermap.org/data/2.5/forecast` +
      `?lat=${lat}&lon=${lon}&appid=${OPENWEATHER_API_KEY}&units=metric&lang=${lang}`;

    const { data } = await axios.get(url);

    // Group by day (YYYY-MM-DD), starting from tomorrow
    const daysMap = new Map();
    for (const item of data.list) {
      const dt = new Date(item.dt * 1000 + (timezoneOffset * 1000));
      const dayStr = dt.toISOString().slice(0, 10);
      if (dayStr <= todayStr) continue; // Skip today
      if (!daysMap.has(dayStr)) daysMap.set(dayStr, []);
      daysMap.get(dayStr).push(item);
    }

    // Take the next 3 days
    const dayKeys = Array.from(daysMap.keys()).sort().slice(0, 3);
    const forecast = dayKeys.map((day) => {
      const chunks = daysMap.get(day);

      // Average temp and humidity
      const avg = (arr) => arr.reduce((s, x) => s + x, 0) / (arr.length || 1);
      const avgTemp = avg(chunks.map(c => c.main.temp));
      const avgHumidity = Math.round(avg(chunks.map(c => c.main.humidity)));

      // Description: prefer the one closest to 12:00, otherwise first
      const atNoon = chunks.reduce((best, cur) => {
        const h = new Date(cur.dt * 1000 + (timezoneOffset * 1000)).getHours();
        const score = Math.abs(h - 12);
        if (!best || score < best.score) return { item: cur, score };
        return best;
      }, null);
      const chosen = atNoon?.item || chunks[0];
      const description = chosen.weather?.[0]?.description || '—';

      return {
        date: day,
        temp: Math.round(avgTemp),
        humidity: avgHumidity,
        description
      };
    });

    logger.info('Weather forecast retrieved successfully', { 
      location: { lat, lon }, 
      forecastDays: forecast.length 
    });

    return forecast; // [{date, temp, humidity, description}, ...]
  } catch (error) {
    logger.error('Failed to fetch weather forecast', { 
      error: error.message, 
      lat, 
      lon 
    });
    throw error;
  }
}

module.exports = { getThreeDayForecast };