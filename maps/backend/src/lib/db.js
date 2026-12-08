import mongoose from 'mongoose';

let connected = false;

/** Connects to MongoDB if MONGODB_URI is set. History is optional, so failures only log a warning. */
export async function connectDb(uri) {
  if (!uri) {
    console.warn('[db] MONGODB_URI not set: search history is disabled.');
    return;
  }
  try {
    await mongoose.connect(uri, { serverSelectionTimeoutMS: 3000 });
    connected = true;
    console.log('[db] Connected to MongoDB');
  } catch (err) {
    console.warn(`[db] Could not connect to MongoDB (${err.message}): search history is disabled.`);
  }
}

export const isDbConnected = () => connected && mongoose.connection.readyState === 1;
