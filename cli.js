#!/usr/bin/env node
// WHOOP CLI - Full data access
const https = require('https');
const fs = require('fs');
const path = require('path');

const config = JSON.parse(fs.readFileSync(path.join(__dirname, 'config.json'), 'utf8'));
const tokenPath = path.join(__dirname, 'tokens.json');
const base = 'https://api.prod.whoop.com/developer/v2';
const baseV1 = 'https://api.prod.whoop.com/developer/v1';

// --- HTTP helpers ---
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

let _token;
async function getToken() {
  if (_token) return _token;
  _token = JSON.parse(fs.readFileSync(tokenPath, 'utf8')).access_token;
  return _token;
}

async function api(urlStr) {
  let token = await getToken();
  let data = await get(urlStr, token);
  if (data === null) { _token = await refreshToken(); data = await get(urlStr, _token); }
  return data;
}

async function apiPaginated(urlStr, maxPages = 10) {
  let all = [];
  let url = urlStr;
  for (let i = 0; i < maxPages; i++) {
    const res = await api(url);
    if (res.records) all = all.concat(res.records);
    else return res;
    if (!res.next_token) break;
    const sep = url.includes('?') ? '&' : '?';
    // Remove old nextToken if present
    url = urlStr.replace(/[&?]nextToken=[^&]*/, '') + `${sep}nextToken=${res.next_token}`;
  }
  return all;
}

// --- Formatters ---
function ms2h(ms) { if (!ms) return '0m'; const h = Math.floor(ms / 3600000); const m = Math.floor((ms % 3600000) / 60000); return h > 0 ? `${h}h${m.toString().padStart(2,'0')}m` : `${m}m`; }
function kj2cal(kj) { return Math.round((kj || 0) * 0.239); }
function pct(v) { return v != null ? `${Math.round(v)}%` : '-'; }
function f1(v) { return v != null ? v.toFixed(1) : '-'; }
function ts(iso) { if (!iso) return '-'; const d = new Date(iso); return d.toLocaleDateString('en-GB', { month: 'short', day: 'numeric' }) + ' ' + d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }); }
function dateOnly(iso) { if (!iso) return '-'; return new Date(iso).toLocaleDateString('en-GB', { weekday: 'short', month: 'short', day: 'numeric' }); }

function recoveryEmoji(score) {
  if (score == null) return '⚪';
  if (score >= 67) return '🟢';
  if (score >= 34) return '🟡';
  return '🔴';
}

function formatRecovery(r, verbose) {
  const s = r.score;
  if (!s) return `  Cycle ${r.cycle_id}: not scored`;
  const emoji = recoveryEmoji(s.recovery_score);
  let line = `  ${emoji} ${pct(s.recovery_score)} | HRV: ${f1(s.hrv_rmssd_milli)}ms | RHR: ${Math.round(s.resting_heart_rate)} | SpO2: ${f1(s.spo2_percentage)}%`;
  if (verbose) line += ` | Skin: ${f1(s.skin_temp_celsius)}°C | Calibrating: ${s.user_calibrating}`;
  return line;
}

function formatSleep(s, verbose) {
  const sc = s.score;
  if (!sc) return `  ${ts(s.start)}: not scored${s.nap ? ' (nap)' : ''}`;
  const ss = sc.stage_summary;
  const total = ss.total_in_bed_time_milli - ss.total_awake_time_milli;
  let line = `  ${s.nap ? '💤 Nap' : '😴'} ${ms2h(total)} | Perf: ${pct(sc.sleep_performance_percentage)} | Eff: ${pct(sc.sleep_efficiency_percentage)}`;
  line += ` | REM: ${ms2h(ss.total_rem_sleep_time_milli)} | Deep: ${ms2h(ss.total_slow_wave_sleep_time_milli)} | Light: ${ms2h(ss.total_light_sleep_time_milli)}`;
  if (verbose) {
    line += `\n    Awake: ${ms2h(ss.total_awake_time_milli)} | In bed: ${ms2h(ss.total_in_bed_time_milli)} | Cycles: ${ss.sleep_cycle_count} | Disturbances: ${ss.disturbance_count}`;
    line += `\n    RR: ${f1(sc.respiratory_rate)} | Consistency: ${pct(sc.sleep_consistency_percentage)}`;
    if (sc.sleep_needed) {
      const sn = sc.sleep_needed;
      line += `\n    Need: baseline ${ms2h(sn.baseline_milli)} + debt ${ms2h(sn.need_from_sleep_debt_milli)} + strain ${ms2h(sn.need_from_recent_strain_milli)}`;
    }
  }
  return line;
}

