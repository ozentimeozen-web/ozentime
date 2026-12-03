# Ozentime Command Center

## Architecture

GitHub Pages serves the existing static HTML/CSS/JavaScript frontend. One small Express/Node.js service provides the API and sends OTP email through SMTP. The browser uses native `fetch`; no frontend framework is required. There is no database.

The frontend API base URL is configured once in `config.js` as `OZENTIME_API_BASE_URL`. Set it to the deployed backend origin (for example, `https://your-service.onrender.com`, with no trailing slash). It is public URL configuration, not a secret. The current placeholder intentionally does not point to a live service. The frontend must be published with this value set before requests can succeed; do not make relative `/api/...` requests to GitHub Pages.

## API used by the frontend

- `POST /api/request-otp` — send an email verification code.
- `POST /api/verify-otp` — verify the code and issue a short-lived proof.
- `POST /api/verify-password` — verify the second password and issue a session token.
- `GET /api/feedback` — list feedback; requires a Bearer session token.
- `PATCH /api/feedback/:id` — update reply, status, and public visibility; requires a Bearer session token.
- `GET /api/health` — JSON health check; no authentication required.

API errors and unknown routes return JSON. CORS allows browser requests only from the actual GitHub Pages origin, `https://ozentimeozen-web.github.io`. CORS is not authentication; the API still verifies login and session credentials.

## Persistent data, no database

Feedback records remain individual JSON files. OTP hashes, short-lived proofs, and session records are stored in `auth-state.json` alongside them; the file is written atomically with restrictive permissions. In production, both are under `/var/data`, a persistent Render disk declared in `render.yaml`. This avoids a database, but the Render disk requires a paid service plan and is tied to one service instance. Do not remove the disk or change `OZENTIME_DATA_DIR` to an ephemeral path if these records must survive restarts and deploys. Keep backups of important feedback.

## Backend setup

The Render Blueprint uses this branch, runs `npm install` and `npm start`, and checks `/api/health`. Configure these values in the backend host's environment; do not put secrets in `config.js`, the frontend, or Git:

- `SECOND_PASSWORD` — choose a new strong password.
- `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER`, `SMTP_PASS` — SMTP connection and credentials.
- `MAIL_FROM` — optional sender address; defaults to `SMTP_USER`.
- `ALLOWED_EMAIL` — optional; defaults to `ozentimeozen@gmail.com`.
- `PORT` — supplied by Render; local default is `8787`.
- `OZENTIME_DATA_DIR` — set by the Blueprint to the persistent disk mount `/var/data`.

After creating and configuring the backend service, put its actual public origin in `config.js`, publish the static frontend through the existing GitHub Pages source, and check `https://your-service.onrender.com/api/health` for JSON `{ "ok": true, ... }`. No backend URL is available in this repository yet, so the placeholder must be replaced with the URL assigned by the hosting provider. Deployment and publishing are not performed by this change.

## Existing dependencies

The backend uses only three npm dependencies: Express for HTTP routing, dotenv for local environment files, and Nodemailer for SMTP. The rest uses Node.js built-ins. The frontend uses no npm dependencies.

## Local development

Use Node.js 18 or newer, create a local `.env` from `.env.example`, and set the secret environment variables. Set `OZENTIME_DATA_DIR=./data` for local persistence, run `npm install` and `npm start`, and check `http://localhost:8787/api/health`. Browser calls from `localhost` are intentionally blocked by production CORS; use the deployed Pages frontend or temporarily allow a local origin only in a local development configuration. Never deploy permissive CORS.
