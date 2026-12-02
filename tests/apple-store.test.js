import test from 'node:test';
import assert from 'node:assert/strict';
import { verifyAppleJws, appleRootG3, parseCertificate, appAccountToken } from '../app-server/src/apple-store.js';
import { makeChain } from './helpers/apple-chain.js';

const payload = { bundleId: 'com.yoyoyo.oddbirdle', productId: 'x', transactionId: '1' };

test('Apple\'s root certificate is read correctly', () => {
  const root = parseCertificate(appleRootG3);
  assert.equal(root.signatureOid, '1.2.840.10045.4.3.3');
  assert.ok(root.notBefore < Date.now() && root.notAfter > Date.UTC(2038, 0, 1));
});

test('a transaction signed through a good chain is accepted, with or without the root in the header', async () => {
  const chain = makeChain();
  assert.deepEqual(await verifyAppleJws(chain.jws(payload), { root: chain.root }), payload);
  assert.deepEqual(await verifyAppleJws(chain.jws(payload, { chain: ['leaf', 'intermediate'] }), { root: chain.root }), payload);
});

test('a changed payload, another root, a missing mark or an expired chain is refused', async () => {
  const chain = makeChain();
  await assert.rejects(verifyAppleJws(chain.jws(payload, { tamper: true }), { root: chain.root }), /signature/);
  await assert.rejects(verifyAppleJws(chain.jws(payload)), /root|chain/, 'the real Apple root does not vouch for a made-up chain');
  await assert.rejects(verifyAppleJws(makeChain({ leafMark: false }).jws(payload), { root: chain.root }));
  const noLeafMark = makeChain({ leafMark: false });
  await assert.rejects(verifyAppleJws(noLeafMark.jws(payload), { root: noLeafMark.root }), /signing certificate/);
  const noMiddleMark = makeChain({ intermediateMark: false });
  await assert.rejects(verifyAppleJws(noMiddleMark.jws(payload), { root: noMiddleMark.root }), /signing certificate/);
  const old = makeChain();
  await assert.rejects(verifyAppleJws(old.jws(payload), { root: old.root, now: Date.now() + 400 * 86_400_000 }), /dates/);
  await assert.rejects(verifyAppleJws('nonsense'), /JWS/);
  await assert.rejects(verifyAppleJws(chain.jws(payload, { chain: ['leaf'] }), { root: chain.root }), /header/);
});

test('the account token is a stable version-5 style UUID', async () => {
  const token = await appAccountToken('0123456789abcdef0123456789abcdef');
  assert.match(token, /^[0-9a-f]{8}-[0-9a-f]{4}-5[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
  assert.equal(token, await appAccountToken('0123456789abcdef0123456789abcdef'));
  assert.notEqual(token, await appAccountToken('fedcba9876543210fedcba9876543210'));
});
