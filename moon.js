#!/usr/bin/env node
// Dynamic moon phase calculator - no hardcoded dates
// Uses astronomical algorithms (Jean Meeus) to calculate moon phases forever

const PI = Math.PI;
const RAD = PI / 180;

// Calculate Julian Date from JS Date
function toJD(date) {
  const y = date.getUTCFullYear();
  const m = date.getUTCMonth() + 1;
  const d = date.getUTCDate() + date.getUTCHours()/24 + date.getUTCMinutes()/1440 + date.getUTCSeconds()/86400;
  let yr = y, mo = m;
  if (mo <= 2) { yr--; mo += 12; }
  const A = Math.floor(yr / 100);
  const B = 2 - A + Math.floor(A / 4);
  return Math.floor(365.25 * (yr + 4716)) + Math.floor(30.6001 * (mo + 1)) + d + B - 1524.5;
}

// Julian Date to JS Date
function fromJD(jd) {
  const z = Math.floor(jd + 0.5);
  const f = jd + 0.5 - z;
  let A = z;
  if (z >= 2299161) { const alpha = Math.floor((z - 1867216.25) / 36524.25); A = z + 1 + alpha - Math.floor(alpha / 4); }
  const B = A + 1524;
  const C = Math.floor((B - 122.1) / 365.25);
  const D = Math.floor(365.25 * C);
  const E = Math.floor((B - D) / 30.6001);
  const day = B - D - Math.floor(30.6001 * E) + f;
  const month = E < 14 ? E - 1 : E - 13;
  const year = month > 2 ? C - 4716 : C - 4715;
  const d = Math.floor(day);
  const frac = day - d;
  return new Date(Date.UTC(year, month - 1, d, Math.floor(frac * 24), Math.floor((frac * 24 % 1) * 60)));
}

