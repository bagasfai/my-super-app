# Deploy (free tier, no card)

| Piece | Host | Free plan catch |
|---|---|---|
| Web (Next.js PWA) + API (Go) | One Vercel Hobby project using Services (Beta) | API runs serverless, so the first request after idle starts a fresh instance |
| Postgres | Neon free, region AWS Singapore | suspends after 5 min idle (wakes in under a second), small storage cap |

`vercel.json` at the repo root declares two services: `web` (root `web/`, Next.js) and `api` (root `api/`, Go preset: `go.mod` + `cmd/api/main.go`, listens on `PORT`). `/api/v1/*` goes to the Go service, everything else to Next. One domain, so the `sid` cookie is first-party and there is no CORS.

## 1. Neon (database)

1. Sign up at neon.com, create a project, region **AWS Asia Pacific (Singapore)**, only the Postgres service on.
2. Skip the "set up with a coding agent" prompt; nothing in the code needs changing.
3. Connect > branch production > **Connection pooling off** > copy the string ending in `sslmode=require`. This is `DATABASE_URL`, a secret: never commit it.

Migrations run by themselves when the API starts (goose, embedded).

## 2. Vercel (web + API)

1. vercel.com: Add New > Project, import `my-super-app`.
2. **Root Directory: leave it at the repo root** (not `web`), so Vercel reads `vercel.json`.
3. Environment variables (Production and Preview):

| Key | Value |
|---|---|
| `DATABASE_URL` | Neon direct URL (secret) |
| `COOKIE_SECURE` | `true` |
| `ALLOW_SIGNUP` | `true` for the first deploy only, then `false` |

4. Deploy. Check `https://<project>.vercel.app/api/v1/healthz` says `ok`.

If the install step complains about pnpm, add `ENABLE_EXPERIMENTAL_COREPACK=1` (the repo pins pnpm 11).

## 3. First login, then close signup

1. Open the Vercel URL, register your account.
2. Set `ALLOW_SIGNUP=false` in Vercel and redeploy. Register now answers 403 `signup_closed`.
3. On the phone, open the URL and install it (Atur > Pasang aplikasi, or Add to Home Screen).

## Security notes

- HTTPS everywhere. The cookie is `HttpOnly; Secure; SameSite=Lax`.
- Login is limited to 10 failed tries per email per 15 minutes, kept in memory per instance (weaker on serverless, where several instances can run).
- Everything except healthz, login and logout needs the session cookie, and signup is closed after the first account.
- Secrets live only in the Vercel dashboard. `.env*` files are ignored.
- Neon free keeps only a short restore window. Back up now and then: `pg_dump "$DATABASE_URL" -Fc -f superapp-$(date +%F).dump`.

## Later: cheap VPS

`api/Dockerfile` builds the same API as a container: `docker run -e DATABASE_URL=... -e COOKIE_SECURE=true -e ALLOW_SIGNUP=false -p 8080:8080 <image>`. Then point the web at it with `API_URL`.
