// backend/services/geocodeWithTranslation.js
const fetch = require('node-fetch');
const { geocodeCity } = require('./orsService');
const logger = require('../config/logger');

const ORS_KEY = process.env.ORS_API_KEY || '';
if (!ORS_KEY) {
  logger.warn('Missing ORS_API_KEY (geocodeWithTranslation)');
}

/* ===== Helpers for extracting country info ===== */

// Extract ISO-2 country code from ORS/Pelias properties
function extractIso2(props = {}) {
  const cc2 = (props.country_code || props.countryCode || props.countrycode || '').toString().trim();
  if (cc2 && cc2.length === 2) return cc2.toUpperCase();

  const cc3 = (props.country_a || props.countryA || '').toString().trim().toUpperCase();
  if (cc3 && cc3.length === 3) {
    const map3to2 = {
      ISR: 'IL', USA: 'US', GBR: 'GB', FRA: 'FR', DEU: 'DE', ESP: 'ES', ITA: 'IT',
      NLD: 'NL', BEL: 'BE', COL: 'CO', BRA: 'BR', MEX: 'MX', CAN: 'CA', AUS: 'AU',
      RUS: 'RU', CHN: 'CN', JPN: 'JP', KOR: 'KR', IND: 'IN', ARG: 'AR', CHL: 'CL',
      PER: 'PE', ECU: 'EC', VEN: 'VE', URY: 'UY', PRY: 'PY', BOL: 'BO', PAN: 'PA',
      CRI: 'CR', CUB: 'CU', GRC: 'GR', PRT: 'PT', SWE: 'SE', NOR: 'NO', DNK: 'DK',
      FIN: 'FI', IRL: 'IE', POL: 'PL', CZE: 'CZ', HUN: 'HU', AUT: 'AT', CHE: 'CH',
      UKR: 'UA', ROU: 'RO', BGR: 'BG', HRV: 'HR', SRB: 'RS', SVN: 'SI',
      TUR: 'TR', EGY: 'EG', ZAF: 'ZA', NZL: 'NZ', SGP: 'SG', THA: 'TH', VNM: 'VN',
    };
    return map3to2[cc3] || '';
  }
  return '';
}

// Convert ISO-2 country code to English name
function iso2ToEnglishName(iso2 = '') {
  try {
    if (!iso2) return '';
    const dn = new Intl.DisplayNames(['en'], { type: 'region' });
    return dn.of(iso2.toUpperCase()) || '';
  } catch {
    return '';
  }
}

// Get raw properties from ORS search
async function fetchFirstPropsFromORS(text) {
  const q = (text || '').toString().trim();
  if (!q) throw new Error('Empty query');

  const url = `https://api.openrouteservice.org/geocode/search?api_key=${ORS_KEY}&text=${encodeURIComponent(q)}&size=1`;
  const r = await fetch(url, { headers: { accept: 'application/json' } });
  if (!r.ok) throw new Error(`ORS geocode props failed: ${r.status} ${r.statusText}`);
  const data = await r.json();
  if (!data.features?.length) throw new Error('Place not found (props)');
  return data.features[0]?.properties || {};
}

// Simple check if text is likely English (ASCII only)
function isEnglish(text = '') {
  return /^[\x00-\x7F]*$/.test(text);
}

// Simple translation fallback - just use original text if not English
function translateIfNeeded(text) {
  const raw = (text || '').trim();
  if (!raw) return Promise.reject(new Error('Empty text'));
  
  // If it's ASCII (likely English), return as-is
  if (isEnglish(raw)) return Promise.resolve(raw);
  
  // For non-English, we'll just return the original text
  // In a real scenario, you might want to implement actual translation
  logger.info('Non-English input detected, using original text', { text: raw });
  return Promise.resolve(raw);
}

/**
 * Enhanced geocoding with country information
 * Attempts to add countryCode and countryEn to the basic geocoding result
 */
async function geocodeCityWithTranslation(text) {
  try {
    // First try to normalize the text (basic translation)
    const translated = await translateIfNeeded(text);
    
    // Geocode using the translated text
    try {
      const base = await geocodeCity(translated);
      
      // Try to enhance with country information
      try {
        const props = await fetchFirstPropsFromORS(translated);
        const countryCode = extractIso2(props);
        const countryEn = iso2ToEnglishName(countryCode) || props.country || '';
        
        logger.info('Enhanced geocoding successful', { 
          city: base.label, 
          countryCode, 
          countryEn 
        });
        
        return { ...base, countryCode, countryEn };
      } catch (enhanceError) {
        logger.warn('Country enhancement failed, using basic result', { 
          error: enhanceError.message 
        });
        return { ...base, countryCode: '', countryEn: '' };
      }
    } catch (geocodeError) {
      // Fallback: try with original text if translation failed
      if (translated !== text) {
        logger.info('Trying with original text after translation failed');
        try {
          const base = await geocodeCity(text);
          
          // Try to enhance with country information
          try {
            const props = await fetchFirstPropsFromORS(text);
            const countryCode = extractIso2(props);
            const countryEn = iso2ToEnglishName(countryCode) || props.country || '';
            return { ...base, countryCode, countryEn };
          } catch {
            return { ...base, countryCode: '', countryEn: '' };
          }
        } catch (fallbackError) {
          logger.error('All geocoding attempts failed', { 
            originalError: geocodeError.message,
            fallbackError: fallbackError.message 
          });
          throw geocodeError; // Throw the original error
        }
      }
      throw geocodeError;
    }
  } catch (error) {
    logger.error('Geocoding with translation failed', { 
      error: error.message,
      text 
    });
    throw error;
  }
}

module.exports = { geocodeCityWithTranslation };