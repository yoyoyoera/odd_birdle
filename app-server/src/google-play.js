// Google Play, the server's half: asks Play about a purchase token and tells Play the coins were handed out (consume).
// Needs GOOGLE_PLAY_SERVICE_ACCOUNT (the service account's JSON key, as a secret) and that account invited to the Play Console
// with permission to view financial data and manage orders.
import { toBase64Url } from './util.js';

const encoder = new TextEncoder();
const api = 'https://androidpublisher.googleapis.com/androidpublisher/v3/applications';
const pemToBytes = pem => Uint8Array.from(atob(pem.replace(/-----[^-]+-----/g, '').replace(/\s+/g, '')), char => char.charCodeAt(0));
const part = value => toBase64Url(encoder.encode(JSON.stringify(value)));

export const packageOf = env => env.ANDROID_PACKAGE ?? 'com.yoyoyo.oddbirdle';
export const playConfigured = env => Boolean(env.GOOGLE_PLAY_SERVICE_ACCOUNT);

let cached;   // { token, until, email }

async function accessToken(env, fetcher, now) {
  const account = JSON.parse(env.GOOGLE_PLAY_SERVICE_ACCOUNT);
  if (cached?.email === account.client_email && cached.until > now + 60_000) return cached.token;
  const key = await crypto.subtle.importKey('pkcs8', pemToBytes(account.private_key), { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['sign']);
  const issued = Math.floor(now / 1000);
  const signing = part({ alg: 'RS256', typ: 'JWT' }) + '.' + part({
    iss: account.client_email, scope: 'https://www.googleapis.com/auth/androidpublisher', aud: 'https://oauth2.googleapis.com/token', iat: issued, exp: issued + 3000
  });
  const assertion = signing + '.' + toBase64Url(await crypto.subtle.sign('RSASSA-PKCS1-v1_5', key, encoder.encode(signing)));
  const response = await fetcher('https://oauth2.googleapis.com/token', {
    method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion }).toString()
  });
  const body = await response.json().catch(() => ({}));
  if (!response.ok || !body.access_token) throw new Error('Google sign-in failed');
  cached = { token: body.access_token, until: now + (body.expires_in ?? 3000) * 1000, email: account.client_email };
  return cached.token;
}

async function call(env, fetcher, now, method, path) {
  const response = await fetcher(`${api}/${packageOf(env)}/${path}`, {
    method, headers: { authorization: 'Bearer ' + await accessToken(env, fetcher, now), 'content-type': 'application/json' }, body: method === 'POST' ? '{}' : undefined
  });
  const text = await response.text();
  let body;
  try { body = text ? JSON.parse(text) : {}; } catch { body = {}; }
  return { status: response.status, ok: response.ok, body };
}

const productPath = (productId, token) => `purchases/products/${encodeURIComponent(productId)}/tokens/${encodeURIComponent(token)}`;

// The purchase as Play knows it: { status, ok, body } where body has purchaseState (0 bought, 1 cancelled, 2 pending),
// consumptionState, orderId and obfuscatedExternalAccountId.
export const getPurchase = (env, fetcher, now, productId, token) => call(env, fetcher, now, 'GET', productPath(productId, token));
export const consumePurchase = (env, fetcher, now, productId, token) => call(env, fetcher, now, 'POST', productPath(productId, token) + ':consume');
