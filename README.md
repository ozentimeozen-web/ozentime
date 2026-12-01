# Ozentime Command Center — Security Layer v1

This starter provides a simple macOS-inspired command page, email OTP gate for `ozentimeozen@gmail.com`, a second-password gate, and feedback/reply storage.

## Important security and deployment notes
- This is a **starter**, not a security audit. Use HTTPS and deploy only to a trusted host.
- The server sends OTP using SMTP. For Gmail SMTP, use a Google App Password (requires 2-Step Verification); never use your regular Gmail password.
- Create `.env` from `.env.example`; replace the second password with a new, strong value (the previously shared password should not be reused), and set SMTP credentials. Do not commit `.env`.
- The app's current UI and API are served together by Express. Deploy as a Node web service (not GitHub Pages alone). Add persistent disk/storage for `data/` on your hosting provider or feedback records can be lost on redeploy.
- The email OTP proves inbox access; it is not Google OAuth sign-in. Only the single allowlisted email is accepted.
- OTP is 6 digits, 5-minute expiry, up to 5 tries. App sessions expire after 8 hours. This prototype keeps sessions/OTP in memory and does not implement advanced rate limiting, CSRF, or audit logging; harden before production.

## Run locally
1. Install Node.js 18+.
2. Copy `.env.example` to `.env` and configure values.
3. In this folder: `npm install`
4. Start: `npm start`
5. Visit `http://localhost:8787`

## Gmail SMTP App Password
Use the sender Gmail account's Google Account settings to enable 2-Step Verification and generate an App Password. Set `SMTP_USER` and `SMTP_PASS` in `.env`. The sender account can be separate from the approved recipient `ozentimeozen@gmail.com`.

## Add a feedback record
The included pipeline can accept JSON from a file or stdin. For this starter, configure its output to the same `data` folder, e.g. Windows PowerShell:
`$env:OZENTIME_OUTPUT_DIR='./data'; node pipeline.js feedback.json`

The dashboard reads JSON files in `data/`. Each record should include an `id`, `createdAt`, `subject`, `feedback`, `customer`, `email`, `category`, `status`, `reply`, and `publicDisplay` fields.


## Important deployment note (fix for HTML/JSON error)

Serve `index.html` from the same Node.js/Express server as `server.js` (the included server serves the `public` folder). Do **not** deploy the dashboard alone on GitHub Pages: Pages is static and cannot run these API routes. If you see `Unexpected token < ... is not valid JSON`, the frontend has received an HTML page instead of the backend JSON response, commonly because the backend is not running or the page is hosted separately. The updated frontend now displays a readable diagnostic instead of the JSON parsing exception.
