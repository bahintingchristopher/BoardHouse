# StayLedger

A single-admin dashboard for boarding houses and small rental properties. It
tracks room availability, tenants, rent charges, utility meter readings,
payments, and outstanding balances.

## Stack

- Next.js App Router, TypeScript, and Tailwind CSS
- Clerk for admin authentication
- Neon Postgres with Drizzle ORM
- Vercel for deployment

## Local setup

1. Create a Neon project and copy its connection string.
2. Create a Clerk application. Use its publishable key and secret key. Keep
   sign-up restricted to the property admin.
3. Copy `.env.example` to `.env.local` and fill in:
   - `DATABASE_URL`
   - `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY`
   - `CLERK_SECRET_KEY`
   - `ADMIN_USER_ID` with the Clerk user ID of the admin
   - `NEXT_PUBLIC_CURRENCY_CODE` if the default `PHP` currency is not right
4. Install dependencies and create the database tables:

   ```bash
   npm install
   npm run db:push
   ```

5. Start the app:

   ```bash
   npm run dev
   ```

The app shows a setup checklist until the required environment variables are
present. Never commit `.env.local` or copy production secrets into source
control.

## Included MVP flows

- Add rooms with monthly rent and see whether each is occupied or available.
- Add tenants, assign a room, or mark a tenant as moved out.
- Create monthly rent charges and record partial or full payments.
- Enter per-room water readings in m³ and electricity readings in kWh. The
  app calculates usage from the previous reading and applies the entered rate.
- A reading below the previous value is saved for admin review and is not billed
  until the readings are corrected and confirmed.
- Review due, overdue, paid, and partially paid ledger entries.

Meter readings and rates are stored with their resulting charge so later rate
changes do not alter historical bills. A room can have one charge per utility
per month. The app does not yet send email or SMS reminders.

## Deployment

Deploy the project to Vercel and add the same environment variables in the
project settings. Connect the production Neon database, then run `npm run
db:push` against that database before opening the app.
