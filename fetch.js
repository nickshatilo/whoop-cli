#!/usr/bin/env node
// WHOOP Daily Data Fetcher - called by cron
const https = require('https');
const fs = require('fs');
const path = require('path');

const config = JSON.parse(fs.readFileSync(path.join(__dirname, 'config.json'), 'utf8'));
const tokenPath = path.join(__dirname, 'tokens.json');
const base = 'https://api.prod.whoop.com/developer/v2';

function post(urlStr, body, headers) {
  return new Promise((resolve, reject) => {
    const url = new URL(urlStr);
    const options = { hostname: url.hostname, path: url.pathname, method: 'POST',
      headers: { ...headers, 'Content-Length': Buffer.byteLength(body) } };
    const req = https.request(options, res => {
      let data = ''; res.on('data', c => data += c);
      res.on('end', () => res.statusCode === 200 ? resolve(data) : reject(new Error(`HTTP ${res.statusCode}: ${data}`)));
    }); req.on('error', reject); req.write(body); req.end();
  });
}

function get(urlStr, token) {
  return new Promise((resolve, reject) => {
    const url = new URL(urlStr);
    https.get({ hostname: url.hostname, path: url.pathname + url.search, headers: { 'Authorization': `Bearer ${token}` } }, res => {
      let data = ''; res.on('data', c => data += c);
      res.on('end', () => {
        if (res.statusCode === 401) return resolve(null);
        if (res.statusCode !== 200) return reject(new Error(`HTTP ${res.statusCode}: ${data}`));
        resolve(JSON.parse(data));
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

async function fetchWithRetry(urlStr, token) {
  let data = await get(urlStr, token);
  if (data === null) { token = await refreshToken(); data = await get(urlStr, token); }
  return { data, token };
}

function ms2h(ms) { const h = Math.floor(ms / 3600000); const m = Math.floor((ms % 3600000) / 60000); return `${h}h${m.toString().padStart(2,'0')}m`; }

async function main() {
  let token;
  try { token = JSON.parse(fs.readFileSync(tokenPath, 'utf8')).access_token; }
  catch { console.error('❌ No tokens. Run auth.js first.'); process.exit(1); }

  const now = new Date();
  const yesterday = new Date(now); yesterday.setDate(yesterday.getDate() - 1);
  const start = yesterday.toISOString().split('T')[0] + 'T00:00:00.000Z';

  const params = `limit=5&start=${encodeURIComponent(start)}`;

  let recovery, sleep, cycles, workouts;
  try {
    ({ data: recovery, token } = await fetchWithRetry(`${base}/recovery?${params}`, token));
    ({ data: sleep, token } = await fetchWithRetry(`${base}/activity/sleep?${params}`, token));
    ({ data: cycles, token } = await fetchWithRetry(`${base}/cycle?${params}`, token));
    ({ data: workouts, token } = await fetchWithRetry(`${base}/activity/workout?${params}`, token));
  } catch (err) { console.error('❌ API error:', err.message); process.exit(1); }

  // Format output as JSON
  const output = { recovery: recovery?.records, sleep: sleep?.records, cycles: cycles?.records, workouts: workouts?.records, fetched_at: now.toISOString() };
  
  if (process.argv.includes('--summary')) {
    // Human-readable summary
    const r = recovery?.records?.[0];
    const s = sleep?.records?.find(x => !x.nap);
    const c = cycles?.records?.[0];
    const w = workouts?.records || [];

    let lines = [];
    if (r?.score) {
      const emoji = r.score.recovery_score >= 67 ? '🟢' : r.score.recovery_score >= 34 ? '🟡' : '🔴';
      lines.push(`${emoji} **Recovery: ${Math.round(r.score.recovery_score)}%** | HRV: ${r.score.hrv_rmssd_milli.toFixed(1)}ms | RHR: ${Math.round(r.score.resting_heart_rate)} | SpO2: ${r.score.spo2_percentage.toFixed(1)}%`);
    }
    if (s?.score) {
      const ss = s.score.stage_summary;
      const totalSleep = ss.total_in_bed_time_milli - ss.total_awake_time_milli;
      const perf = s.score.sleep_performance_percentage;
      lines.push(`😴 **Sleep: ${ms2h(totalSleep)}** (${Math.round(perf)}% perf) | REM: ${ms2h(ss.total_rem_sleep_time_milli)} | Deep: ${ms2h(ss.total_slow_wave_sleep_time_milli)} | RR: ${s.score.respiratory_rate.toFixed(1)}`);
    }
    if (c?.score) {
      lines.push(`🔥 **Strain: ${c.score.strain.toFixed(1)}** | Cal: ${Math.round(c.score.kilojoule * 0.239)} | Avg HR: ${c.score.average_heart_rate} | Max HR: ${c.score.max_heart_rate}`);
    }
    if (w.length > 0) {
      const wl = w.map(x => `${x.sport_name} (${x.score?.strain?.toFixed(1) || '?'})`).join(', ');
      lines.push(`🏋️ **Workouts:** ${wl}`);
    }
    console.log(lines.join('\n'));
  } else {
    console.log(JSON.stringify(output, null, 2));
  }
}

main().catch(err => { console.error(err); process.exit(1); });
