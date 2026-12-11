# my-super-app

Personal super app, one repo and one app. Modules so far: finance (Transaksi, Wallet). Later modules (Anggaran, Tagihan, Journal, ...) go in as new packages under `api/internal/<module>` with their own schema, plus new pages under `web/app/(app)/`.

Stack: Go API (chi, pgx + sqlc, goose) + Postgres + Next.js.
Design: see the "Desain database & API" doc and `docs/mockup/` (approved mockup source).

## Run it

```bash
make db     # Postgres 17 in Docker on localhost:5434 (user/pass: app/app, db: superapp)
make api    # http://localhost:8080, migrations run automatically
make web    # http://localhost:3100  (open this one)
```

Register at `/login`, add accounts in Wallet, then record spending with the + button.

## Layout

```
api/
  cmd/api/main.go           wiring: config, pool, migrations, router
  db/migrations/*.sql       goose migrations, embedded into the binary
  db/queries/{core,finance} SQL that sqlc turns into Go (internal/*/coredb, findb; don't edit those)
  internal/platform/        config, clock, db helpers, httpx (JSON + error shape)
  internal/core/            users, sessions (argon2id + DB session cookie), tags
  internal/finance/         accounts, categories, transactions, transfers, periods, safe-to-spend
web/
  app/(app)/page.tsx        Transaksi screen
  app/(app)/wallet/         Wallet screen
  components/               sheet, keypad, calendar, ledger, ...
  lib/                      api client, formatting, types
```

## Rules the code keeps

- Money is `bigint` whole rupiah. `amount` > 0 money in, < 0 money out, for every account (debt included).
- A balance is always `SUM(amount)`; opening balances and corrections are transactions (`opening`, `adjustment`).
- A transfer is two rows sharing `transfer_group_id` (+ an optional fee row).
- Every query takes `user_id` from the session, never from the request body.
- `finance` may import `core`; `core` never imports `finance` (new-user setup goes through `core.OnNewUser`).

After editing SQL in `api/db/queries`, run `make sqlc`.

## Tests

- `make test` runs the Go tests and the web unit tests (Vitest, `web/lib/**/*.test.ts`).
- `make e2e` runs the Playwright tests in `web/e2e/`. It needs `make db` and `make api` running; it starts the web dev server on :3100 if one isn't up. Each test signs up its own user.
- First time only: `cd web && pnpm exec playwright install chromium`.
