## Crypto platform (NestJS + Prisma + React)

### Current payment flow

The active API uses direct USDT deposits, not BTCPay invoices or webhooks.
It returns a platform receiving address and exact amount, watches configured
TRC20/BEP20/ERC20 networks, and verifies transaction IDs on-chain as a fallback.
The old BTCPay setup instructions below describe legacy infrastructure only.
`WebhooksModule` is not imported by the active application.

For local development, start PostgreSQL, generate/apply the Prisma schema, and
run the API and React frontend:

```bash
pnpm --filter @repo/db exec prisma migrate deploy
pnpm --filter @repo/db exec prisma generate
pnpm --filter @repo/api start
pnpm --filter ./apps/frontend start
```

Set `DATABASE_URL` for your database and `REACT_APP_API_URL` for the frontend's API
host. Receiving addresses, token contracts, and chain providers must be configured
for each enabled network. Never put signing keys in the browser.

### Site operations dashboard

An existing account with the database role `ADMIN` can open `/admin` using
**Site operations** in the account menu or sidebar. Role checks run against the
database on every authenticated API request; changing browser storage or JWT
role claims does not grant access. This dashboard does not manage server
configuration, private keys, deployments, or administrator roles.

- **Overview:** pending activity and customer account balances by currency.
  These are stored internal balances, not verified blockchain custody totals.
- **Deposits:** searchable/paginated records and status filters; review notes
  are recorded without crediting money. **Verify payment** requires a successful
  confirmed on-chain transaction for the configured token and receiving address,
  a matching deposit amount, and a matching sender when one was recorded.
  Ambiguous ownership is blocked. No offline/manual "mark paid" option exists.
  EVM transaction-ID verification uses `EVM_MIN_CONFIRMATIONS` (default 3),
  consistent with the watcher. TRON addresses are case-sensitive.
- **Withdrawals:** approve/reject pending requests with a decision note. Request
  creation already deducts the gross amount; approval checks the reservation,
  not a second available balance. Rejection refunds the reservation exactly once.
  Decisions, refunds, notifications, and audit entries commit together.
  **Approval does not broadcast funds.** The dashboard intentionally does not
  expose the legacy broadcast/monitor actions: those still contain mock EVM
  broadcasts and time-based completion. Historical transaction/completion fields
  are shown as recorded, not as freshly verified chain settlement.
  Wallet addresses shown are current profile addresses, not immutable payout
  destinations.
- **Users:** search accounts, view balances, and filter their deposit,
  withdrawal, and ledger activity. Passwords and refresh tokens are never returned.
- **Transactions:** exact `deltaMinor` strings with currency and source references.
  Historical sources use different minor-unit scales, so this view deliberately
  does not convert or sum them into a balance.
- **Audit:** read-only history of dashboard decisions, including administrator,
  target, timestamp, and note. Earlier actions are not retroactively reconstructed.
- **Announcements:** preview and publish a message to all users' existing
  Notifications feed. This does not send email or SMS.

All `/api/admin/*` operations require administrator access. List endpoints accept
`page` (default 1), `pageSize` (default 25, maximum 100), and `q`.
Deposits/withdrawals also accept `status` and `userId`; transactions accept `userId`.
Mutations:

```text
POST /api/admin/deposits/:id/review       { "note": "..." }
POST /api/admin/deposits/:id/verify       { "note": "...", "txHash": "..." }
POST /api/admin/withdrawals/:id/approve   { "note": "..." }
POST /api/admin/withdrawals/:id/reject    { "reason": "..." }
POST /api/admin/announcements             { "title": "...", "message": "..." }
```

Notes/reasons must contain 3-2000 characters. Approval now requires a note;
rejection retains the existing `reason` field. Do not blindly retry mutations
after a lost response: refresh records and check audit history first.

**Rollout:** back up the database, apply
`20261021120000_admin_operations` with `prisma migrate deploy`, generate the client,
then deploy the API before the frontend. The migration only adds `AdminAuditLog`;
it does not promote users or change balances. The earlier `add_user_role` migration
must already be present or be applied first. No production deployment is performed
by local builds/tests.

**Rollback:** roll back the frontend/API first and retain `AdminAuditLog` to
preserve financial decision history. If the table must be removed, export it
before dropping it and reconcile Prisma migration history as a separate planned
database operation. Dropping the table loses its audit history.

**Regression tests:** use an isolated, migrated PostgreSQL database named
`admin_operations_test` on localhost, never the live database:

```bash
export TEST_DATABASE_URL="postgresql://USER:PASSWORD@localhost:PORT/admin_operations_test"
DATABASE_URL="$TEST_DATABASE_URL" pnpm --filter @repo/db exec prisma migrate deploy
pnpm --filter @repo/api run test:admin
pnpm --filter ./apps/frontend exec tsc --noEmit
pnpm --filter ./apps/frontend run build
```

