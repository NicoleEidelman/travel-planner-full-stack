const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');
const logger = require('../config/logger');

const PlacePhotoSchema = new mongoose.Schema({
  city: { type: String, default: '' },
  url: { type: String, default: '' },
  ts: { type: Date, default: Date.now }
}, { _id: false });

const userSchema = new mongoose.Schema({
  name: {
    type: String,
    required: true,
    trim: true
  },
  email: {
    type: String,
    required: true,
    unique: true,
    lowercase: true,
    trim: true
  },
  password: {
    type: String,
    required: true,
    minlength: 6
  },
  lastCoverImageUrl: { type: String, default: '' },
  placePhotos: { type: [PlacePhotoSchema], default: [] }
});

userSchema.set('toJSON', {
  transform: (doc, ret) => {
    ret.id = ret._id;
    delete ret._id;
    delete ret.__v;
    delete ret.password;
    return ret;
  }
});

// Pre-save hook to hash password
userSchema.pre('save', async function (next) {
  if (!this.isModified('password')) return next();
  
  try {
    logger.info('Hashing password for user', { email: this.email });
    const salt = await bcrypt.genSalt(10);
    this.password = await bcrypt.hash(this.password, salt);
    logger.info('Password hashed successfully', { email: this.email });
    next();
  } catch (error) {
    logger.error('Password hashing failed', { 
      error: error.message,
      email: this.email 
    });
    next(error);
  }
});

// Method to compare password for login
userSchema.methods.matchPassword = async function (enteredPassword) {
  try {
    const isMatch = await bcrypt.compare(enteredPassword, this.password);
    logger.info('Password comparison result', { 
      email: this.email,
      isMatch 
    });
    return isMatch;
  } catch (error) {
    logger.error('Password comparison failed', { 
      error: error.message,
      email: this.email 
    });
    return false;
  }
};

module.exports = mongoose.model('User', userSchema);