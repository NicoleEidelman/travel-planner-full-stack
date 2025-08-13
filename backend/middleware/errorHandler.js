const logger = require('../config/logger');

const errorHandler = (err, req, res, next) => {
  // קביעת סטטוס ברירת מחדל לפני Override לפי סוג השגיאה
  let status = err.statusCode || 500;
  let message = err.message || 'Server Error';

  // מיפוי שגיאות נפוצות
  if (err.name === 'CastError') {
    status = 404;
    message = 'Resource not found';
  }

  if (err.code === 11000) {
    status = 400;
    message = 'Duplicate field value entered';
  }

  if (err.name === 'ValidationError') {
    status = 400;
    message = Object.values(err.errors).map(v => v.message).join(', ');
  }

  if (err.name === 'JsonWebTokenError') {
    status = 401;
    message = 'Invalid token';
  }

  if (err.name === 'TokenExpiredError') {
    status = 401;
    message = 'Token expired';
  }

  if (err.code === 'INVALID_ROUTE_DISTANCE') {
    status = 400;
    message = err.message;
  }

  logger.error('Error occurred', {
    error: err.message,
    stack: err.stack,
    status,
    url: req.url,
    method: req.method,
    ip: req.ip,
    userAgent: req.get('User-Agent')
  });

  return res.status(status).json({
    success: false,
    message
  });
};

module.exports = errorHandler;




/*// backend/middleware/errorHandler.js
const logger = require('../config/logger');

const errorHandler = (err, req, res, next) => {
  let error = { ...err };
  error.message = err.message;

  // Log error
  logger.error('Error occurred', {
    error: err.message,
    stack: err.stack,
    url: req.url,
    method: req.method,
    ip: req.ip,
    userAgent: req.get('User-Agent')
  });

  // Mongoose bad ObjectId
  if (err.name === 'CastError') {
    const message = 'Resource not found';
    error = { message, statusCode: 404 };
  }

  // Mongoose duplicate key
  if (err.code === 11000) {
    const message = 'Duplicate field value entered';
    error = { message, statusCode: 400 };
  }

  // Mongoose validation error
  if (err.name === 'ValidationError') {
    const message = Object.values(err.errors).map(val => val.message);
    error = { message, statusCode: 400 };
  }

  // JWT errors
  if (err.name === 'JsonWebTokenError') {
    const message = 'Invalid token';
    error = { message, statusCode: 401 };
  }

  if (err.name === 'TokenExpiredError') {
    const message = 'Token expired';
    error = { message, statusCode: 401 };
  }

  // Route distance validation error
  if (err.code === 'INVALID_ROUTE_DISTANCE') {
    error = { message: err.message, statusCode: 400 };
  }

  res.status(error.statusCode || 500).json({
    success: false,
    message: error.message || 'Server Error'
  });
};

module.exports = errorHandler;*/