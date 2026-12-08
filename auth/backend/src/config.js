import 'dotenv/config';

const port = Number(process.env.PORT) || 5003;
const clientOrigin = process.env.CLIENT_ORIGIN || 'http://localhost:5175';

export const config = {
  port,
  isProduction: process.env.NODE_ENV === 'production',
  clientOrigin,
  mongoUri: process.env.MONGODB_URI || '',
  sessionSecret: process.env.SESSION_SECRET || '',
  google: {
    clientId: process.env.GOOGLE_CLIENT_ID || '',
    clientSecret: process.env.GOOGLE_CLIENT_SECRET || '',
    // Goes through the Vite proxy in development, so the session cookie stays on the frontend's origin
    redirectUri: process.env.GOOGLE_REDIRECT_URI || `${clientOrigin}/api/auth/google/callback`,
  },
};
