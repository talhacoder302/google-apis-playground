import mongoose from 'mongoose';

const userSchema = new mongoose.Schema(
  {
    googleId: { type: String, required: true, unique: true }, // the ID token's "sub"
    email: { type: String, index: true },
    emailVerified: Boolean,
    name: String,
    givenName: String,
    familyName: String,
    picture: String,
    locale: String,
    hostedDomain: String, // Google Workspace domain, if any
    scopes: { type: [String], default: [] }, // everything the user has granted this app
    // Encrypted with lib/crypto.js and never returned unless asked for with .select('+tokens')
    tokens: {
      type: {
        refreshToken: String,
        accessToken: String,
        expiryDate: Date,
      },
      select: false,
      default: {},
    },
    lastLoginAt: Date,
  },
  { timestamps: true },
);

userSchema.methods.toProfile = function toProfile() {
  return {
    id: this.id,
    googleId: this.googleId,
    email: this.email,
    emailVerified: this.emailVerified,
    name: this.name,
    givenName: this.givenName,
    familyName: this.familyName,
    picture: this.picture,
    locale: this.locale,
    hostedDomain: this.hostedDomain,
    createdAt: this.createdAt,
    lastLoginAt: this.lastLoginAt,
  };
};

export const User = mongoose.model('User', userSchema);