function formatCycle(c, verbose) {
  const s = c.score;
  if (!s) return `  ${dateOnly(c.start)}: not scored`;
  let line = `  🔥 ${dateOnly(c.start)} | Strain: ${f1(s.strain)} | Cal: ${kj2cal(s.kilojoule)} | Avg HR: ${s.average_heart_rate} | Max HR: ${s.max_heart_rate}`;
  if (verbose) line += ` | kJ: ${f1(s.kilojoule)}`;
  return line;
}

function formatWorkout(w, verbose) {
  const s = w.score;
  let line = `  🏋️ ${w.sport_name} | ${ts(w.start)} → ${ts(w.end)}`;
  if (s) {
    line += ` | Strain: ${f1(s.strain)} | Cal: ${kj2cal(s.kilojoule)} | Avg HR: ${s.average_heart_rate} | Max HR: ${s.max_heart_rate}`;
    if (verbose) {
      if (s.distance_meter) line += ` | Dist: ${(s.distance_meter/1000).toFixed(2)}km`;
      if (s.altitude_gain_meter) line += ` | Elev: ${f1(s.altitude_gain_meter)}m`;
      if (s.zone_durations) {
        const z = s.zone_durations;
        line += `\n    Zones: Z0=${ms2h(z.zone_zero_milli)} Z1=${ms2h(z.zone_one_milli)} Z2=${ms2h(z.zone_two_milli)} Z3=${ms2h(z.zone_three_milli)} Z4=${ms2h(z.zone_four_milli)} Z5=${ms2h(z.zone_five_milli)}`;
      }
    }
  }
  return line;
}

// --- Commands ---
const commands = {
  async profile() {
    const [profile, body] = await Promise.all([
      api(`${base}/user/profile/basic`).catch(() => null),
      api(`${baseV1}/user/body_measurement`).catch(() => null)
    ]);
    console.log('👤 Profile');
    console.log(`  Name: ${profile.first_name} ${profile.last_name}`);
    console.log(`  Email: ${profile.email}`);
    console.log(`  User ID: ${profile.user_id}`);
    if (body) {
      console.log(`  Height: ${(body.height_meter * 100).toFixed(1)}cm`);
      console.log(`  Weight: ${body.weight_kilogram.toFixed(1)}kg`);
      console.log(`  Max HR: ${body.max_heart_rate}`);
    }
  },

  async recovery({ days = 7, verbose = false }) {
    const start = daysAgo(days);
    const records = await apiPaginated(`${base}/recovery?limit=25&start=${start}`);
    console.log(`💚 Recovery (last ${days} days) — ${records.length} records`);
    for (const r of records) console.log(formatRecovery(r, verbose));
    if (records.length > 1) {
      const scores = records.filter(r => r.score).map(r => r.score.recovery_score);
      const avg = scores.reduce((a,b) => a+b, 0) / scores.length;
      const hrvs = records.filter(r => r.score).map(r => r.score.hrv_rmssd_milli);
      const avgHrv = hrvs.reduce((a,b) => a+b, 0) / hrvs.length;
      console.log(`  📊 Avg recovery: ${pct(avg)} | Avg HRV: ${f1(avgHrv)}ms`);
    }
  },

  async sleep({ days = 7, verbose = false }) {
    const start = daysAgo(days);
    const records = await apiPaginated(`${base}/activity/sleep?limit=25&start=${start}`);
    const sleeps = records.filter(r => !r.nap);
    const naps = records.filter(r => r.nap);
    console.log(`😴 Sleep (last ${days} days) — ${sleeps.length} sleeps, ${naps.length} naps`);
    for (const s of records) console.log(`  ${dateOnly(s.start)} ${formatSleep(s, verbose)}`);
    if (sleeps.length > 1) {
      const perfs = sleeps.filter(s => s.score).map(s => s.score.sleep_performance_percentage);
      const avgPerf = perfs.reduce((a,b) => a+b, 0) / perfs.length;
      const durations = sleeps.filter(s => s.score).map(s => {
        const ss = s.score.stage_summary;
        return ss.total_in_bed_time_milli - ss.total_awake_time_milli;
      });
      const avgDur = durations.reduce((a,b) => a+b, 0) / durations.length;
      console.log(`  📊 Avg sleep: ${ms2h(avgDur)} | Avg perf: ${pct(avgPerf)}`);
    }
  },

  async strain({ days = 7, verbose = false }) {
    const start = daysAgo(days);
    const records = await apiPaginated(`${base}/cycle?limit=25&start=${start}`);
    console.log(`🔥 Strain/Cycles (last ${days} days) — ${records.length} cycles`);
    for (const c of records) console.log(formatCycle(c, verbose));
    if (records.length > 1) {
      const strains = records.filter(c => c.score).map(c => c.score.strain);
      const avg = strains.reduce((a,b) => a+b, 0) / strains.length;
      const totalCal = records.filter(c => c.score).reduce((a, c) => a + kj2cal(c.score.kilojoule), 0);
      console.log(`  📊 Avg strain: ${f1(avg)} | Total cal: ${totalCal}`);
    }
  },

  async workouts({ days = 7, verbose = false }) {
    const start = daysAgo(days);
    const records = await apiPaginated(`${base}/activity/workout?limit=25&start=${start}`);
    console.log(`🏋️ Workouts (last ${days} days) — ${records.length} workouts`);
    if (records.length === 0) { console.log('  No workouts found.'); return; }
    // Group by sport
    const byType = {};
    for (const w of records) {
      (byType[w.sport_name] = byType[w.sport_name] || []).push(w);
    }
    for (const [sport, ws] of Object.entries(byType)) {
      console.log(`\n  ${sport} (${ws.length}x):`);
      for (const w of ws) console.log(`  ${formatWorkout(w, verbose)}`);
    }
  },

  async today({ verbose = false }) {
    const start = daysAgo(1);
    const [recovery, sleep, cycles, workouts] = await Promise.all([
      apiPaginated(`${base}/recovery?limit=3&start=${start}`),
      apiPaginated(`${base}/activity/sleep?limit=3&start=${start}`),
      apiPaginated(`${base}/cycle?limit=3&start=${start}`),
      apiPaginated(`${base}/activity/workout?limit=5&start=${start}`)
    ]);
    console.log('📊 WHOOP Daily Summary\n');
    if (recovery[0]) { console.log('Recovery:'); console.log(formatRecovery(recovery[0], verbose)); }
    const mainSleep = sleep.find(s => !s.nap);
    if (mainSleep) { console.log('\nSleep:'); console.log(formatSleep(mainSleep, verbose)); }
    const naps = sleep.filter(s => s.nap);
    if (naps.length) { console.log('\nNaps:'); for (const n of naps) console.log(formatSleep(n, verbose)); }
    if (cycles[0]) { console.log('\nStrain:'); console.log(formatCycle(cycles[0], verbose)); }
    if (workouts.length) { console.log('\nWorkouts:'); for (const w of workouts) console.log(formatWorkout(w, verbose)); }
  },

  async all({ days = 7, verbose = false }) {
    await commands.profile();
    console.log('');
    await commands.recovery({ days, verbose });
    console.log('');
    await commands.sleep({ days, verbose });
    console.log('');
    await commands.strain({ days, verbose });
    console.log('');
    await commands.workouts({ days, verbose });
  },

  async raw({ endpoint, days = 7 }) {
    const start = daysAgo(days);
    const data = await apiPaginated(`${base}/${endpoint}?limit=25&start=${start}`);
    console.log(JSON.stringify(data, null, 2));
  },

  async json({ days = 7 }) {
    const start = daysAgo(days);
    const [recovery, sleep, cycles, workouts] = await Promise.all([
      apiPaginated(`${base}/recovery?limit=25&start=${start}`),
      apiPaginated(`${base}/activity/sleep?limit=25&start=${start}`),
      apiPaginated(`${base}/cycle?limit=25&start=${start}`),
      apiPaginated(`${base}/activity/workout?limit=25&start=${start}`)
    ]);
    console.log(JSON.stringify({ recovery, sleep, cycles, workouts, days, fetched_at: new Date().toISOString() }, null, 2));
  }
};

