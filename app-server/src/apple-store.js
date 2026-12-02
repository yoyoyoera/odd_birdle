// Checks a transaction that StoreKit 2 signed (a JWS) without any Node-only parts, so it runs in a Worker. The signing
// certificate chain rides in the header (x5c): every certificate must be valid now and signed by the next, the chain must end
// at Apple Root CA - G3, and the certificates must carry the marks Apple puts on its in-app-purchase signing chain (a
// developer certificate chains to the same root, so the chain alone is not enough). Same checks as Apple's server libraries.
// Apple Root CA - G3 (https://www.apple.com/certificateauthority/), valid until 2039-04-30.
import { fromBase64Url, sha256Hex } from './util.js';

const fromBase64 = text => Uint8Array.from(atob(text), char => char.charCodeAt(0));
export const appleRootG3 = fromBase64('MIICQzCCAcmgAwIBAgIILcX8iNLFS5UwCgYIKoZIzj0EAwMwZzEbMBkGA1UEAwwSQXBwbGUgUm9vdCBDQSAtIEczMSYwJAYDVQQLDB1BcHBsZSBDZXJ0aWZpY2F0aW9uIEF1dGhvcml0eTETMBEGA1UECgwKQXBwbGUgSW5jLjELMAkGA1UEBhMCVVMwHhcNMTQwNDMwMTgxOTA2WhcNMzkwNDMwMTgxOTA2WjBnMRswGQYDVQQDDBJBcHBsZSBSb290IENBIC0gRzMxJjAkBgNVBAsMHUFwcGxlIENlcnRpZmljYXRpb24gQXV0aG9yaXR5MRMwEQYDVQQKDApBcHBsZSBJbmMuMQswCQYDVQQGEwJVUzB2MBAGByqGSM49AgEGBSuBBAAiA2IABJjpLz1AcqTtkyJygRMc3RCV8cWjTnHcFBbZDuWmBSp3ZHtfTjjTuxxEtX/1H7YyYl3J6YRbTzBPEVoA/VhYDKX1DyxNB0cTddqXl5dvMVztK517IDvYuVTZXpmkOlEKMaNCMEAwHQYDVR0OBBYEFLuw3qFYM4iapIqZ3r6966/ayySrMA8GA1UdEwEB/wQFMAMBAf8wDgYDVR0PAQH/BAQDAgEGMAoGCCqGSM49BAMDA2gAMGUCMQCD6cHEFl4aXTQY2e3v9GwOAEZLuN+yRhHFD/3meoyhpmvOwgPUnPWTxnS4at+qIxUCMG1mihDK1A3UT82NQz60imOlM27jbdoXt2QfyFMm+YhidDkLF1vLUagM6BgD56KyKA==');

// --- a little DER: just enough to read a certificate -----------------------------------------------------------------
function read(bytes, at) {
  if (at + 2 > bytes.length) throw new Error('DER is cut short');
  const tag = bytes[at];
  let length = bytes[at + 1];
  let start = at + 2;
  if (length & 0x80) {
    const count = length & 0x7f;
    if (count < 1 || count > 4) throw new Error('bad DER length');
    length = 0;
    for (let i = 0; i < count; i++) length = length * 256 + bytes[at + 2 + i];
    start = at + 2 + count;
  }
  if (start + length > bytes.length) throw new Error('DER is cut short');
  return { tag, at, start, end: start + length };
}
const kids = (bytes, parent) => {
  const found = [];
  for (let at = parent.start; at < parent.end;) {
    const child = read(bytes, at);
    found.push(child);
    at = child.end;
  }
  return found;
};
const slice = (bytes, item) => bytes.subarray(item.at, item.end);
const body = (bytes, item) => bytes.subarray(item.start, item.end);
const oidText = octets => {
  const parts = [Math.floor(octets[0] / 40), octets[0] % 40];
  let value = 0;
  for (const octet of octets.subarray(1)) {
    value = value * 128 + (octet & 0x7f);
    if (!(octet & 0x80)) { parts.push(value); value = 0; }
  }
  return parts.join('.');
};

function parseTime(bytes, item) {
  const text = String.fromCharCode(...body(bytes, item));
  const match = item.tag === 0x17 ? /^(\d{2})(\d{2})(\d{2})(\d{2})(\d{2})(\d{2})Z$/.exec(text) : /^(\d{4})(\d{2})(\d{2})(\d{2})(\d{2})(\d{2})Z$/.exec(text);
  if (!match) throw new Error('bad certificate time');
  let year = Number(match[1]);
  if (item.tag === 0x17) year += year >= 50 ? 1900 : 2000;
  return Date.UTC(year, Number(match[2]) - 1, Number(match[3]), Number(match[4]), Number(match[5]), Number(match[6]));
}

