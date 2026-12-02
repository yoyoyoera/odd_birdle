// A made-up copy of Apple's in-app-purchase signing chain (root, intermediate, leaf) built with openssl, to sign test
// transactions the way StoreKit 2 does. The real Apple root is swapped for this one in the tests.
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { X509Certificate, createPrivateKey, sign } from 'node:crypto';
import { toBase64Url } from '../../app-server/src/util.js';

const run = (cwd, ...args) => execFileSync('openssl', args, { cwd, stdio: 'pipe' });

export function makeChain({ leafMark = true, intermediateMark = true, notAfterDays = 365 } = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'apple-chain-'));
  run(dir, 'req', '-x509', '-newkey', 'ec', '-pkeyopt', 'ec_paramgen_curve:P-384', '-nodes', '-keyout', 'root.key', '-out', 'root.pem', '-subj', '/CN=Test Root', '-days', '3650', '-sha384');
  const issue = (name, curve, issuer, mark, mid) => {
    run(dir, 'req', '-new', '-newkey', 'ec', '-pkeyopt', `ec_paramgen_curve:${curve}`, '-nodes', '-keyout', `${name}.key`, '-out', `${name}.csr`, '-subj', `/CN=${name}`);
    writeFileSync(join(dir, `${name}.ext`), (mark ? `${mid ? '1.2.840.113635.100.6.2.1' : '1.2.840.113635.100.6.11.1'}=ASN1:NULL\n` : '') + 'basicConstraints=CA:' + (mid ? 'TRUE' : 'FALSE') + '\n');
    run(dir, 'x509', '-req', '-in', `${name}.csr`, '-CA', `${issuer}.pem`, '-CAkey', `${issuer}.key`, '-CAcreateserial', '-out', `${name}.pem`, '-days', String(notAfterDays), '-sha384', '-extfile', `${name}.ext`);
  };
  issue('intermediate', 'P-384', 'root', intermediateMark, true);
  issue('leaf', 'P-256', 'intermediate', leafMark, false);
  const der = name => new X509Certificate(readFileSync(join(dir, `${name}.pem`))).raw;
  const leafKey = createPrivateKey(readFileSync(join(dir, 'leaf.key')));
  const encode = value => toBase64Url(Buffer.from(JSON.stringify(value)));
  return {
    root: new Uint8Array(der('root')),
    // A JWS signed like StoreKit's: ES256, with the chain in x5c.
    jws(payload, { chain = ['leaf', 'intermediate', 'root'], tamper = false } = {}) {
      const head = encode({ alg: 'ES256', x5c: chain.map(name => der(name).toString('base64')) });
      const data = encode(payload);
      const signature = sign('SHA256', Buffer.from(head + '.' + data), { key: leafKey, dsaEncoding: 'ieee-p1363' });
      return head + '.' + (tamper ? encode({ ...payload, tampered: true }) : data) + '.' + toBase64Url(signature);
    }
  };
}
