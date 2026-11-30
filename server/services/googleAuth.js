const crypto = require('crypto');
const { getSupabase, throwIfError } = require('./supabase');

const SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000;
let googleKeys;
let googleKeysExpiresAt = 0;

async function getGoogleKey(kid) {
  if (!googleKeys || Date.now() >= googleKeysExpiresAt) {
    const response = await fetch('https://www.googleapis.com/oauth2/v3/certs', { signal: AbortSignal.timeout(5000) });
    if (!response.ok) throw new Error('Google signing keys are unavailable');
    const body = await response.json();
    googleKeys = new Map((body.keys || []).map(key => [key.kid, key]));
    const cacheControl = response.headers.get('cache-control') || '';
    const maxAge = Number(cacheControl.match(/max-age=(\d+)/)?.[1] || 300);
    googleKeysExpiresAt = Date.now() + Math.min(maxAge, 3600) * 1000;
  }
  return googleKeys.get(kid);
}

async function verifyGoogleIdToken(idToken) {
  const clientId = process.env.GOOGLE_CLIENT_ID;
  if (!clientId) throw new Error('Google sign-in is not configured on the server');
  if (typeof idToken !== 'string' || idToken.length > 16384) throw new Error('Google credential is invalid');
  const parts = String(idToken || '').split('.');
  if (parts.length !== 3) throw new Error('Google credential is invalid');
  const [encodedHeader, encodedPayload, encodedSignature] = parts;
  const header = JSON.parse(Buffer.from(encodedHeader, 'base64url').toString('utf8'));
  const claims = JSON.parse(Buffer.from(encodedPayload, 'base64url').toString('utf8'));
  if (header.alg !== 'RS256' || !header.kid) throw new Error('Google credential is invalid');
  const key = await getGoogleKey(header.kid);
  if (!key) {
    googleKeysExpiresAt = 0;
    const refreshedKey = await getGoogleKey(header.kid);
    if (!refreshedKey) throw new Error('Google credential signing key is unknown');
    return verifyClaims(parts, refreshedKey, clientId);
  }
  return verifyClaims(parts, key, clientId);
}

function verifyClaims(parts, jwk, clientId) {
  const [encodedHeader, encodedPayload, encodedSignature] = parts;
  const key = crypto.createPublicKey({ key: jwk, format: 'jwk' });
  const signedContent = Buffer.from(`${encodedHeader}.${encodedPayload}`);
  const signature = Buffer.from(encodedSignature, 'base64url');
  if (!crypto.verify('RSA-SHA256', signedContent, key, signature)) throw new Error('Google credential signature is invalid');

  const claims = JSON.parse(Buffer.from(encodedPayload, 'base64url').toString('utf8'));
  const now = Math.floor(Date.now() / 1000);
  const audiences = Array.isArray(claims.aud) ? claims.aud : [claims.aud];
  if (!['accounts.google.com', 'https://accounts.google.com'].includes(claims.iss)) throw new Error('Google credential issuer is invalid');
  if (!audiences.includes(clientId)) throw new Error('Google credential was issued for another app');
  if (!claims.sub || !claims.email || claims.email_verified !== true || typeof claims.exp !== 'number' ||
      typeof claims.iat !== 'number' || claims.exp <= now || claims.iat > now + 60) {
    throw new Error('Google credential is expired or missing verified account details');
  }
  return {
    sub: String(claims.sub),
    email: String(claims.email).toLowerCase(),
    name: String(claims.name || claims.email.split('@')[0]).slice(0, 100),
    avatar: String(claims.picture || '').slice(0, 1000)
  };
}

function hashSession(token) {
  return crypto.createHash('sha256').update(token).digest('hex');
}

async function createSession(userId) {
  const token = crypto.randomBytes(32).toString('base64url');
  const expiresAt = new Date(Date.now() + SESSION_TTL_MS).toISOString();
  const db = getSupabase();
  await db.from('app_sessions').delete().lt('expires_at', new Date().toISOString());
  throwIfError(await db.from('app_sessions').insert({
    token_hash: hashSession(token), user_id: userId, expires_at: expiresAt
  }));
  return { token, expiresAt };
}

async function getSession(token) {
  if (!token || token.length > 200) return null;
  return throwIfError(await getSupabase().from('app_sessions').select('token_hash,user_id,expires_at')
    .eq('token_hash', hashSession(token)).gt('expires_at', new Date().toISOString()).maybeSingle());
}

async function revokeSession(token) {
  if (!token) return;
  throwIfError(await getSupabase().from('app_sessions').delete().eq('token_hash', hashSession(token)));
}

module.exports = { verifyGoogleIdToken, createSession, getSession, revokeSession, hashSession };
