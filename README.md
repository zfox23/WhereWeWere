# WhereWeWere

WhereWeWere is a privacy-first, self-hosted life journal.

It helps you record where you were, how you felt, and how you slept, then browse everything in one timeline on infrastructure you control.

## Documentation

- [Getting Started](docs/getting-started.md)
- [Configuration](docs/configuration.md)
- [Accounts & Sign-in](docs/accounts.md)
- [Sharing](docs/sharing.md)
- [Audio notes & transcription](docs/audio-notes.md)
- [LLM (AI summaries & forecasts)](docs/llm.md)
- [Deployment](docs/deployment.md)
- [Unraid Deployment](docs/unraid.md)
- [Troubleshooting](docs/troubleshooting.md)
- [Testing Strategy](docs/testing-strategy.md)

## Features

- Location check-ins with venue details, notes, and maps (Overpass/Nominatim venue search)
- Mood check-ins with custom Activity support
- Sleep logging with duration calculation, including a Sleep as Android webhook
- GPS track import (PostGIS-backed) with activity type, distance, and duration
- Media check-ins for movies, TV shows (with episode tracking), games, books, and board games, with TMDB/IGDB/Hardcover metadata
- A Profile page with reflection-worthy stats, plus LLM-assisted reflection summaries
- Unified timeline across all check-in types
- Data import flows (Swarm, Google Timeline / Location History, Daylio, Sleep as Android, Yamtrack, notes from text files, audio, and a LinkedIn data export) and a Plex scrobble webhook
- Notes with markdown, tags, audio (transcribed), and file attachments of any type
- Optional integrations with Immich, Dawarich, and a local OpenAI-compatible LLM such as llama.cpp's llama-server ([LLM](docs/llm.md)); music scrobbles arrive from [multi-scrobbler](docs/music.md); watch and phone health data (steps, heart rate, workouts) arrives from Android Health Connect ([Health](docs/health.md))
- Installable PWA for mobile and desktop
- Full backup & restore (JSON and ZIP bundles, including uploaded files)

## Security Scope

WhereWeWere has password sign-in with separate, private accounts (a household, a few friends). There is no self sign-up or email: an administrator creates accounts and resets passwords.

- Every user's journal is private; administrators manage accounts but can't see anyone else's data. Venues are a shared catalog.
- Set the initial admin password before first use: see [Accounts & Sign-in](docs/accounts.md).
- If you expose it publicly, use HTTPS; see [Configuration](docs/configuration.md) for `CORS_ORIGINS` and proxy settings.

## Motivation

I used Swarm, Last.fm, Google Location History, Google Photos, and similar services for years. The overwhelming amount of personal history stored by third parties pushed me toward self-hosting.

WhereWeWere is the result of that shift: keep personal context data in systems you control, while still getting rich timeline and reflection features.

## Architecture

WhereWeWere is an npm-workspaces monorepo with three packages:

- `shared` — types and plugin manifests shared by client and server
- `server` — Express API backed by Postgres/PostGIS (migrations run automatically on startup)
- `client` — React + Vite PWA served by Nginx, with Leaflet maps

`vendor/band-class` is the Band Class toy, a package of its own that's developed in a separate repo; what's here is built from it (`npm run vendor` there) and shouldn't be edited. `plugins/music/services/bandHost.ts` and `plugins/music/ui/bandHost.tsx` connect it to WhereWeWere.

Check-in types are **plugins** under `plugins/` (currently: `location`, `mood`, `sleep`, `tracks`, `media`). Each plugin ships a shared manifest plus client and server halves, and is registered in the client/server registries to contribute timeline entries, forms, profile tabs, data settings, and its own API routes.

## Development

Requires Node.js `^22.22.2 || ^24.15.0 || >=26.0.0` and a local Postgres with PostGIS enabled.

```bash
npm install
cp .env.example .env   # point DATABASE_URL at a PostGIS database
npm run dev            # builds shared, then runs server and client concurrently
npm run user:set-password --workspace=server -- default --generate   # first sign-in: prints a temporary password
```

- Client: `http://localhost:5173` (Vite dev server; `/api` is proxied to the server)
- Server: `http://localhost:3001` (health check at `/healthz`)

Testing:

```bash
npm run test            # client + server unit tests
npm run test:integration  # backend integration tests (needs TEST_DATABASE_URL in .env; wipes that DB)
```

See [Testing Strategy](docs/testing-strategy.md) for details.
