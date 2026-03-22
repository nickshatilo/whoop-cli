# 🦉 WHOOP CLI

A zero-dependency Node.js CLI for the [WHOOP](https://www.whoop.com/) API. Pull recovery, sleep, strain, and workout data straight from your terminal — or wire it into [OpenClaw](https://openclaw.ai) for AI-powered morning briefings.

Built as an [OpenClaw AgentSkill](https://docs.openclaw.ai) but works standalone too.

## Features

- **Recovery** — scores, HRV, RHR, SpO2
- **Sleep** — duration, stages (REM/deep/light), performance, efficiency, sleep need
- **Strain** — daily strain scores, calories, heart rate
- **Workouts** — per-activity breakdown with zones, distance, elevation
- **Moon phases** — astronomical calculator (Jean Meeus) for full/new moon tracking
- **Morning wake detection** — detect when you're awake via strain threshold
- **JSON export** — pipe data into anything
- **Auto token refresh** — OAuth2 with seamless refresh

## Quick Start

### 1. Create a WHOOP Developer App

1. Go to [developer.whoop.com](https://developer.whoop.com/)
2. Create an application
3. Set redirect URI to `http://localhost:8976/callback`
4. Note your **Client ID** and **Client Secret**

### 2. Install

```bash
git clone https://github.com/nickshatilo/whoop-cli.git
cd whoop-cli

# Copy and fill in your credentials
cp config.example.json config.json
# Edit config.json with your client_id and client_secret
```

### 3. Authenticate

```bash
node auth.js
# Opens browser → authorize → tokens saved automatically
```

### 4. Use It

```bash
# Today's summary
node cli.js today

# Recovery (last 7 days)
node cli.js recovery

# Sleep with full details
node cli.js sleep -v

# Workouts (last 14 days)
node cli.js workouts --days 14

# Raw JSON export
node cli.js json --days 30
```

#### Optional: Add to PATH

```bash
chmod +x cli.js
ln -s "$(pwd)/cli.js" ~/bin/whoop
# Now just: whoop today
```

## Commands

| Command | Description |
|---------|-------------|
| `today` | Daily summary (recovery + sleep + strain + workouts) |
| `recovery` | Recovery scores with HRV, RHR, SpO2 |
| `sleep` | Sleep data with stage breakdown |
| `strain` | Daily strain/cycle data |
| `workouts` | Workout details grouped by sport |
| `profile` | User profile & body measurements |
| `all` | Everything combined |
| `json` | Full JSON export (all data types) |
| `raw <endpoint>` | Raw API endpoint (e.g. `raw activity/sleep`) |

### Options

| Flag | Description |
|------|-------------|
| `--days N` | Look back N days (default: 7) |
| `-v` / `--verbose` | Extra details (zones, sleep need, etc.) |

## Extra Scripts

### `fetch.js` — Daily Data Fetcher

Cron-friendly script that pulls today's data as JSON or a formatted summary:

```bash
node fetch.js            # JSON output
node fetch.js --summary  # Human-readable summary
```

### `morning-check.js` — Wake Detection

Checks if current strain > threshold to detect you're awake. Useful for triggering morning briefings:

```bash
node morning-check.js && echo "Awake!" || echo "Still sleeping"
```

### `moon.js` — Moon Phase Calculator

Astronomical moon phase calculator using Jean Meeus algorithms:

```bash
node moon.js check       # Notifications for today
node moon.js upcoming    # Next 6 months of phases
node moon.js next full   # Next full moon
node moon.js next new    # Next new moon
```

## OpenClaw Integration

### As an AgentSkill

Wire it into your OpenClaw assistant for AI-powered health briefings:

1. Clone into your workspace: `~/clawd/whoop/`
2. Add a cron job for morning briefings:

```yaml
# Example: check every 15 min from 6-10 AM, send briefing when awake
schedule:
  kind: cron
  expr: "*/15 6-10 * * *"
  tz: Europe/Lisbon
```

3. Your assistant can run `whoop today -v` and weave the data into conversational morning briefings with recovery advice, workout suggestions, and sleep analysis.

### Example Morning Briefing

> 🟢 **Recovery: 82%** | HRV: 105ms | RHR: 48
>
> 😴 **Sleep: 7h45m** (92% perf) | REM: 1h50m | Deep: 2h15m
>
> Yesterday: Cycling (strain 12.4) + Yoga (strain 4.2)
>
> 💡 Green recovery + great sleep — perfect day for a high-intensity session!

## File Structure

```
whoop-cli/
├── cli.js              # Main CLI (chmod +x, symlink to ~/bin/whoop)
├── auth.js             # One-time OAuth2 authorization flow
├── fetch.js            # Cron-friendly daily data fetcher
├── morning-check.js    # Wake detection via strain threshold
├── moon.js             # Astronomical moon phase calculator
├── config.json         # Your OAuth credentials (git-ignored)
├── config.example.json # Template for config.json
├── tokens.json         # OAuth tokens (git-ignored, auto-managed)
└── README.md
```

## API Notes

- Base URL: `https://api.prod.whoop.com/developer/v2`
- Auth: OAuth2 with PKCE
- Rate limits: be reasonable (the CLI is naturally gentle)
- Tokens auto-refresh on 401 responses
- Profile is v2, body measurements are v1

## Requirements

- Node.js 18+ (zero npm dependencies — just stdlib `https`, `fs`, `path`, `http`)
- A WHOOP membership & strap
- A [WHOOP Developer](https://developer.whoop.com/) account

## License

MIT — do whatever you want with it 🦉
