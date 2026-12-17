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

To put it online on free tiers (Vercel + Render + Neon), follow [docs/DEPLOY.md](docs/DEPLOY.md).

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

## Anggaran (budget)

- A plan (Normal, Survival) holds budget lines; each line collects categories and/or tags. Each period uses one plan; new periods take the default plan.
- `finance.AssignLine` decides where an expense counts: event, then tag, then category, then its parent group, else "Di luar anggaran".
- Periods start on the expected payday. A `salary` income within 7 days of it moves that period's start to the salary date (`finance.periods`, rows created lazily).
- Rutin lines (`reserve_remaining`) set their remainder aside, so it is subtracted from "Aman dipakai hari ini" and their spending today does not count against the daily number.
- Rollover is computed live from the transactions of earlier periods on the same plan (up to 6 back), so editing an old expense keeps it right.

## Tagihan (bills)

- A bill stores its rule (monthly on the 20th, or yearly on 20 March), never future rows. `finance.DueDates` computes the schedule; `bill_payments` records only what was paid or skipped.
- Three kinds: `fixed` (kost, internet), `card_statement` (amount = card charges in the statement window, `finance.StatementFor`), and `installment` (created with its plan via `POST /installments`).
- Paying writes the money movement and the payment in one transaction: a fixed bill is an expense, a card bill a transfer into the card, an instalment a transfer of the principal into the loan plus an interest expense (`finance.InstallmentSplit`, flat interest). Undoing a payment deletes those transactions; deleting the transaction from the ledger reopens the bill.
- T in "Aman dipakai hari ini" = unpaid bills due before the next payday (overdue ones too) + bills paid today, because S is the balance at the start of the day. Bill expenses never count against the daily number or a budget line.

## Laporan (reports)

- `GET /finance/reports?around=YYYY-MM-DD&exclude_tags=id,id` returns one payday period: running spending per day, the usual running spending (average of up to 3 earlier whole periods), spending per top-level category against its usual amount by the same day, cash flow of the last 6 periods, top expenses and income sources.
- Only `income` and `expense` rows count. Transfers, opening balances and adjustments are left out, so paying a card or moving money between accounts never looks like spending.
- The pure parts (`finance.Cumulative`, `NormalCurve`, `RollUp`) are in `report_calc.go` with tests.
- Not yet: card instalments spread over their months (needs a way to link a card purchase to an instalment plan).

## Layout

- Phone (< 768px): one column, dock at the bottom, sheets slide up.
- Tablet (768px+): a wider column, sheets open as centred dialogs.
- Desktop (1024px+): the dock becomes a sidebar and each screen splits in two. The summary (`.desk-aside`, the number you came for) stays pinned on the left while the list (`.desk-main`) scrolls on the right. On smaller screens those wrappers are `display: contents`, so the markup stays one column.
- E2E runs every spec twice: Pixel 7 and a 1440×900 desktop.

## Catat cepat + aturan

- A template ("Makan siang") has a category, an optional amount and account, and an optional time window (minutes after midnight, wraps past midnight) and days mask (bit 0 = Senin).
- `/home` returns `suggestions`: active templates whose window covers now, on today's day, not used today yet. The account is the template's own, else the one last used with it, else the latest expense account.
- On Transaksi a tile with an amount and account saves in one tap (with Batal in the toast); one without opens the form filled in. Transactions keep `template_id`; deleting a template keeps them.
- Rules (`match`/`fill` jsonb, decoded into `RuleMatch`/`RuleFill`) only fill the form. `POST /finance/transactions/prefill` returns the first active match by priority; the form fills the category unless you picked one yourself, and says which rule did it.
- Manage both at `/atur`.

## Tabungan + Acara

- A goal lives in one account (normally a savings account). `goal_allocations` hold +in / −out amounts; one that moved money links its transfer leg (`transaction_id`, cascade), so undoing it deletes the transfer.
- Allocated money in an account can't exceed its balance, and taking out can't exceed what the goal holds. "Sudah terkumpul" on create is an `opening` allocation: it counts as saved, not as this period's saving.
- `per_period` is the plan per payday period. A in safe-to-spend = for each goal, min(plan − moved in this period, target − saved).
- An event (Acara) has dates, lines (amount + optional category) and optionally a goal that pays for it. Expenses with `event_id` stay out of the daily number and the budget. Each expense goes on the line with its category (or parent's), else the first line with no category, else "Lainnya".
- E in safe-to-spend = remaining budget of events not paid from a goal, that haven't ended and start before payday. A goal-paid expense from the goal's account takes the money out of the goal automatically.
- Expenses paid from a non-spendable account (savings) don't count against today either.
- Screen: `/tabungan`; the entry form shows Acara chips, on by default when the date falls in an event.
