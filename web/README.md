# AE Finance — Web

Financial management application for engineering offices, built with React, Vite and Supabase.

## Features

- Office sign-in and engineer PIN verification
- Client accounts, deposits, expenses and supervision fees
- Treasury, project progress and monthly office reports
- PDF and Excel exports
- Read-only client portal
- Installable PWA with IndexedDB storage and offline synchronization
- Office branding and account administration

## Development

From the repository root:

```bash
cd web
npm install
cp .env.example .env
npm run dev
```

Set the following values in `.env` using your own Supabase project:

```dotenv
VITE_SUPABASE_URL=https://YOUR_PROJECT_REF.supabase.co
VITE_SUPABASE_PUBLISHABLE_KEY=YOUR_PUBLISHABLE_KEY
VITE_OFFICE_USERNAME=YOUR_OFFICE_USERNAME
VITE_OFFICE_EMAIL=office@example.com
```

Only public client configuration belongs in Vite environment variables. Service-role keys and other secrets must remain server-side.

## Database and authentication

The application requires the AE Finance database schema, office membership and account tables, engineer PIN functions, storage policies and client portal functions. SQL files are maintained in `../supabase/` and `supabase/`.

For a new installation, provision the base schema and office membership policies before applying the web migrations. Review migration dependencies and row-level security policies; the legacy Flutter SQL alone is not a complete web database setup.

Create the initial office administrator in Supabase Auth and register the corresponding user in `office_members` and `office_accounts` with an active membership and the administrator role. Disable public registration. Deploy the Edge Functions in `supabase/functions/` and configure their allowed origins for the deployment.

## Build and deployment

```bash
npm run build
npm run preview
```

Vercel configuration:

| Setting | Value |
| --- | --- |
| Framework | Vite |
| Root directory | `web` |
| Build command | `npm run build` |
| Output directory | `dist` |

Configure the environment variables in the Vercel project settings. The build also generates the PWA assets.

## Tests

```bash
npm run test:progress
npm run test:portal
npm run test:office-reports
npm run test:pwa
npm run test:sync
npm run test:navigation
```

## Offline storage

Local data is stored in IndexedDB under the authenticated user ID. Initial sign-in requires an internet connection. Pending changes are synchronized when connectivity is restored; review sync conflicts before replacing server records.

## Project layout

- `src/` — React screens, UI components, reporting and synchronization.
- `public/` — static assets and PWA manifest.
- `scripts/` — PWA build scripts.
- `supabase/` — database updates and Edge Functions.