// Moon phase calculation using Meeus algorithm (Chapter 49)
// phase: 0=new, 0.25=first quarter, 0.5=full, 0.75=last quarter
function moonPhase(year, month, targetPhase) {
  let k = (year + (month - 1) / 12 - 2000) * 12.3685;
  k = Math.floor(k) + targetPhase;
  
  const T = k / 1236.85;
  const T2 = T * T;
  const T3 = T2 * T;
  const T4 = T3 * T;
  
  let JDE = 2451550.09766 + 29.530588861 * k + 0.00015437 * T2 - 0.000000150 * T3 + 0.00000000073 * T4;
  
  const E = 1 - 0.002516 * T - 0.0000074 * T2;
  
  const M = (2.5534 + 29.10535670 * k - 0.0000014 * T2 - 0.00000011 * T3) * RAD;
  const Mp = (201.5643 + 385.81693528 * k + 0.0107582 * T2 + 0.00001238 * T3 - 0.000000058 * T4) * RAD;
  const F = (160.7108 + 390.67050284 * k - 0.0016118 * T2 - 0.00000227 * T3 + 0.000000011 * T4) * RAD;
  const O = (124.7746 - 1.56375588 * k + 0.0020672 * T2 + 0.00000215 * T3) * RAD;
  
  const A1 = (299.77 + 132.8475848 * k - 0.009173 * T2) * RAD;
  const A2 = (251.88 + 0.016321 * k) * RAD;
  const A3 = (251.83 + 26.651886 * k) * RAD;
  const A4 = (349.42 + 36.412478 * k) * RAD;
  const A5 = (84.66 + 18.206239 * k) * RAD;
  const A6 = (141.74 + 53.303771 * k) * RAD;
  const A7 = (207.14 + 2.453732 * k) * RAD;
  const A8 = (154.84 + 7.306860 * k) * RAD;
  const A9 = (34.52 + 27.261239 * k) * RAD;
  const A10 = (207.19 + 0.121824 * k) * RAD;
  const A11 = (291.34 + 1.844379 * k) * RAD;
  const A12 = (161.72 + 24.198154 * k) * RAD;
  const A13 = (239.56 + 25.513099 * k) * RAD;
  const A14 = (331.55 + 3.592518 * k) * RAD;
  
  let correction = 0;
  
  if (targetPhase === 0 || targetPhase === 0.5) {
    // New or Full moon
    if (targetPhase === 0) {
      correction = -0.40720 * Math.sin(Mp)
        + 0.17241 * E * Math.sin(M)
        + 0.01608 * Math.sin(2 * Mp)
        + 0.01039 * Math.sin(2 * F)
        + 0.00739 * E * Math.sin(Mp - M)
        - 0.00514 * E * Math.sin(Mp + M)
        + 0.00208 * E * E * Math.sin(2 * M)
        - 0.00111 * Math.sin(Mp - 2 * F)
        - 0.00057 * Math.sin(Mp + 2 * F)
        + 0.00056 * E * Math.sin(2 * Mp + M)
        - 0.00042 * Math.sin(3 * Mp)
        + 0.00042 * E * Math.sin(M + 2 * F)
        + 0.00038 * E * Math.sin(M - 2 * F)
        - 0.00024 * E * Math.sin(2 * Mp - M)
        - 0.00017 * Math.sin(O)
        - 0.00007 * Math.sin(Mp + 2 * M)
        + 0.00004 * Math.sin(2 * Mp - 2 * F)
        + 0.00004 * Math.sin(3 * M)
        + 0.00003 * Math.sin(Mp + M - 2 * F)
        + 0.00003 * Math.sin(2 * Mp + 2 * F)
        - 0.00003 * Math.sin(Mp + M + 2 * F)
        + 0.00003 * Math.sin(Mp - M + 2 * F)
        - 0.00002 * Math.sin(Mp - M - 2 * F)
        - 0.00002 * Math.sin(3 * Mp + M)
        + 0.00002 * Math.sin(4 * Mp);
    } else {
      correction = -0.40614 * Math.sin(Mp)
        + 0.17302 * E * Math.sin(M)
        + 0.01614 * Math.sin(2 * Mp)
        + 0.01043 * Math.sin(2 * F)
        + 0.00734 * E * Math.sin(Mp - M)
        - 0.00515 * E * Math.sin(Mp + M)
        + 0.00209 * E * E * Math.sin(2 * M)
        - 0.00111 * Math.sin(Mp - 2 * F)
        - 0.00057 * Math.sin(Mp + 2 * F)
        + 0.00056 * E * Math.sin(2 * Mp + M)
        - 0.00042 * Math.sin(3 * Mp)
        + 0.00042 * E * Math.sin(M + 2 * F)
        + 0.00038 * E * Math.sin(M - 2 * F)
        - 0.00024 * E * Math.sin(2 * Mp - M)
        - 0.00017 * Math.sin(O)
        - 0.00007 * Math.sin(Mp + 2 * M)
        + 0.00004 * Math.sin(2 * Mp - 2 * F)
        + 0.00004 * Math.sin(3 * M)
        + 0.00003 * Math.sin(Mp + M - 2 * F)
        + 0.00003 * Math.sin(2 * Mp + 2 * F)
        - 0.00003 * Math.sin(Mp + M + 2 * F)
        + 0.00003 * Math.sin(Mp - M + 2 * F)
        - 0.00002 * Math.sin(Mp - M - 2 * F)
        - 0.00002 * Math.sin(3 * Mp + M)
        + 0.00002 * Math.sin(4 * Mp);
    }
  }
  
  // Additional corrections
  correction += 0.000325 * Math.sin(A1)
    + 0.000165 * Math.sin(A2)
    + 0.000164 * Math.sin(A3)
    + 0.000126 * Math.sin(A4)
    + 0.000110 * Math.sin(A5)
    + 0.000062 * Math.sin(A6)
    + 0.000060 * Math.sin(A7)
    + 0.000056 * Math.sin(A8)
    + 0.000047 * Math.sin(A9)
    + 0.000042 * Math.sin(A10)
    + 0.000040 * Math.sin(A11)
    + 0.000037 * Math.sin(A12)
    + 0.000035 * Math.sin(A13)
    + 0.000023 * Math.sin(A14);
  
  JDE += correction;
  return fromJD(JDE);
}