The API tests exercise real HTTP authorization, pagination, reservation checks,
concurrent decisions, exactly-once refunds/credits, transaction rollback on audit
failure, chain-verification rejection cases, and announcement delivery.

## Legacy BTCPay setup

A small crypto deposit platform:
- API (NestJS) creates BTCPay invoices, receives webhooks, and updates a ledger.
- Web (Express + static HTML) triggers deposits.
- PostgreSQL via Prisma ORM.
- BTCPay Server (testnet by default).

Services in docker-compose:
- db (Postgres 16)
- redis (optional; currently unused by the code)
- api (NestJS, port 3001)
- web (Express static site, port 3000)
- btcpay (BTCPay Server, port 49392, testnet)

## Prerequisites
- Node.js 20+
- pnpm 9+ (Corepack works: `corepack enable`)
- Docker + Docker Compose (for DB/BTCPay or full stack)

## Environment variables
Copy `.env.example` to `.env` and fill these:
- DATABASE_URL=postgresql://postgres:postgres@db:5432/cryptoplatform (works inside Docker; for local-only replace host with localhost)
- API_PORT=3001
- BTCPAY_HOST=http://btcpay:49392 (inside Docker) or http://localhost:49392 (from your host)
- BTCPAY_API_KEY=your_btcpay_api_key
- BTCPAY_STORE_ID=your_store_id
- BTCPAY_WEBHOOK_SECRET=shared_secret_used_in_btcpay_webhook
- NEXT_PUBLIC_API_URL=http://localhost:3001

## Option A: Full Docker (all services)
This builds and runs db, redis, api, web, and btcpay.

Note: `apps/web` needs a Dockerfile to build with Compose. If full build fails, use Option B below, or add a simple Node Dockerfile in `apps/web/`.

```bash
cp .env.example .env
docker compose up --build
```

Open:
- Web: http://localhost:3000
- API: http://localhost:3001

## Option B: Dev hybrid (recommended for development)
Run database and BTCPay in Docker; run API and Web with pnpm locally (fast reload). Redis is not required in dev.

1) Start infra (db + btcpay only):
```bash
docker compose up -d db btcpay
```

2) Install deps:
```bash
corepack enable
pnpm install
```

3) Run Prisma migrations and generate client (schema lives in `packages/db/prisma/schema.prisma`):
```bash
pnpm --filter @repo/db exec prisma migrate dev --name init
pnpm --filter @repo/db exec prisma generate
```

4) Start API and Web locally:
```bash
pnpm --filter @repo/api start      # API on :3001 (ts-node-dev)
pnpm --filter @repo/web start      # Web on :3000
```

Open:
- Web: http://localhost:3000
- API: http://localhost:3001

## Data flow
1. Web requests a new deposit.
2. API creates a BTCPay invoice and stores a pending deposit.
3. User pays invoice; BTCPay posts a webhook to the API.
4. API verifies webhook and updates the ledger/deposit status.

## Where to change things
- `apps/api/src/modules/deposits/deposits.controller.ts`: deposit endpoints
- `apps/api/src/modules/btcpay/btcpay.service.ts`: invoice creation/verification
- `apps/api/src/modules/webhooks/webhooks.controller.ts`: webhook intake
- `apps/api/src/modules/ledger/ledger.service.ts`: ledger logic
- `packages/db/prisma/schema.prisma`: database models

## Troubleshooting
- Webhook not updating deposits: check `BTCPAY_WEBHOOK_SECRET` and that BTCPay can reach the API container (ports/hostnames).
- Invoice creation fails: verify `BTCPAY_HOST`, `BTCPAY_API_KEY`, and `BTCPAY_STORE_ID`.
- Prisma errors: ensure DB is running and re-run migrate/generate from `@repo/db`.
- Full Compose build fails on Web: add a Dockerfile to `apps/web` or use Option B.

## Backups & persistence (Postgres / BTCPay)

This project uses Docker Compose and named volumes for Postgres and BTCPay data. To avoid losing store/accounts and invoices, do not remove volumes with `docker compose down -v` unless you want to wipe data.

Scripts are provided in `scripts/`:

- `scripts/backup_db.sh` — create a SQL dump of the Postgres database (created in `./backups`).
- `scripts/restore_db.sh` — restore a SQL dump into the DB.
- `scripts/backup_volume.sh backup [archive.tar.gz]` — backup the `btcpay_data` named volume to an archive in `./backups`.
- `scripts/backup_volume.sh restore [archive.tar.gz]` — restore archive into `btcpay_data` named volume.

Example:

```bash
# create DB SQL backup
./scripts/backup_db.sh

# backup BTCPay named volume
./scripts/backup_volume.sh backup
```

If you are migrating from an anonymous volume, inspect the container mounts with `docker inspect <container>` and use `docker run --rm -v OLD_VOL:/from -v NEW_VOL:/to alpine sh -c "cd /from && cp -a . /to"` to copy data into a named volume.
