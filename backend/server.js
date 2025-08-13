// server.js
const express = require('express');
const mongoose = require('mongoose');
const cors = require('cors');
const rateLimit = require('express-rate-limit');
require('dotenv').config();

const logger = require('./config/logger');
const errorHandler = require('./middleware/errorHandler');

const app = express();
const PORT = process.env.PORT || 5000;

logger.info('Server starting...', {
  nodeVersion: process.version,
  environment: process.env.NODE_ENV || 'development'
});

// Rate limiting
const limiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 100,
  message: 'Too many requests from this IP, please try again later.',
  standardHeaders: true,
  legacyHeaders: false,
});
app.use('/api/', limiter);

// Middleware
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true }));

// CORS – מקור מה-ENV (תומך במספר דומיינים מופרדים בפסיק)
const origins = (process.env.WEB_ORIGIN || 'http://localhost:3000').split(',').map(s => s.trim());
app.use(cors({ origin: origins, credentials: true }));

// Request logging middleware
app.use((req, res, next) => {
  logger.info('Request received', {
    method: req.method,
    url: req.url,
    ip: req.ip,
    userAgent: req.get('User-Agent')
  });
  next();
});

// Health check routes
app.get('/', (req, res) => {
  res.json({
    message: 'Travel Planner API is running',
    version: '1.0.0',
    timestamp: new Date().toISOString()
  });
});

app.get('/api/test', (req, res) => {
  res.json({
    message: 'Server is working!',
    timestamp: new Date().toISOString(),
    mongoConnection: mongoose.connection.readyState,
    mongoState: {
      0: 'disconnected',
      1: 'connected',
      2: 'connecting',
      3: 'disconnecting'
    }[mongoose.connection.readyState],
    database: mongoose.connection.name || 'not connected'
  });
});

// MongoDB connection
const mongoUri = process.env.MONGO_URI || 'mongodb://localhost:27017/travel-planner';
logger.info('Attempting to connect to MongoDB...', { mongoUri: mongoUri.replace(/\/\/.*@/, '//***:***@') });

mongoose.connect(mongoUri)
  .then(() => {
    logger.info('Connected to MongoDB successfully', {
      database: mongoose.connection.name
    });
  })
  .catch(err => {
    logger.error('MongoDB connection error', { error: err.message });
    logger.info('Trying to connect to local MongoDB...');
    mongoose.connect('mongodb://localhost:27017/travel-planner')
      .then(() => logger.info('Connected to local MongoDB'))
      .catch(localErr => {
        logger.error('Local MongoDB connection error', { error: localErr.message });
        logger.error('Make sure MongoDB is running or check your connection string');
      });
  });

mongoose.connection.on('connected', () => logger.info('Mongoose connected'));
mongoose.connection.on('error', (err) => logger.error('Mongoose error', { error: err.message }));
mongoose.connection.on('disconnected', () => logger.warn('Mongoose disconnected'));

// Routes
try {
  const userRoutes = require('./routes/userRoutes');
  app.use('/api/users', userRoutes);
  logger.info('userRoutes loaded successfully');
} catch (e) {
  logger.error('Error loading userRoutes', { error: e.message });
}

try {
  const tripRoutes = require('./routes/tripRoutes');
  app.use('/api/trips', tripRoutes);
  logger.info('tripRoutes loaded successfully');
} catch (e) {
  logger.error('Error loading tripRoutes', { error: e.message });
}

// 404 handler (לפני errorHandler – כדי ללכוד ולא להשאיר תלוי)
app.use('*', (req, res) => {
  logger.warn('Route not found', {
    method: req.method,
    url: req.originalUrl,
    ip: req.ip
  });
  res.status(404).json({ message: 'Route not found' });
});

// Error handling middleware (חייב להיות אחרון)
app.use(errorHandler);

// Start server
app.listen(PORT, () => {
  logger.info('Server started successfully', {
    port: PORT,
    environment: process.env.NODE_ENV || 'development',
    testEndpoint: `http://localhost:${PORT}/api/test`
  });
});

