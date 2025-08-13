// backend/services/openaiService.js
const OpenAI = require('openai');
const logger = require('../config/logger');

const OPENAI_API_KEY = process.env.OPENAI_API_KEY;
const openai = OPENAI_API_KEY ? new OpenAI({ apiKey: OPENAI_API_KEY }) : null;

if (!OPENAI_API_KEY) {
  logger.warn('OPENAI_API_KEY not found - trip descriptions will be basic');
}

/**
 * Generate a trip plan description using OpenAI
 * If OpenAI is not available, returns a basic description
 */
async function getTripPlanFromOpenAI(cityName, tripType = 'hiking') {
  // Fallback description if no OpenAI
  const basicDescription = generateBasicDescription(cityName, tripType);
  
  if (!openai) {
    logger.info('Using basic trip description (no OpenAI)', { city: cityName, type: tripType });
    return basicDescription;
  }

  try {
    logger.info('Generating AI trip description', { city: cityName, type: tripType });
    
    const prompt = `Create a brief, engaging description (2-3 sentences) for a ${tripType} trip in ${cityName}. 
    Include what makes this destination special for ${tripType === 'bike' ? 'cycling' : 'hiking'}, 
    key highlights, and what travelers can expect. Keep it inspiring and informative.`;

    const response = await openai.chat.completions.create({
      model: 'gpt-4o-mini',
      messages: [
        {
          role: 'system',
          content: 'You are a knowledgeable travel guide specializing in outdoor adventures. Write engaging, concise descriptions that inspire travelers.'
        },
        {
          role: 'user',
          content: prompt
        }
      ],
      max_tokens: 150,
      temperature: 0.7
    });

    const aiDescription = response.choices?.[0]?.message?.content?.trim();
    
    if (aiDescription && aiDescription.length > 10) {
      logger.info('AI trip description generated successfully', { 
        city: cityName, 
        type: tripType,
        length: aiDescription.length 
      });
      return aiDescription;
    } else {
      logger.warn('AI returned empty description, using fallback', { city: cityName });
      return basicDescription;
    }

  } catch (error) {
    logger.error('OpenAI trip description failed', { 
      error: error.message,
      city: cityName,
      type: tripType 
    });
    return basicDescription;
  }
}

/**
 * Generate a basic description without AI
 */
function generateBasicDescription(cityName, tripType) {
  const activity = tripType === 'bike' ? 'cycling' : 'hiking';
  const verb = tripType === 'bike' ? 'cycle' : 'hike';
  
  return `Discover the beauty of ${cityName} on this ${activity} adventure. ` +
         `This carefully planned route will take you through scenic areas perfect for ${activity}. ` +
         `Get ready to ${verb} through diverse landscapes and experience the local culture along the way.`;
}

/**
 * Generate trip tips based on type and location
 */
function generateTripTips(tripType, cityName) {
  const baseTips = tripType === 'bike' 
    ? [
        'Check your bike and helmet before starting',
        'Bring water and energy snacks',
        'Follow traffic rules and bike lane guidelines',
        'Check weather conditions before departure'
      ]
    : [
        'Wear comfortable hiking shoes',
        'Bring plenty of water',
        'Check weather forecast',
        'Inform someone about your hiking plans'
      ];

  return baseTips;
}

module.exports = { 
  getTripPlanFromOpenAI,
  generateTripTips 
};