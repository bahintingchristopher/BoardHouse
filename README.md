# StayLedger

A single-admin dashboard for boarding houses and small rental properties. It
tracks room availability, tenants, rent charges, utility meter readings,
payments, and outstanding balances.

The initial release is scoped to one property per admin account.

## Stack

- Next.js App Router, TypeScript, and Tailwind CSS
- Better Auth for email/password admin authentication
- Neon Postgres with Drizzle ORM
- Vercel for deployment

## Local setup

1. Create a Neon project and copy its connection string.
2. Copy `.env.example` to `.env.local` and fill in:
   - `DATABASE_URL`
   - `BETTER_AUTH_SECRET` with a random secret (generate one with
     `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`)
   - `BETTER_AUTH_URL` (use `http://localhost:3000` locally)
   - `ADMIN_EMAIL` with the email address that will own this property
   - `ADMIN_SETUP_TOKEN` with a separate random one-time secret. Generate both
     secrets by running the random-secret command above twice.
   - `NEXT_PUBLIC_CURRENCY_CODE` if the default `PHP` currency is not right
3. Install dependencies and create the database tables:

   ```bash
   npm install
   npm run db:push
   ```

4. Start the app:

   ```bash
   npm run dev
   ```

5. Open `/setup-account` to create the admin account. Enter the configured
   admin email and one-time setup token. The app blocks public sign-up and
   accepts only this first admin account.
6. After account creation, remove `ADMIN_SETUP_TOKEN` from `.env.local` and
   Vercel. Sign in at `/sign-in`.

The app shows a setup checklist until the required environment variables are
present. Keep `BETTER_AUTH_SECRET` and `ADMIN_EMAIL` configured after setup.
Never commit `.env.local` or copy production secrets into source control.

## Included MVP flows

- Workspace areas have separate routes: `/` (Overview), `/rooms`, `/tenants`,
  `/utilities`, and `/ledger`.
- Add rooms with monthly rent and see whether each is occupied or available.
- Edit room names and monthly rent without changing existing rent charges.
- Add and edit tenant details, assign or change rooms, and mark tenants moved
  out. Archiving a tenant releases their room while preserving billing history;
  archived tenants can be restored.
- Edit rent charges, utility readings, and recorded payments. Charge edits
  recalculate meter charges and cannot reduce a charge below payments already
  recorded against it.
- Search tenants, rooms, charges, and payments from the workspace header.
  Results appear while typing, and matching rows are filtered on the current
  section.
- Dashboard forms show pending, success, and validation or save-error feedback.
- Enter per-room water readings in m³ and electricity readings in kWh. The
  app calculates usage from the previous reading and applies the entered rate.
- Review monthly water and electricity transactions, edit utility charges, and
  print an individual tenant bill with its meter readings and prior unpaid
  utility balance.
- A reading below the previous value is saved for admin review and is not billed
  until the readings are corrected and confirmed.
- Review due, overdue, paid, and partially paid ledger entries.

Meter readings and rates are stored with their resulting charge so later rate
changes do not alter historical bills. A tenant can have one charge per utility
per month. The app does not yet send email or SMS reminders.

## Deployment

Deploy the project to Vercel and add `DATABASE_URL`, `BETTER_AUTH_SECRET`,
`BETTER_AUTH_URL`, and `ADMIN_EMAIL` in the project settings. Set
`BETTER_AUTH_URL` to the deployed URL. For first-time account creation, also
set `ADMIN_SETUP_TOKEN`, create the account at `/setup-account`, then remove
that token from Vercel. Connect the production Neon database, then run
`npm run db:push` against that database after schema changes and before opening
the app.
