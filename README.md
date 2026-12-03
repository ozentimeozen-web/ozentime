# Ozentime Command Center

GitHub Pages continues to host the static frontend. The API is a separate Express/Node.js web service and must be deployed to Render (or another Node host); GitHub Pages cannot run the API or send OTP email.

## Frontend API requests
The browser makes these requests to the configured backend URL in `config.js`:

- `POST /api/request-otp` — send the email verification code.
- `POST /api/verify-otp` — validate the code and issue a short-lived proof.
- `POST /api/verify-password` — validate the second password and issue a session token.
- `GET /api/feedback` — list feedback (Bearer session required).
- `PATCH /api/feedback/:id` — update reply/status/public visibility (Bearer session required).
- `GET /health` — backend health check, intended for Render and manual checks.

The API allows browser CORS only from `https://ozentimeozen-web.github.io`, the current GitHub Pages origin for this repository. Requests from other browser origins are rejected. CORS is not authentication; the API still validates OTP, password, and session tokens.

## Deploy backend to Render
1. Push this branch to GitHub. In Render, create a **New + → Blueprint** from `ozentimeozen-web/ozentime` and select branch `fix/backend-custom-domain-deployment`, or create a Web Service from that branch and use the settings in `render.yaml`.
2. Add the environment variables listed below in Render. Never commit `.env` or put backend secrets in `index.html` or `config.js`.
3. Deploy. Verify `https://YOUR-RENDER-SERVICE.onrender.com/health` returns JSON with `ok: true`.
4. Copy the Render service base URL (no trailing slash) into `OZENTIME_API_BASE_URL` in `config.js`, commit that public URL configuration on this branch, and publish the static files (`index.html` and `config.js`) through the existing GitHub Pages workflow/source.
5. Confirm the GitHub Pages site uses the repo root (or otherwise publishes both `index.html` and `config.js`). Do not configure a Pages custom domain as a replacement for the API host.

`render.yaml` defines a Node web service, `npm install`, `npm start`, and `/health` health checks. No deployment has been run as part of this change. A successful health check does not verify SMTP delivery or the authentication flow.

### Render environment variables

Required for a functioning production login/email flow:

- `SECOND_PASSWORD` — choose a new strong password and enter it as a secret in Render.
- `SMTP_HOST` — SMTP provider hostname (e.g. `smtp.gmail.com`).
- `SMTP_PORT` — usually `587` for STARTTLS or `465` for implicit TLS.
- `SMTP_SECURE` — `false` for port 587, `true` for port 465.
- `SMTP_USER` — SMTP sender account username.
- `SMTP_PASS` — SMTP credential/app password; store as a Render secret.

Also configurable:

- `ALLOWED_EMAIL` — only this email may request an OTP; defaults to `ozentimeozen@gmail.com`.
- `MAIL_FROM` — optional sender display address; defaults to `SMTP_USER`.
- `PORT` — set by Render automatically; local default is `8787`.
- `OZENTIME_DATA_DIR` — feedback JSON storage directory; defaults to `./data`.

Render's default filesystem is ephemeral. Feedback records written to `data/` may be lost when the service restarts or redeploys unless persistent storage is configured. For durable records, attach a Render persistent disk and set `OZENTIME_DATA_DIR` to its mount path, or move records to a managed database. The included free-tier Blueprint does not attach a paid disk.

## Local development

1. Use Node.js 18 or newer.
2. `cp .env.example .env` and fill in secrets; do not commit `.env`.
3. Set `OZENTIME_API_BASE_URL` in `config.js` to `http://localhost:8787` for local browser testing. Note: CORS is intentionally restricted to the deployed Pages origin, so local browser access requires using the Pages frontend or temporarily adapting CORS locally (do not deploy a permissive origin).
4. Run `npm install` then `npm start`.
5. Check `http://localhost:8787/health`.

The OTP and session maps are in memory and reset on process restart; this starter is not a production security audit and does not provide persistent sessions or advanced rate limiting.
