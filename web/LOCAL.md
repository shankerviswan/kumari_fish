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

Tax figures in tests and the sample catalogue are fixtures. They are not a CA-approved billing method. The order link lasts 30 days while the order is open and 7 days after delivery. Those are development examples stored in `settings`. COD orders wait without expiry until staff confirm or cancel them; the `cod_hold_minutes` column is unused. How a customer recovers an expired link is still an open owner decision.

Online payments are off by default. Automated payment tests use a fake signed webhook. PoC check 5, a real Razorpay test-mode order, stays blocked until test credentials exist.

`POST /api/orders/transitions` requires a signed-in Payload user whose role is `owner` or `staff`. The audit actor is that user's email. There is no Docker Compose database. The Compose file only points back here so it does not start MongoDB.

## Railway

The app deploys from the `web/` directory. These settings live on the Railway service, not in a config file: root directory `web`, builder Railpack, build `npm run build`, pre-deploy `npm run migrate:release`, start `npm start`, health check `/en`. Do not add a `Dockerfile` in `web/`; Railway would build with it instead of Railpack. Keep `pnpm` out of `package.json` so Railpack installs from `package-lock.json`.

Required variables: `DATABASE_URL` (the Postgres plugin private URL), `PAYLOAD_SECRET`, and `CRON_SECRET`. Prepaid checkout also needs `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, and `RAZORPAY_WEBHOOK_SECRET`, plus a Razorpay webhook to `/api/webhooks/razorpay` for `payment.captured` and `payment.failed`. Attach a volume at `/app/media` so Payload uploads survive redeploys.

Create the first owner at `/admin`, then sign in at `/ops/login`. The catalogue is empty until products are added in `/ops/products`. Do not run `seed:catalogue` against a Railway database; that script only accepts `kumari` and `kumari_test`.

Schedule a second Railway service, or an external cron, to `POST /api/cron/release-holds` with `Authorization: Bearer $CRON_SECRET` every 5–10 minutes to release expired online holds. The `/ops/orders` button releases them by hand. Production runs the Railway function `release-holds` every 10 minutes with `CRON_SECRET=${{web.CRON_SECRET}}` and `RELEASE_HOLDS_URL` set to the full endpoint URL. Keep that Railway domain, or update the variable, when a custom domain is added.