function daysAgo(n) {
  const d = new Date(); d.setDate(d.getDate() - n);
  return encodeURIComponent(d.toISOString().split('T')[0] + 'T00:00:00.000Z');
}

// --- CLI ---
const usage = `
🦉 WHOOP CLI

Usage: whoop <command> [options]

Commands:
  today       Today's summary (recovery + sleep + strain + workouts)
  recovery    Recovery scores
  sleep       Sleep data with stages
  strain      Daily strain/cycles
  workouts    Workout details
  profile     User profile & body measurements
  all         Everything combined
  json        Raw JSON export (all data)
  raw <ep>    Raw endpoint (e.g. "activity/sleep")

Options:
  --days N    Look back N days (default: 7)
  -v          Verbose output (extra details)
  --help      Show this help
`.trim();

async function main() {
  const args = process.argv.slice(2);
  if (args.includes('--help') || args.length === 0) { console.log(usage); return; }

  const cmd = args[0];
  const verbose = args.includes('-v') || args.includes('--verbose');
  const daysIdx = args.indexOf('--days');
  const days = daysIdx >= 0 ? parseInt(args[daysIdx + 1]) || 7 : 7;

  if (cmd === 'raw') {
    const ep = args[1];
    if (!ep) { console.error('Usage: whoop raw <endpoint>'); process.exit(1); }
    await commands.raw({ endpoint: ep, days });
  } else if (commands[cmd]) {
    await commands[cmd]({ days, verbose });
  } else {
    console.error(`Unknown command: ${cmd}\n`);
    console.log(usage);
    process.exit(1);
  }
}

main().catch(err => { console.error('❌', err.message); process.exit(1); });
