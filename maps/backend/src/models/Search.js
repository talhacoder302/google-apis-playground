import mongoose from 'mongoose';

const searchSchema = new mongoose.Schema(
  {
    kind: { type: String, enum: ['geocode', 'reverse', 'places'], required: true },
    query: { type: String, required: true },
    resultCount: { type: Number, default: 0 },
    // First result, so a history entry can be shown on the map again
    topResult: {
      label: String,
      lat: Number,
      lng: Number,
    },
  },
  { timestamps: { createdAt: true, updatedAt: false } },
);

export const Search = mongoose.model('Search', searchSchema);
