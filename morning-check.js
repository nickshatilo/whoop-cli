#!/usr/bin/env node
// Morning wake detection - checks if current strain > 3 (Nick is awake)
// Exit code 0 = awake, exit code 1 = still sleeping
const https = require('https');
const fs = require('fs');
const path = require('path');

const config = JSON.parse(fs.readFileSync(path.join(__dirname, 'config.json'), 'utf8'));
const tokenPath = path.join(__dirname, 'tokens.json');
const base = 'https://api.prod.whoop.com/developer/v2';

function post(urlStr, body, headers) {
  return new Promise((resolve, reject) => {
    const url = new URL(urlStr);
    const opts = { hostname: url.hostname, path: url.pathname, method: 'POST',
      headers: { ...headers, 'Content-Length': Buffer.byteLength(body) } };
    const req = https.request(opts, res => {
      let d = ''; res.on('data', c => d += c);
      res.on('end', () => res.statusCode === 200 ? resolve(d) : reject(new Error(`HTTP ${res.statusCode}: ${d}`)));
    }); req.on('error', reject); req.write(body); req.end();
  });
}

function get(urlStr, token) {
  return new Promise((resolve, reject) => {
    const url = new URL(urlStr);
    https.get({ hostname: url.hostname, path: url.pathname + url.search, headers: { 'Authorization': `Bearer ${token}` } }, res => {
      let d = ''; res.on('data', c => d += c);
      res.on('end', () => {
        if (res.statusCode === 401) return resolve(null);
        if (res.statusCode !== 200) return reject(new Error(`HTTP ${res.statusCode}: ${d}`));
        resolve(JSON.parse(d));
      });
    }).on('error', reject);
  });
}

async function refreshToken() {
  const tokens = JSON.parse(fs.readFileSync(tokenPath, 'utf8'));
  const body = new URLSearchParams({ grant_type: 'refresh_token', refresh_token: tokens.refresh_token,
    client_id: config.client_id, client_secret: config.client_secret }).toString();
  const newTokens = JSON.parse(await post(config.token_url, body, { 'Content-Type': 'application/x-www-form-urlencoded' }));
  newTokens.obtained_at = Date.now();
  fs.writeFileSync(tokenPath, JSON.stringify(newTokens, null, 2));
  return newTokens.access_token;
}

async function api(urlStr) {
  let token = JSON.parse(fs.readFileSync(tokenPath, 'utf8')).access_token;
  let data = await get(urlStr, token);
  if (data === null) { token = await refreshToken(); data = await get(urlStr, token); }
  return data;
}

async function main() {
  const now = new Date();
  const todayStart = now.toISOString().split('T')[0] + 'T00:00:00.000Z';
  
  const cycles = await api(`${base}/cycle?limit=1&start=${encodeURIComponent(todayStart)}`);
  const current = cycles?.records?.[0];
  
  if (!current || !current.score) {
    console.log('NO_DATA');
    process.exit(1);
  }
  
  const strain = current.score.strain;
  console.log(`STRAIN:${strain.toFixed(2)}`);
  
  if (strain > 0.1) {
    process.exit(0); // Awake!
  } else {
    process.exit(1); // Still sleeping
  }
}

main().catch(err => { console.error('ERROR:', err.message); process.exit(1); });
