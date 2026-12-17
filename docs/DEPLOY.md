# Deploy (free tier)

| Piece | Host | Free plan catch |
|---|---|---|
| Web (Next.js PWA) | Vercel Hobby | none for personal use |
| API (Go, Docker) | Render free web service, region Singapore | sleeps after 15 min idle, first request after that waits about a minute |
| Postgres | Neon free, region AWS Singapore | suspends after 5 min idle (wakes in under a second), small storage cap |

The browser only talks to the Vercel domain. Vercel forwards `/api/*` to the Render URL (`web/next.config.ts`), so the `sid` cookie stays first-party and the API needs no CORS.

## 1. Neon (database)

1. Sign up at neon.com, create a project, Postgres 17, region **AWS Asia Pacific (Singapore)**.
2. Database name `superapp`. Keep the default role (do not name it `finance` or `core`; see the search_path gotcha).
3. Copy the **direct** connection string (Connection details, pooling **off**). It ends with `?sslmode=require`. This is `DATABASE_URL`. It is a secret: never commit it.

Migrations run by themselves every time the API starts (goose, embedded).

## 2. Render (API)

1. Push the repo to GitHub.
2. render.com: New > Blueprint, pick the repo. It reads `render.yaml` (Docker, free plan, Singapore, root `api/`).
3. When asked, paste `DATABASE_URL` from Neon.
4. Wait for the deploy, then open `https://<service>.onrender.com/healthz`: it should say `ok`.

Env vars on the service:

| Key | Value |
|---|---|
| `DATABASE_URL` | Neon direct URL (secret) |
| `COOKIE_SECURE` | `true` |
| `ALLOW_SIGNUP` | `true` for the first deploy only, then `false` |
| `PORT` | set by Render, the API reads it |

## 3. Vercel (web)

1. vercel.com: Add New > Project, import the repo.
2. **Root Directory: `web`**. Framework: Next.js (auto).
3. Environment variable `API_URL` = `https://<service>.onrender.com` (no trailing slash), for Production and Preview. The build fails on purpose if it is missing.
4. If the install step complains about pnpm, also add `ENABLE_EXPERIMENTAL_COREPACK=1` (the repo pins pnpm 11 in `packageManager`).
5. Deploy and open the `*.vercel.app` URL.

## 4. First login, then close signup

1. Open the Vercel URL, register your account.
2. On Render set `ALLOW_SIGNUP=false` and let it redeploy. Register now answers 403 `signup_closed`.
3. On the phone, open the URL in Chrome/Safari and install it (Atur > Pasang aplikasi, or the browser's Add to Home Screen).

## Security notes

- HTTPS everywhere (Vercel, Render and Neon all enforce TLS). The cookie is `HttpOnly; Secure; SameSite=Lax`.
- Login is limited to 10 failed tries per email per 15 minutes (in memory, resets on restart).
- The Render URL is public too, but everything except `/healthz`, login and logout needs the session cookie, and signup is closed.
- Secrets live only in the Render and Vercel dashboards. `.env*` files are ignored.
- Neon free keeps only a short restore window. Take your own backup now and then: `pg_dump "$DATABASE_URL" -Fc -f superapp-$(date +%F).dump`.

## Optional: no cold start

A free pinger (for example cron-job.org) calling `https://<service>.onrender.com/healthz` every 10 minutes keeps the API awake. One service running all month is about 744 hours, inside Render's 750 free hours. `/healthz` does not touch the database, so Neon still sleeps.

## Later: cheap VPS

The same `api/Dockerfile` runs anywhere: `docker run -e DATABASE_URL=... -e COOKIE_SECURE=true -e ALLOW_SIGNUP=false -p 8080:8080 <image>`.
