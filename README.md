# AutoNation Rwanda — Phase 1

A mobile-first automotive company website with **separate Next.js frontend and backend applications**, PostgreSQL, and Docker Compose.

> The featured vehicles and their specifications are illustrative demo records. Replace them with AutoNation Rwanda's verified inventory before publishing. The company address, phone number, email address, social links, and legal details are intentionally not invented.

## Architecture

| App | Technology | Local address | Responsibility |
|---|---|---|---|
| Frontend | Next.js 16.5.3, React, TypeScript | http://localhost:3001 | Responsive public homepage and enquiry form |
| Backend | Next.js 16.5.3, React, TypeScript | http://localhost:3002 | REST API for health, featured vehicles, and enquiries |
| Database | PostgreSQL 18 | localhost:5432 | Vehicle records and customer enquiries |

The frontend fetches inventory from the backend during server rendering. The enquiry form sends requests to the backend API. The backend validates inputs and stores enquiries in PostgreSQL.

## Requirements

- Docker Desktop with Docker Compose (recommended), or Node.js 22+
- For local development without Docker: PostgreSQL 18

Next.js 16 requires Node.js 20.9 or newer. This project uses Node 22 in Docker.

## Start the complete project with Docker

1. Open PowerShell in the project root (`autonation-rwanda`).
2. Copy the environment template:

   ```powershell
   Copy-Item .env.example .env
   ```

3. Change `POSTGRES_PASSWORD` in `.env` to a strong private password. Use URL-safe letters and numbers unless you URL-encode reserved characters in the database connection string.
4. Start the applications:

   ```powershell
   docker compose up --build -d
   ```

5. Open:
   - Website: http://localhost:3001
   - Backend health: http://localhost:3002/api/health
   - Vehicle API: http://localhost:3002/api/vehicles?featured=true

View logs:

```powershell
docker compose logs -f frontend backend db
```

Stop the project:

```powershell
docker compose down
```

Stop and delete the local database volume (destructive — removes local data):

```powershell
docker compose down -v
```

## Run frontend and backend separately (without Docker for the apps)

Start PostgreSQL 18 first, then create `backend/.env.local`:

```env
DATABASE_URL=postgresql://autonation_app:CHANGE_ME@localhost:5432/autonation
APP_ORIGINS=http://localhost:3001
```

Create `frontend/.env.local`:

```env
INTERNAL_API_URL=http://localhost:3002
NEXT_PUBLIC_API_BASE_URL=http://localhost:3002
```

Initialize the database by executing `database/init/001_schema.sql` against the `autonation` database. Then, in two terminals:

```powershell
cd backend
npm install
npm run dev
```

```powershell
cd frontend
npm install
npm run dev
```

The backend dev server listens on port 3002 and the frontend on port 3001.

## API endpoints

### `GET /api/health`

Returns application and database health. The database status is checked with a lightweight query.

### `GET /api/vehicles?featured=true`

Returns available featured vehicles. The homepage labels seeded demo records as illustrative listings.

### `GET /api/vehicles/:slug`

Returns one available vehicle by its URL slug. Unknown, invalid, sold, hidden, or otherwise unavailable slugs return an appropriate 400 or 404 response.

### `POST /api/inquiries`

Stores a customer enquiry. Example JSON:

```json
{
  "fullName": "Example Customer",
  "email": "customer@example.com",
  "phone": "+250700000000",
  "interest": "Vehicle purchase",
  "message": "I would like to arrange a test drive.",
  "consent": true
}
```

The API validates required fields and limits input lengths before inserting into PostgreSQL. It does not send email yet; email notifications can be added after the company confirms its email provider and recipient addresses.

## Important before production

- Replace the illustrative vehicle seed data with real, approved inventory and prices.
- Add the company's verified phone number, email, street address, registration details, and social media links.
- Set production `DATABASE_URL`, `APP_ORIGINS`, and `NEXT_PUBLIC_API_BASE_URL` securely. For a same-origin deployment, set `NEXT_PUBLIC_API_BASE_URL` to the public website origin (for example `https://autonation.rw`) and configure Nginx to proxy `/api/` to the backend container. Alternatively, use a dedicated API origin with HTTPS and a matching CORS allowlist.
- Use a managed/off-site backup target; Docker volume data alone is not a backup.
- Add rate limiting, spam protection, email notifications, privacy policy, terms, and production monitoring before launch.
- Do not expose PostgreSQL port 5432 publicly. The Compose file binds it to localhost for local development only.

## Project structure

```text
autonation-rwanda/
├── backend/                 # Separate Next.js REST API
│   ├── app/api/health/
│   ├── app/api/inquiries/
│   ├── app/api/vehicles/
│   └── app/lib/db.ts
├── frontend/                # Separate Next.js public website
│   └── app/
│       ├── components/
│       ├── lib/
│       ├── vehicles/
│       │   └── [slug]/           # Individual vehicle detail pages
│       ├── globals.css
│       └── page.tsx
├── database/init/            # PostgreSQL schema and demo seed data
├── docker-compose.yml
└── .env.example
```
