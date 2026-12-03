// NEARBY (phone-to-phone) latency lab. The Mac only introduces the two phones to each other (signalling) and keeps
// the results; the measured packets go straight between the phones. Local network only: node tools/nearby-lab/server.mjs
import { createServer } from 'node:http';
import { readFileSync, appendFileSync } from 'node:fs';
import { networkInterfaces } from 'node:os';

const page = new URL('index.html', import.meta.url);
const out = new URL('results.jsonl', import.meta.url);
const port = Number(process.env.PORT || 8788);
let session = {};   // { offer, answer }

const body = request => new Promise((done, fail) => {
  let text = '';
  request.on('data', chunk => { text += chunk; if (text.length > 1e5) request.destroy(); });
  request.on('end', () => { try { done(JSON.parse(text)); } catch (error) { fail(error); } });
});

createServer(async (request, response) => {
  const send = (value, type = 'application/json') => {
    response.writeHead(200, { 'content-type': type, 'cache-control': 'no-store' });
    response.end(type === 'application/json' ? JSON.stringify(value) : value);
  };
  try {
    if (request.method === 'GET' && request.url === '/') return send(readFileSync(page), 'text/html; charset=utf-8');
    if (request.method === 'GET' && request.url === '/session') return send(session);
    if (request.method === 'POST' && request.url === '/offer') { session = { offer: await body(request) }; return send({ ok: true }); }
    if (request.method === 'POST' && request.url === '/answer') { session.answer = await body(request); return send({ ok: true }); }
    if (request.method === 'POST' && request.url === '/result') {
      const result = { at: new Date().toISOString(), ...await body(request) };
      appendFileSync(out, JSON.stringify(result) + '\n');
      console.log(JSON.stringify(result));
      return send({ ok: true });
    }
    response.writeHead(404).end();
  } catch {
    response.writeHead(400).end();
  }
}).listen(port, () => {
  const ips = Object.values(networkInterfaces()).flat().filter(n => n.family === 'IPv4' && !n.internal).map(n => n.address);
  console.log(ips.map(ip => `http://${ip}:${port}`).join('  '));
});
