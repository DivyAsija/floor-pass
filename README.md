# Floor Pass · Indore

This is the complete Next.js project. It includes the guest website, organizer dashboard, FP logo, local photos and fonts, server routes, PostgreSQL setup and tests. It runs independently on your Vercel account.

## Deploy with GitHub and Vercel

1. Extract the ZIP. Open a terminal in the folder containing `package.json`. Install [Node.js 24](https://nodejs.org/en/download) if needed.
2. Choose your organizer username and a strong password (at least 8 characters). Optionally generate an extra session secret with `npm run admin-key` for `FLOORPASS_SESSION_SECRET`.

3. Create a private GitHub repository. Push the extracted files with `package.json`, `package-lock.json`, `app/` and `public/` at the repository root. Include the other source folders and config files as well. Keep the key and any local environment file out of Git.
4. Open [Vercel New Project](https://vercel.com/new), import the repository and leave the Next.js defaults in place. Add `FLOORPASS_ADMIN_USER` and `FLOORPASS_ADMIN_PASSWORD` (and optionally `FLOORPASS_SESSION_SECRET`) under **Environment Variables** for Production. Deploy. At this point you can already browse the sample site.
5. In your project's **Storage** tab, connect a [Neon Postgres database](https://neon.com/docs/guides/vercel-managed-integration) to Production. Use the password-based connection option and default variable names. Check **Settings → Environment Variables** for `DATABASE_URL`. If needed, set it to the pooled connection string from Neon with its TLS options intact. You can also use another PostgreSQL provider.
6. In **Deployments**, open the latest production deployment's menu and select **Redeploy**. Visit the home page and then open `/admin` on the same domain. Sign in with the username and password from step 2.

When the database is connected, the app creates its four `fp_` tables on first use. The database user needs permission to create tables and indexes. The same database stores event details, registrations, consent and uploaded artwork. No separate file storage, manual SQL import or social login is required.

## Check the setup

- **Home page** — Four clearly marked sample parties appear until you save your first party. Sample dates roll forward when their guest lists close. Without a database the preview is read-only.
- **Test registration** — With a database connected, join a sample party with fictional details. Test registrations are stored and marked as samples. Check **My passes** in the same browser, then check **Guest lists** in the organizer dashboard.
- **Publish your lineup** — In `/admin`, choose **New party**, enter the venue, date, age rule, start and closing times and at least one artist, then choose **Save party**. Saving the first event replaces the sample listings. Update or hide a party in the dashboard. Existing passes retain the details displayed at registration.
- **Manage entry** — Filter by party, download CSV files or cancel a pass. A cancellation releases those mobile numbers for a new booking. Keep exports private.

## Registration rules

- Each guest provides a name, mobile, age and gender. Each phone can hold one active spot per party. Indian mobile numbers are normalized with +91. International numbers need a country code.
- Solo registration is allowed. For two guests, Guest 2 must be female. Groups of three or more can include multiple men if at least one guest is female, in any position. The website and server both check these rules.
- Times use Indore local time (IST). A closing time earlier than the start time is treated as the following day. The sample minimum age is 21. Set the correct age for each event.
- The entry confirmation is required. SMS or WhatsApp promotional consent is optional at registration and applies only to the lead guest's number. End users cannot stop or change promotional consent from a pass. Self-cancellation is only allowed when enabled for that event in `/admin` and before its configured cancellation cutoff (IST). The app records consent and does not send messages. Sample opt-ins are labelled as test data.
- A private cookie links passes to the registering browser. Guests should save their pass code. Clearing cookies loses browser access. There is no phone verification or recovery by phone.

## Configuration

| Server-only variable | Value |
| --- | --- |
| `DATABASE_URL` | Pooled PostgreSQL connection string. `POSTGRES_URL` is also accepted. |
| `FLOORPASS_ADMIN_USER` | Organizer username for `/admin`. |
| `FLOORPASS_ADMIN_PASSWORD` | Organizer password for `/admin`, at least 8 characters. |
| `FLOORPASS_SESSION_SECRET` | Optional random secret for signing admin session cookies (`npm run admin-key`). |

Use different credentials and a separate test database for preview deployments, or leave previews in read-only mode. Keep these variables server-side. The organizer session lasts eight hours. Changing the username, password, or session secret invalidates existing sessions. See [Vercel environment variables](https://vercel.com/docs/environment-variables/managing-environment-variables).

A read-only banner means the database URL is missing. If the home page says **Back shortly**, check database access, the connection string and schema permissions. If the organizer page says **Setup is incomplete**, check both variables and redeploy.

## Run locally

From the extracted folder, run these commands with Node.js 24.

```sh
npm ci
cp .env.example .env.local
```

For full functionality, enter a development database URL plus your organizer username and password in `.env.local` (or `.env`). Leave them blank to browse just the samples. Start the development server.

```sh
npm run dev
```

Open [the public site](http://localhost:3000) or [the organizer dashboard](http://localhost:3000/admin).

## Verify changes

```sh
npm test
npm run build
npm run typecheck
```

For the optional database integration test, set `TEST_DATABASE_URL` in your shell to a disposable local PostgreSQL database and run `npm run test:integration` after the build. The test creates a random schema on a loopback host, starts a local production server, runs registration and organizer checks, then removes the test schema.

The public pages and organizer UI live in `app/`, route handlers in `app/api/`, event samples and booking rules in `lib/lineup.ts`, and database setup in `db/`. Font licenses are in `public/fonts/`.

