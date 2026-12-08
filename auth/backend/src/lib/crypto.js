import { createCipheriv, createDecipheriv, randomBytes, scryptSync } from 'node:crypto';

// Google tokens are encrypted at rest with AES-256-GCM. The key is derived from SESSION_SECRET,
// so changing the secret makes old tokens unreadable and users simply sign in again.
let key;
export function initTokenCrypto(secret) {
  key = scryptSync(secret, 'google-apis-playground:tokens', 32);
}

export function encrypt(text) {
  if (!text) return undefined;
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', key, iv);
  const data = Buffer.concat([cipher.update(text, 'utf8'), cipher.final()]);
  return [iv, cipher.getAuthTag(), data].map((b) => b.toString('base64url')).join('.');
}

/** Returns undefined when the value is missing or was encrypted with another key. */
export function decrypt(value) {
  if (!value) return undefined;
  try {
    const [iv, tag, data] = value.split('.').map((p) => Buffer.from(p, 'base64url'));
    const decipher = createDecipheriv('aes-256-gcm', key, iv);
    decipher.setAuthTag(tag);
    return Buffer.concat([decipher.update(data), decipher.final()]).toString('utf8');
  } catch {
    return undefined;
  }
}
