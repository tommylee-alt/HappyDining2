# Happy Dining

Restaurant website, reservation & online ordering platform, and role-protected Staff & Owner Administration Console for **Happy Dining** (`123 Moi Avenue, Nairobi · EAT`).

## Stack

- **Frontend**: React 19, Vite, Tailwind CSS v4, TypeScript
- **Backend**: Express (`server.ts`, run via `tsx`), Drizzle ORM, PostgreSQL (`pg`)
- **Authentication**: Firebase Authentication (Google Sign-In + Email/Password) verified server-side with `firebase-admin`

## Local Development

1. Requires **Node.js >= 20**.
2. Install dependencies:
   ```bash
   npm install
   ```
3. Copy `.env.example` to `.env` and fill in your PostgreSQL connection (`DATABASE_URL` or `SQL_HOST`/`SQL_DB_NAME`/`SQL_USER`/`SQL_PASSWORD`).
4. Start the full-stack dev server (port `3000`):
   ```bash
   npm run dev
   ```
5. Type-check and build for production:
   ```bash
   npm run lint
   npm run build
   ```

## Deploying to GitHub Pages (Frontend)

The included workflow (`.github/workflows/deploy.yml`) automatically type-checks, builds (`./dist` with relative `base: './'` and `404.html` SPA fallback), and publishes to GitHub Pages on pushes to `main` or `master`.

Because GitHub Pages serves static files only, connect a hosted backend for live database, reservations, ordering, and the Staff Console:

1. Deploy this repository as a Node.js web service (`npm run build` / `NODE_ENV=production npm start`) on your preferred host (Cloud Run, Render, Railway, etc.).
2. On the backend host, set:
   - `DATABASE_URL` (with `PGSSLMODE=require` if required by your database) **or** `SQL_HOST` / `SQL_DB_NAME` / `SQL_USER` / `SQL_PASSWORD`
   - `ALLOWED_ORIGINS` — comma-separated list including your GitHub Pages origin (e.g. `https://<username>.github.io`)
   - `OWNER_SETUP_TOKEN` — secret string (12+ chars) for one-time primary owner lock
   - Optional SMS/WhatsApp/Email delivery credentials (`RESEND_API_KEY`, `NOTIFY_FROM_EMAIL`, `TWILIO_*`)
3. In GitHub **Settings → Secrets and variables → Actions → Variables**, add:
   - `VITE_API_BASE_URL` = your hosted backend URL (e.g. `https://your-backend.example.com`)
4. In Firebase Console (**Authentication**):
   - Enable **Google** and **Email/Password** under **Sign-in method**.
   - Add your GitHub Pages domain (`<username>.github.io`) and any custom domain under **Settings → Authorized domains**.

## Key Scripts

| Command | Description |
| --- | --- |
| `npm run dev` | Start Express + Vite dev server on port 3000 |
| `npm run lint` | Run TypeScript type checking (`tsc --noEmit`) |
| `npm run build` | Build production frontend into `dist/` |
| `npm start` | Run Express server (`tsx server.ts`) serving API + built `dist/` |
