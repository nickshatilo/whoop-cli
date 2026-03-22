#!/usr/bin/env node
// WHOOP OAuth2 Authorization Flow - one-time setup
const http = require('http');
const https = require('https');
const fs = require('fs');
const path = require('path');
const { URL } = require('url');

const config = JSON.parse(fs.readFileSync(path.join(__dirname, 'config.json'), 'utf8'));
const tokenPath = path.join(__dirname, 'tokens.json');

const state = Math.random().toString(36).substring(2, 10);

const authUrl = `${config.auth_url}?client_id=${config.client_id}&redirect_uri=${encodeURIComponent(config.redirect_uri)}&response_type=code&scope=${encodeURIComponent(config.scopes)}&state=${state}`;

console.log('\n🦉 Open this URL in your browser to authorize WHOOP:\n');
console.log(authUrl);
console.log('\nWaiting for callback...\n');

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://localhost:8976');
  if (url.pathname !== '/callback') {
    res.writeHead(404);
    res.end('Not found');
    return;
  }

  const code = url.searchParams.get('code');
  const returnedState = url.searchParams.get('state');

  if (returnedState !== state) {
    res.writeHead(400);
    res.end('State mismatch - possible CSRF attack');
    return;
  }

  if (!code) {
    res.writeHead(400);
    res.end('No authorization code received');
    return;
  }

  console.log('✅ Got authorization code, exchanging for tokens...');

  try {
    const tokens = await exchangeCode(code);
    tokens.obtained_at = Date.now();
    fs.writeFileSync(tokenPath, JSON.stringify(tokens, null, 2));
    
    res.writeHead(200, { 'Content-Type': 'text/html' });
    res.end('<html><body style="font-family:sans-serif;text-align:center;padding:60px"><h1>🦉 WHOOP Connected!</h1><p>You can close this tab. Mishele has your tokens.</p></body></html>');
    
    console.log('✅ Tokens saved to tokens.json');
    console.log(`   Access token expires in ${tokens.expires_in}s`);
    
    setTimeout(() => { server.close(); process.exit(0); }, 500);
  } catch (err) {
    res.writeHead(500);
    res.end('Token exchange failed: ' + err.message);
    console.error('❌ Token exchange failed:', err.message);
  }
});

server.listen(8976, () => {
  console.log('🔌 Listening on http://localhost:8976/callback');
});

function exchangeCode(code) {
  return new Promise((resolve, reject) => {
    const body = new URLSearchParams({
      grant_type: 'authorization_code',
      code,
      client_id: config.client_id,
      client_secret: config.client_secret,
      redirect_uri: config.redirect_uri
    }).toString();

    const url = new URL(config.token_url);
    const options = {
      hostname: url.hostname,
      path: url.pathname,
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
        'Content-Length': Buffer.byteLength(body)
      }
    };

    const req = https.request(options, (res) => {
      let data = '';
      res.on('data', chunk => data += chunk);
      res.on('end', () => {
        if (res.statusCode !== 200) {
          reject(new Error(`HTTP ${res.statusCode}: ${data}`));
          return;
        }
        resolve(JSON.parse(data));
      });
    });
    req.on('error', reject);
    req.write(body);
    req.end();
  });
}