// A certificate's parts: what was signed, who signed it with what, when it is valid, and its public key.
export function parseCertificate(der) {
  const top = read(der, 0);
  const [tbs, algorithm, signature] = kids(der, top);
  const fields = kids(der, tbs);
  const shift = fields[0].tag === 0xa0 ? 1 : 0;   // an explicit version comes first
  const validity = kids(der, fields[shift + 3]);
  return {
    der,
    tbs: slice(der, tbs),
    signatureOid: oidText(body(der, kids(der, algorithm)[0])),
    signature: body(der, signature).subarray(1),   // drop the "unused bits" byte
    notBefore: parseTime(der, validity[0]),
    notAfter: parseTime(der, validity[1]),
    spki: slice(der, fields[shift + 5])
  };
}

// A DER ECDSA signature (two integers) as the fixed-width r||s that WebCrypto wants.
function rawSignature(der, size) {
  const [r, s] = kids(der, read(der, 0));
  const fit = item => {
    let bytes = body(der, item);
    while (bytes.length > size && bytes[0] === 0) bytes = bytes.subarray(1);
    if (bytes.length > size) throw new Error('bad ECDSA integer');
    const out = new Uint8Array(size);
    out.set(bytes, size - bytes.length);
    return out;
  };
  const out = new Uint8Array(size * 2);
  out.set(fit(r));
  out.set(fit(s), size);
  return out;
}

const curves = { 256: 'P-256', 384: 'P-384' };
const signatureOids = { '1.2.840.10045.4.3.2': 'SHA-256', '1.2.840.10045.4.3.3': 'SHA-384' };

async function publicKeyOf(spki, usage = 'verify') {
  // The curve is named in the key; try both of the two Apple uses.
  for (const curve of Object.values(curves)) {
    try { return { key: await crypto.subtle.importKey('spki', spki, { name: 'ECDSA', namedCurve: curve }, false, [usage]), curve }; } catch { /* the other one */ }
  }
  throw new Error('unsupported public key');
}

// Was `cert` signed by the owner of `issuerSpki`?
async function signedBy(cert, issuerSpki) {
  const hash = signatureOids[cert.signatureOid];
  if (!hash) throw new Error('unsupported certificate signature');
  const { key, curve } = await publicKeyOf(issuerSpki);
  const size = curve === 'P-384' ? 48 : 32;
  return crypto.subtle.verify({ name: 'ECDSA', hash }, key, rawSignature(cert.signature, size), cert.tbs);
}

const contains = (bytes, needle) => {
  outer: for (let i = 0; i + needle.length <= bytes.length; i++) {
    for (let j = 0; j < needle.length; j++) if (bytes[i + j] !== needle[j]) continue outer;
    return true;
  }
  return false;
};
const fromHex = hex => Uint8Array.from(hex.match(/../g), pair => parseInt(pair, 16));
// The marks on Apple's in-app-purchase signing chain: 1.2.840.113635.100.6.2.1 (intermediate) and ...6.11.1 (leaf).
const markIntermediate = fromHex('060a2a864886f76364060201');
const markLeaf = fromHex('060a2a864886f7636406' + '0b01');
const sameBytes = (a, b) => a.length === b.length && a.every((value, i) => value === b[i]);

// The payload of a JWS Apple signed, or an error saying why not.
export async function verifyAppleJws(jws, { root = appleRootG3, now = Date.now() } = {}) {
  if (typeof jws !== 'string') throw new Error('not a string');
  const parts = jws.split('.');
  if (parts.length !== 3) throw new Error('not a JWS');
  const header = JSON.parse(new TextDecoder().decode(fromBase64Url(parts[0])));
  if (header.alg !== 'ES256' || !Array.isArray(header.x5c) || header.x5c.length < 2 || header.x5c.length > 5) throw new Error('unsupported JWS header');
  const chain = header.x5c.map(text => parseCertificate(fromBase64(text)));
  for (const cert of chain) if (now < cert.notBefore || now > cert.notAfter) throw new Error('certificate outside its dates');
  for (let i = 0; i < chain.length - 1; i++) if (!await signedBy(chain[i], chain[i + 1].spki)) throw new Error('certificate chain broken');
  const rootCert = parseCertificate(root);
  const last = chain[chain.length - 1];
  if (!sameBytes(last.der, root) && !await signedBy(last, rootCert.spki)) throw new Error('not Apple\'s root');
  if (!contains(chain[0].der, markLeaf) || !contains(chain[1].der, markIntermediate)) throw new Error('not an App Store signing certificate');
  const { key } = await publicKeyOf(chain[0].spki);
  const sign = fromBase64Url(parts[2]);
  const ok = sign.length === 64 && await crypto.subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, key, sign, new TextEncoder().encode(parts[0] + '.' + parts[1]));
  if (!ok) throw new Error('JWS signature does not match');
  return JSON.parse(new TextDecoder().decode(fromBase64Url(parts[1])));
}

// uid -> the UUID the app puts on a purchase (StoreKit's appAccountToken), so a receipt can be tied to the account that made it.
// The Swift side has to work it out the same way.
export async function appAccountToken(userId) {
  const bytes = fromHex((await sha256Hex(userId)).slice(0, 32));
  bytes[6] = (bytes[6] & 0x0f) | 0x50;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = [...bytes].map(byte => byte.toString(16).padStart(2, '0')).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}
