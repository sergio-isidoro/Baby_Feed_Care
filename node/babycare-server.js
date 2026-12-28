#!/usr/bin/env node
'use strict';

/*
 * Baby Feed Care — the whole server in Node.js, without dependencies (no npm install).
 * Serves index.html and the accounts/sync API (babycare-api.js).
 *
 *   node node/babycare-server.js                         port 80 (8080 if busy), data in ./data
 *   node node/babycare-server.js --port 8080 --data /var/lib/babycare
 *   node node/babycare-server.js --cert server.crt --key server.key --https-port 443
 *
 * HTTPS (needed to keep an iPhone screen on) uses certificate files you already have,
 * e.g. made once with scripts/make-certs.sh (openssl). Put the authority certificate
 * next to them as ca.crt and phones can download it at /ca.crt.
 */

const fs = require('fs');
const http = require('http');
const https = require('https');
const os = require('os');
const path = require('path');
const createBabycareApi = require('./babycare-api');

function option(name, fallback) {
  const index = process.argv.indexOf('--' + name);

  if (index < 0) {
    return fallback;
  }
  return process.argv[index + 1];
}

const ROOT = path.resolve(option('root', path.join(__dirname, '..')));
const DATA = path.resolve(option('data', process.env.BABYCARE_DATA || path.join(ROOT, 'data')));
const PORT = Number(option('port', process.env.BABYCARE_PORT || 80));
const BIND = option('bind', '0.0.0.0');
const CERT = option('cert', '');
const KEY = option('key', '');
const CA = option('ca', CERT ? path.join(path.dirname(CERT), 'ca.crt') : '');
const HTTPS_PORT = CERT && KEY ? Number(option('https-port', process.env.BABYCARE_HTTPS_PORT || 443)) : 0;
const NAME = option('name', 'babycare');

const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.webmanifest': 'application/manifest+json',
  '.json': 'application/json; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.txt': 'text/plain; charset=utf-8',
};

let httpsReady = 0;
const api = createBabycareApi({ dataDir: DATA, httpsPort: () => httpsReady });

function send(res, status, type, body, extra) {
  res.writeHead(status, Object.assign({
    'Content-Type': type,
    'Content-Length': Buffer.byteLength(body),
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'no-referrer',
  }, extra || {}));
  res.end(body);
}

// Only index.html, sw.js, css/, js/, the font licence and the authority certificate
function serveFile(req, res) {
  let route = '';

  try {
    route = decodeURIComponent((req.url || '/').split('?')[0]);
  } catch (error) {
    send(res, 400, 'text/plain', 'Bad request');
    return;
  }

  if (req.method !== 'GET' && req.method !== 'HEAD') {
    send(res, 405, 'text/plain', 'Method not allowed');
    return;
  }

  let file = null;
  let extra = { 'Cache-Control': 'no-cache' };

  // The notification icon lives inside index.html
  if (route === '/push-icon.png') {
    fs.readFile(path.join(ROOT, 'index.html'), 'utf8', (error, html) => {
      const found = error ? null : /id="app-touch-icon" href="data:image\/png;base64,([A-Za-z0-9+/=]+)"/.exec(html);

      if (!found) {
        send(res, 404, 'text/plain', 'Not found');
        return;
      }
      send(res, 200, 'image/png', Buffer.from(found[1], 'base64'), extra);
    });
    return;
  }
  if (route === '/' || route === '/index.html') {
    file = path.join(ROOT, 'index.html');
  } else if (route === '/sw.js') {
    file = path.join(ROOT, 'sw.js');
  } else if (route === '/manifest.json') {
    file = path.join(ROOT, 'manifest.json');
  } else if (route === '/manifest.webmanifest') {
    file = path.join(ROOT, 'manifest.webmanifest');
  } else if (route.startsWith('/css/') || route.startsWith('/js/') || route.startsWith('/icons/')) {
    if (!route.includes('..') && !route.includes('\\')) {
      const dir = route.startsWith('/css/') ? 'css' : (route.startsWith('/js/') ? 'js' : 'icons');
      const baseDir = path.join(ROOT, dir);
      const candidate = path.resolve(ROOT, route.slice(1));

      if (candidate.startsWith(baseDir + path.sep)) {
        file = candidate;
      }
    }
  } else if (route === '/fonts/Fredoka-OFL.txt') {
    file = path.join(ROOT, 'fonts', 'Fredoka-OFL.txt');
  } else if (route === '/ca.crt' && CA) {
    file = CA;
    extra = { 'Content-Disposition': 'attachment; filename="babycare-ca.crt"' };
  }
  if (file === null) {
    send(res, 404, 'text/plain', 'Not found');
    return;
  }
  fs.readFile(file, (error, body) => {
    if (error) {
      send(res, 404, 'text/plain', 'Not found');
      return;
    }

    const type = route === '/ca.crt' ? 'application/x-x509-ca-cert' : (TYPES[path.extname(file)] || 'application/octet-stream');

    if (req.method === 'HEAD') {
      res.writeHead(200, Object.assign({ 'Content-Type': type, 'Content-Length': body.length }, extra));
      res.end();
      return;
    }
    send(res, 200, type, body, extra);
  });
}

