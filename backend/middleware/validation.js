const { body, validationResult } = require('express-validator');
const logger = require('../config/logger');

// Validation helper
const handleValidationErrors = (req, res, next) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    logger.warn('Validation failed', {
      errors: errors.array(),
      body: req.body,
      ip: req.ip
    });
    return res.status(400).json({
      message: 'Validation failed',
      errors: errors.array()
    });
  }
  next();
};

// Route distance validation (תיקון: ממירים למספר + מינימום לאופניים)
function validateRouteDistance(route, type) {
  const distance = Number(route.distanceKm) || 0;

  if (type === 'hiking' && (distance < 5 || distance > 15)) {
    const error = new Error(`Hiking route must be 5–15 km, found: ${distance} km`);
    error.code = 'INVALID_ROUTE_DISTANCE';
    throw error;
  }

  if (type === 'bike' && (distance < 10 || distance > 60)) {
    const error = new Error(`Bike route must be 10–60 km, found: ${distance} km`);
    error.code = 'INVALID_ROUTE_DISTANCE';
    throw error;
  }

  return route;
}

// Validation rules for different endpoints
const registerValidation = [
  body('name').trim().isLength({ min: 2, max: 50 }).withMessage('Name must be between 2 and 50 characters'),
  body('email').isEmail().normalizeEmail().withMessage('Please provide a valid email'),
  body('password').isLength({ min: 6, max: 128 }).withMessage('Password must be between 6 and 128 characters'),
  handleValidationErrors
];

const loginValidation = [
  body('email').isEmail().normalizeEmail().withMessage('Please provide a valid email'),
  body('password').notEmpty().withMessage('Password is required'),
  handleValidationErrors
];

const tripPlanValidation = [
  body('city').trim().isLength({ min: 2, max: 100 }).withMessage('City must be between 2 and 100 characters'),
  body('type').isIn(['hiking', 'bike']).withMessage('Type must be either "hiking" or "bike"'),
  handleValidationErrors
];

const createTripValidation = [
  body('title').trim().isLength({ min: 1, max: 200 }).withMessage('Title must be between 1 and 200 characters'),
  body('destinations').isArray({ min: 1 }).withMessage('At least one destination is required'),
  body('destinations.*.location').trim().isLength({ min: 1, max: 100 }).withMessage('Destination location is required and must be under 100 characters'),
  body('destinations.*.date').isISO8601().withMessage('Destination date must be a valid date'),
  handleValidationErrors
];

module.exports = {
  registerValidation,
  loginValidation,
  tripPlanValidation,
  createTripValidation,
  validateRouteDistance,
  handleValidationErrors
};




/*// backend/middleware/validation.js
const { body, validationResult } = require('express-validator');
const logger = require('../config/logger');

// Validation helper
const handleValidationErrors = (req, res, next) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    logger.warn('Validation failed', { 
      errors: errors.array(), 
      body: req.body,
      ip: req.ip 
    });
    return res.status(400).json({
      message: 'Validation failed',
      errors: errors.array()
    });
  }
  next();
};

// Route distance validation
function validateRouteDistance(route, type) {
  const distance = route.distanceKm || 0;
  
  if (type === 'hiking' && (distance < 5 || distance > 15)) {
    const error = new Error(`Hiking route must be 5-15 km, found: ${distance} km`);
    error.code = 'INVALID_ROUTE_DISTANCE';
    throw error;
  }
  
  if (type === 'bike' && distance > 60) {
    const error = new Error(`Bike route cannot exceed 60 km per day, found: ${distance} km`);
    error.code = 'INVALID_ROUTE_DISTANCE';
    throw error;
  }
  
  return route;
}

// Validation rules for different endpoints
const registerValidation = [
  body('name')
    .trim()
    .isLength({ min: 2, max: 50 })
    .withMessage('Name must be between 2 and 50 characters'),
  body('email')
    .isEmail()
    .normalizeEmail()
    .withMessage('Please provide a valid email'),
  body('password')
    .isLength({ min: 6, max: 128 })
    .withMessage('Password must be between 6 and 128 characters'),
  handleValidationErrors
];

const loginValidation = [
  body('email')
    .isEmail()
    .normalizeEmail()
    .withMessage('Please provide a valid email'),
  body('password')
    .notEmpty()
    .withMessage('Password is required'),
  handleValidationErrors
];

const tripPlanValidation = [
  body('city')
    .trim()
    .isLength({ min: 2, max: 100 })
    .withMessage('City must be between 2 and 100 characters'),
  body('type')
    .isIn(['hiking', 'bike'])
    .withMessage('Type must be either "hiking" or "bike"'),
  handleValidationErrors
];

const createTripValidation = [
  body('title')
    .trim()
    .isLength({ min: 1, max: 200 })
    .withMessage('Title must be between 1 and 200 characters'),
  body('destinations')
    .isArray({ min: 1 })
    .withMessage('At least one destination is required'),
  body('destinations.*.location')
    .trim()
    .isLength({ min: 1, max: 100 })
    .withMessage('Destination location is required and must be under 100 characters'),
  body('destinations.*.date')
    .isISO8601()
    .withMessage('Destination date must be a valid date'),
  handleValidationErrors
];

module.exports = {
  registerValidation,
  loginValidation,
  tripPlanValidation,
  createTripValidation,
  validateRouteDistance,
  handleValidationErrors
};*/