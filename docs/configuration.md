# Configuration

WhereWeWere reads environment variables from `.env` in the repository root.

Start from:

```bash
cp .env.example .env
```

## Environment variables

| Variable | Default | Description |
| --- | --- | --- |
| `DATABASE_URL` | — (required in production) | Postgres connection string. The database must be Postgres **with PostGIS** (the Docker Compose stack uses `postgis/postgis`). |
| `SESSION_SECRET` | — (required in production) | Secret used for session/crypto operations. Use a long random value. |
| `DB_PORT` | `5432` | Port the Postgres container publishes (Docker Compose). |
| `SERVER_PORT` | `3001` | Port the API server publishes (Docker Compose). |
| `CLIENT_PORT` | `5173` | Port the client (Nginx) publishes (Docker Compose). |
| `NODE_ENV` | `development` | `development` or `production`. Set to `production` for internet-facing deployments. |
| `PHOTON_URL` | project author's instance | Base URL of the [Photon](https://github.com/komoot/photon) geocoder used for reverse geocoding, place search, and the OSM venue search in the check-in flow. Your location, search text and venue coordinates are sent to this host: set it to your own instance or a public one (e.g. `https://photon.komoot.io`). |
| `TRANSCRIPTION_PORT` | `8000` | Port the optional transcription service publishes (`docker compose --profile transcription up`). See [Audio notes](audio-notes.md). |
| `TRANSCRIPTION_MODEL` | `large-v3` | whisper.cpp model the optional transcription service downloads on its first start. See [Audio notes](audio-notes.md). |
| `HF_TOKEN` | — | Hugging Face read token for the optional speaker diarization service (gated pyannote models). See [Audio notes](audio-notes.md#speaker-identification-optional). |
| `DIARIZATION_PORT` | `8001` | Port the optional diarization service publishes. |
| `DATA_DIR` | `<cwd>/data` | Directory for user data files (uploaded GPS tracks, note audio, etc.). Docker Compose pins this to `/app/data`, backed by the `./data/server` host directory. |

## Security hardening

- `CORS_ORIGINS`
  - Comma-separated list of allowed browser origins.
  - Example: `https://journal.example.com,https://www.journal.example.com`
  - When unset, no cross-origin access is granted (same-origin only), which is what the bundled nginx proxy and the Vite dev proxy need. Set it only if a browser app on a different origin calls the API directly.
- `TRUST_PROXY`
  - Set to `true` when running behind a reverse proxy (Traefik, Caddy, Nginx, etc.), so the server sees the client's real IP (sign-in throttling, the devices list) and HTTPS (the session cookie is then marked `Secure`).
- Accounts
  - Every API request requires a signed-in user; there is no shared API token. Accounts, sessions and recovery are described in [Accounts](accounts.md).

## Notes

- Each account's data is private to it. Integrations (Immich, Dawarich, LLM, and the plugins' API keys) are configured per user on the app's **Data** page (user menu › Data › Connections), not via environment variables. For the LLM, see [LLM](llm.md).
- File imports live on the same **Data** page. Drop files or a folder anywhere on it (or use Choose files / Choose folder; on a phone, the Choose files button). Each file is matched to the importer that reads it (a Google Takeout `My Activity.html` goes to Google Activity › Flights, a `.gpx` to Tracks, a WhereWeWere backup to Backup & Restore) and opened there with its usual preview, so nothing is imported until you confirm. A file several importers read asks which to use; dropping several files queues them, one importer at a time. The landing view lists every supported format. A file nothing reads gets a ready-to-paste request for adding an importer with the repo's `import-data-export` or `create-checkin-plugin` skill.