function handle(req, res) {
  const started = Date.now();

  res.on('finish', () => {
    console.log(`${req.socket.remoteAddress}  ${req.method} ${(req.url || '').split('?')[0]} ${res.statusCode} ${Date.now() - started}ms`);
  });
  if (!api(req, res)) {
    serveFile(req, res);
  }
}

function listen(server, ports, label) {
  return new Promise((resolve) => {
    const tryPort = (index) => {
      if (index >= ports.length) {
        resolve(0);
        return;
      }
      server.once('error', (error) => {
        console.log(`${label} port ${ports[index]} not available (${error.code})`);
        tryPort(index + 1);
      });
      server.listen(ports[index], BIND, () => {
        server.removeAllListeners('error');
        resolve(ports[index]);
      });
    };

    tryPort(0);
  });
}

function lanAddresses() {
  const found = [];

  for (const list of Object.values(os.networkInterfaces())) {
    for (const entry of list || []) {
      if ((entry.family === 'IPv4' || entry.family === 4) && !entry.internal && !entry.address.startsWith('169.254.')) {
        found.push(entry.address);
      }
    }
  }
  return found;
}

async function main() {
  if (!fs.existsSync(path.join(ROOT, 'index.html'))) {
    console.error(`index.html not found in ${ROOT}`);
    process.exit(1);
  }

  const port = await listen(http.createServer(handle), PORT === 8080 ? [8080] : [PORT, 8080], 'HTTP');

  if (!port) {
    console.error('No HTTP port available.');
    process.exit(1);
  }
  if (HTTPS_PORT) {
    const secure = https.createServer({ cert: fs.readFileSync(CERT), key: fs.readFileSync(KEY) }, handle);

    httpsReady = await listen(secure, HTTPS_PORT === 8443 ? [8443] : [HTTPS_PORT, 8443], 'HTTPS');
  }

  const suffix = port === 80 ? '' : `:${port}`;

  console.log('');
  console.log('Baby Feed Care is running (Node.js)');
  console.log(`  Folder:  ${ROOT}`);
  console.log(`  Data:    ${DATA}`);
  console.log(`  Open on the phone:  http://${NAME}.local${suffix}`);
  for (const address of lanAddresses()) {
    console.log(`  or by IP address:   http://${address}${suffix}`);
  }
  if (httpsReady) {
    console.log(`  Secure page:        https://${NAME}.local${httpsReady === 443 ? '' : ':' + httpsReady}`);
    if (CA) {
      console.log(`  Certificate:        http://${NAME}.local${suffix}/ca.crt`);
    }
  }
  console.log('Press Ctrl+C to stop.');
  console.log('');
}

main();