// Find the next occurrence of a phase after a given date
function findNextPhase(afterDate, phase) {
  const year = afterDate.getUTCFullYear();
  const month = afterDate.getUTCMonth() + 1;
  
  // Search a few months
  for (let i = -1; i < 14; i++) {
    const m = month + i;
    const y = year + Math.floor((m - 1) / 12);
    const mo = ((m - 1) % 12 + 12) % 12 + 1;
    const d = moonPhase(y, mo, phase);
    if (d > afterDate) return d;
  }
  return null;
}

// Find upcoming phases (both new and full) for the next N months
function findUpcoming(months = 3) {
  const now = new Date();
  const results = [];
  
  for (let i = -1; i < months + 1; i++) {
    const d = new Date(now);
    d.setUTCMonth(d.getUTCMonth() + i);
    const y = d.getUTCFullYear();
    const m = d.getUTCMonth() + 1;
    
    const newMoon = moonPhase(y, m, 0);
    const fullMoon = moonPhase(y, m, 0.5);
    
    if (newMoon > now) results.push({ type: 'new', date: newMoon });
    if (fullMoon > now) results.push({ type: 'full', date: fullMoon });
  }
  
  // Deduplicate by date string and sort
  const seen = new Set();
  return results.filter(r => {
    const key = r.type + r.date.toISOString().slice(0, 10);
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  }).sort((a, b) => a.date - b.date);
}

// Check what notifications should fire today
function checkNotifications() {
  const now = new Date();
  const today = now.toISOString().slice(0, 10);
  const upcoming = findUpcoming(2);
  const alerts = [];
  
  for (const event of upcoming) {
    const eventDate = event.date.toISOString().slice(0, 10);
    const diffMs = event.date - now;
    const diffDays = Math.floor(diffMs / 86400000);
    
    if (event.type === 'full') {
      if (diffDays === 7) alerts.push({ ...event, alert: '1 week', diffDays });
      if (diffDays === 3) alerts.push({ ...event, alert: '3 days', diffDays });
      if (diffDays === 1) alerts.push({ ...event, alert: 'tomorrow', diffDays });
      if (diffDays === 0) alerts.push({ ...event, alert: 'today', diffDays });
    }
    if (event.type === 'new') {
      if (diffDays === 0) alerts.push({ ...event, alert: 'today', diffDays });
    }
  }
  
  return alerts;
}

function formatDate(d) {
  return d.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Europe/Lisbon' })
    + ' ' + d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Lisbon' });
}

// CLI
const cmd = process.argv[2] || 'check';

if (cmd === 'check') {
  const alerts = checkNotifications();
  if (alerts.length === 0) {
    console.log('NO_ALERTS');
    process.exit(1);
  }
  for (const a of alerts) {
    const emoji = a.type === 'full' ? '🌕' : '🌑';
    console.log(`${emoji} ${a.type.toUpperCase()} MOON ${a.alert} — ${formatDate(a.date)}`);
  }
} else if (cmd === 'upcoming') {
  const months = parseInt(process.argv[3]) || 6;
  const upcoming = findUpcoming(months);
  console.log(`🌙 Upcoming moon phases (next ${months} months):\n`);
  for (const e of upcoming) {
    const emoji = e.type === 'full' ? '🌕' : '🌑';
    const diffDays = Math.floor((e.date - new Date()) / 86400000);
    console.log(`  ${emoji} ${e.type.padEnd(4)} ${formatDate(e.date)}  (in ${diffDays}d)`);
  }
} else if (cmd === 'next') {
  const type = process.argv[3] || 'full';
  const phase = type === 'new' ? 0 : 0.5;
  const next = findNextPhase(new Date(), phase);
  const emoji = type === 'new' ? '🌑' : '🌕';
  const diffDays = Math.floor((next - new Date()) / 86400000);
  console.log(`${emoji} Next ${type} moon: ${formatDate(next)} (in ${diffDays} days)`);
} else {
  console.log(`Usage: moon.js <command>
  check      Check if any notifications should fire today
  upcoming   List upcoming phases (optional: months, default 6)
  next       Next full/new moon (e.g. "next full" or "next new")`);
}
