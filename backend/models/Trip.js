const mongoose = require('mongoose');

// סכמת יעד (ללא _id)
const DestinationSchema = new mongoose.Schema({
  location: {
    type: String,
    required: true,
    trim: true
  },
  date: {
    type: Date,
    required: true
  },
  notes: {
    type: String,
    trim: true
  }
}, { _id: false });

// סכמת טיול
const TripSchema = new mongoose.Schema({
  user: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  title: {
    type: String,
    required: true
  },
  destinations: [DestinationSchema]
}, { timestamps: true });

// הסתרת _id ו־__v
TripSchema.set('toJSON', {
  transform: (doc, ret) => {
    ret.id = ret._id;
    delete ret._id;
    delete ret.__v;
    return ret;
  }
});

module.exports = mongoose.model('Trip', TripSchema);
