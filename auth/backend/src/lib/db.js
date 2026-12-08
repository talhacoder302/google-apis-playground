import mongoose from 'mongoose';

/** Auth stores users and sessions in MongoDB, so unlike /maps it is required. */
export async function connectDb(uri) {
  if (!uri) throw new Error('MONGODB_URI is not set. Auth needs MongoDB for users and sessions.');
  await mongoose.connect(uri, { serverSelectionTimeoutMS: 5000 });
  console.log('[db] Connected to MongoDB');
}

export const isDbConnected = () => mongoose.connection.readyState === 1;
