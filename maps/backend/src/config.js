import 'dotenv/config';

export const config = {
  port: Number(process.env.PORT) || 5001,
  googleKey: process.env.GOOGLE_MAPS_SERVER_KEY || '',
  mongoUri: process.env.MONGODB_URI || '',
  clientOrigin: process.env.CLIENT_ORIGIN || 'http://localhost:5173',
};
