const express = require('express');
const router = express.Router();
const mongoose = require('mongoose');
const User = require('../models/User');
const generateToken = require('../utils/generateToken');
const protect = require('../middleware/authMiddleware');
const { registerValidation, loginValidation } = require('../middleware/validation');
const logger = require('../config/logger');

// Registration with improved validation and logging
router.post('/register', registerValidation, async (req, res) => {
  try {
    const { name, email, password } = req.body;

    logger.info('Registration attempt', { email, name });

    const existingUser = await User.findOne({ email });
    if (existingUser) {
      logger.warn('Registration failed - user exists', { email });
      return res.status(400).json({ message: 'User already exists' });
    }

    const newUser = new User({ 
      name: name.trim(), 
      email: email.toLowerCase().trim(), 
      password 
    });

    const savedUser = await newUser.save();
    const token = generateToken(savedUser._id);

    logger.info('User registered successfully', { 
      userId: savedUser._id.toString(),
      email: savedUser.email 
    });

    return res.status(201).json({
      message: 'User registered successfully',
      token,
      user: {
        id: savedUser.id,         
        name: savedUser.name,
        email: savedUser.email
      }
    });
  } catch (err) {
    logger.error('Registration error', { 
      error: err.message,
      email: req.body?.email 
    });

    if (err?.code === 11000) {
      return res.status(400).json({ message: 'Email already exists' });
    }
    if (err?.name === 'ValidationError') {
      const errors = Object.values(err.errors).map(e => e.message);
      return res.status(400).json({ message: 'Validation failed', errors });
    }
    
    return res.status(500).json({
      message: 'Registration failed'
    });
  }
});

// Login with improved logging
router.post('/login', loginValidation, async (req, res) => {
  const { email, password } = req.body;

  try {
    logger.info('Login attempt', { email });
    
    const user = await User.findOne({ email });
    if (!user) {
      logger.warn('Login failed - user not found', { email });
      return res.status(400).json({ message: 'Invalid credentials' });
    }

    const isMatch = await user.matchPassword(password);
    if (!isMatch) {
      logger.warn('Login failed - password mismatch', { email });
      return res.status(400).json({ message: 'Invalid credentials' });
    }

    logger.info('Login successful', { 
      userId: user._id.toString(),
      email: user.email 
    });
    
    res.json({
      message: 'Login successful',
      token: generateToken(user._id),
      user: {
        name: user.name,
        email: user.email
      }
    });
  } catch (err) {
    logger.error('Login error', { 
      error: err.message,
      email 
    });
    res.status(500).json({ message: 'Server error' });
  }
});

// Protected profile route
router.get('/profile', protect, async (req, res) => {
  try {
    logger.info('Profile request', { userId: req.user._id.toString() });
    res.json(req.user);
  } catch (err) {
    logger.error('Profile error', { 
      error: err.message,
      userId: req.user?._id?.toString() 
    });
    res.status(500).json({ message: 'Failed to load profile' });
  }
});

// Model test route (for debugging)
router.get('/test-model', async (req, res) => {
  try {
    const userCount = await User.countDocuments();
    logger.info('Model test executed', { userCount });
    
    res.json({
      message: 'User model test',
      userCount,
      modelPath: User.collection.name,
      connectionReady: mongoose.connection.readyState === 1
    });
  } catch (error) {
    logger.error('Model test error', { error: error.message });
    res.status(500).json({ 
      message: 'Model test failed',
      error: error.message 
    });
  }
});

module.exports = router;