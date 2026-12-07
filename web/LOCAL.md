# Local development

PostgreSQL 16 is one cluster, started from the PoC data directory. Starting it does not drop databases. `kumari` is this app. `kumari_test` is the only database the test reset is allowed to wipe. `kumari_poc` stays available for the disposable PoC.

## Start PostgreSQL

```bash
PG=/usr/lib/postgresql/16/bin
BASE=/opt/projects/kumari_fish/poc
"$PG/pg_ctl" -D "$BASE/.pgdata" -l "$BASE/.pg.log" \
  -o "-p 5433 -k $BASE/.pgsock -c listen_addresses= -c shared_buffers=16MB" start
"$PG/pg_isready" -h "$BASE/.pgsock" -p 5433
```

Create the application databases once. Skip this when they already exist.

```bash
"$PG/createdb" -h "$BASE/.pgsock" -p 5433 -U poc kumari
"$PG/createdb" -h "$BASE/.pgsock" -p 5433 -U poc kumari_test
```

## App

Use Node.js 24.23.0 or another version that satisfies `^22.23.5 || ^24.22.3 || >=26.13.1`.

```bash
cd web
cp .env.example .env
# Point DATABASE_URL at kumari and DATABASE_URL_TEST at kumari_test.
# Set PAYLOAD_SECRET locally. Do not commit .env.
npm install
npm run migrate:app
npm run payload migrate
npm run typecheck
npm test
npm run build
npm run dev
```

`npm test` reads `DATABASE_URL`. Point it at `kumari_test` before the test run. The reset guard refuses `kumari` and `kumari_poc`.

```bash
DATABASE_URL='postgresql://poc@/kumari_test?host=/opt/projects/kumari_fish/poc/.pgsock&port=5433' npm test
```

Tax figures in tests and the sample catalogue are fixtures. They are not a CA-approved billing method. The COD confirmation window is 3 hours and is capped by the slot cutoff. The order link lasts 30 days while the order is open and 7 days after delivery. Those are development examples stored in `settings`. How a customer recovers an expired link is still an open owner decision.

Online payments are off by default. Automated payment tests use a fake signed webhook. PoC check 5, a real Razorpay test-mode order, stays blocked until test credentials exist.

`POST /api/orders/transitions` requires a signed-in Payload user whose role is `owner` or `staff`. The audit actor is that user's email. There is no Docker Compose database. The Compose file only points back here so it does not start MongoDB.

## Not in this milestone

Storefront screens, Tamil wording review, desktop Tamil cart and checkout, admin drafts, and the interaction checks in `design/README.md` are not signed off and are not built here. Hosting is not chosen.