/*
const express = require('express');
const mongoose = require('mongoose');
const cors = require('cors');
const rateLimit = require('express-rate-limit');
require('dotenv').config();

// Import logger and error handler
const logger = require('./config/logger');
const errorHandler = require('./middleware/errorHandler');

const app = express();
const PORT = process.env.PORT || 5000;

// Basic startup logs
logger.info('Server starting...', {
  nodeVersion: process.version,
  environment: process.env.NODE_ENV || 'development'
});

// Rate limiting
const limiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 100, // limit each IP to 100 requests per windowMs
  message: 'Too many requests from this IP, please try again later.',
  standardHeaders: true,
  legacyHeaders: false,
});

// Apply rate limiting to API routes
app.use('/api/', limiter);

// Middleware
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true }));
app.use(cors({ origin: 'http://localhost:3000', credentials: true }));

// Request logging middleware
app.use((req, res, next) => {
  logger.info('Request received', {
    method: req.method,
    url: req.url,
    ip: req.ip,
    userAgent: req.get('User-Agent')
  });
  next();
});

// Health check routes
app.get('/', (req, res) => {
  res.json({ 
    message: 'Travel Planner API is running', 
    version: '1.0.0', 
    timestamp: new Date().toISOString() 
  });
});

app.get('/api/test', (req, res) => {
  res.json({
    message: 'Server is working!',
    timestamp: new Date().toISOString(),
    mongoConnection: mongoose.connection.readyState,
    mongoState: { 
      0: 'disconnected', 
      1: 'connected', 
      2: 'connecting', 
      3: 'disconnecting' 
    }[mongoose.connection.readyState],
    database: mongoose.connection.name || 'not connected'
  });
});

// MongoDB connection
const mongoUri = process.env.MONGO_URI || 'mongodb://localhost:27017/travel-planner';
logger.info('Attempting to connect to MongoDB...', { mongoUri: mongoUri.replace(/\/\/.*@/, '//***:***@') });

mongoose.connect(mongoUri)
  .then(() => {
    logger.info('Connected to MongoDB successfully', {
      database: mongoose.connection.name
    });
  })
  .catch(err => {
    logger.error('MongoDB connection error', { error: err.message });
    logger.info('Trying to connect to local MongoDB...');
    mongoose.connect('mongodb://localhost:27017/travel-planner')
      .then(() => logger.info('Connected to local MongoDB'))
      .catch(localErr => {
        logger.error('Local MongoDB connection error', { error: localErr.message });
        logger.error('Make sure MongoDB is running or check your connection string');
      });
  });

mongoose.connection.on('connected', () => logger.info('Mongoose connected'));
mongoose.connection.on('error', (err) => logger.error('Mongoose error', { error: err.message }));
mongoose.connection.on('disconnected', () => logger.warn('Mongoose disconnected'));

// Routes
try {
  const userRoutes = require('./routes/userRoutes');
  app.use('/api/users', userRoutes);
  logger.info('userRoutes loaded successfully');
} catch (e) {
  logger.error('Error loading userRoutes', { error: e.message });
}

try {
  const tripRoutes = require('./routes/tripRoutes');
  app.use('/api/trips', tripRoutes);
  logger.info('tripRoutes loaded successfully');
} catch (e) {
  logger.error('Error loading tripRoutes', { error: e.message });
}

// Error handling middleware (must be last)
app.use(errorHandler);

// 404 handler
app.use('*', (req, res) => {
  logger.warn('Route not found', { 
    method: req.method,
    url: req.originalUrl,
    ip: req.ip 
  });
  res.status(404).json({ message: 'Route not found' });
});

// Start server
app.listen(PORT, () => {
  logger.info('Server started successfully', {
    port: PORT,
    environment: process.env.NODE_ENV || 'development',
    testEndpoint: `http://localhost:${PORT}/api/test`
  });
});*/