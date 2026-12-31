# AutoNation Rwanda — Web Platform

A mobile-first automotive company website with **separate Next.js frontend and backend applications**, PostgreSQL, and Docker Compose.

> The featured vehicles and their specifications are illustrative demo records. Replace them with AutoNation Rwanda's verified inventory before publishing. The company address, phone number, email address, social links, and legal details are intentionally not invented.

## Architecture

| App | Technology | Local address | Responsibility |
|---|---|---|---|
| Frontend | Next.js 16.5.3, React, TypeScript | http://localhost:3001 | Responsive public homepage and enquiry form |
| Backend | Next.js 16.5.3, React, TypeScript | http://localhost:3002 | Public API, protected admin API, and vehicle photo delivery |
| Database | PostgreSQL 18 | localhost:5433 (host) | Vehicle records, photo gallery metadata, and customer enquiries |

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
4. Configure `ADMIN_EMAIL`, `ADMIN_PASSWORD`, and `ADMIN_SESSION_SECRET` in `.env`. The session secret must contain at least 32 random characters. Generate one in PowerShell:

   ```powershell
   $bytes = New-Object byte[] 48
   $rng = [System.Security.Cryptography.RandomNumberGenerator]::Create()
   $rng.GetBytes($bytes)
   [Convert]::ToBase64String($bytes)
   $rng.Dispose()
   ```

   Copy the generated value into `ADMIN_SESSION_SECRET`. Never commit the real `.env` file.
5. Start the applications:

   ```powershell
   docker compose up --build -d
   ```

6. Open:
   - Website: http://localhost:3001
   - Vehicle administration: http://localhost:3001/admin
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

## Existing database migration

For an existing database created before vehicle administration was added, apply the migration once. Do not delete the PostgreSQL volume.

```powershell
Get-Content .\database\init\002_vehicle_admin_gallery.sql -Raw | docker compose exec -T db sh -c 'psql -v ON_ERROR_STOP=1 -U "$POSTGRES_USER" -d "$POSTGRES_DB"'
```

This adds the vehicle gallery table and richer specifications, then registers each existing cover photo as its first gallery image. Fresh databases run the migration automatically during initial setup.

After applying it, rebuild the applications:

```powershell
docker compose up --build -d
```

### Add the admin-only IT number / number plate field

The vehicle editor supports an optional **IT # / Number Plate** identifier. On an existing database, apply the new migration once from the project root:

```powershell
Get-Content .\database\init\004_vehicle_identifier.sql -Raw | docker compose exec -T db sh -c 'psql -v ON_ERROR_STOP=1 -U "$POSTGRES_USER" -d "$POSTGRES_DB"'
```

This adds one nullable field and preserves all existing vehicle data. The identifier is searchable and visible in the private admin workspace only; it is not returned by public vehicle APIs or shown in public website search.
### Record completed vehicle sales

When a vehicle status is changed to **Sold**, the admin editor reveals required fields for the buyer name, buyer contact number, actual sale price and currency, and sale date. Buyer email is optional. A professional sale-agreement PDF is generated automatically from the saved sale and vehicle details; no agreement image or PDF upload is required. The PDF includes the parties, vehicle identification, sale price in words, payment terms, signature fields and, for financed sales, the complete scheduled repayment plan. Generated agreements are available only through an authenticated admin endpoint.

For a database that already exists, apply migration 005 once from the project root:

```powershell
Get-Content .\database\init\005_vehicle_sales.sql -Raw | docker compose exec -T db sh -c 'psql -v ON_ERROR_STOP=1 -U "$POSTGRES_USER" -d "$POSTGRES_DB"'
```

Fresh databases apply this migration automatically during initial setup. No existing vehicle records are deleted. Changing a vehicle away from **Sold** hides the sale fields from the editor but safely retains the buyer and transaction record and generated agreement reference. Select **Sold** again to review or update those details. Deleting the vehicle removes its sale record. Historic uploaded agreement images are not deleted by the PDF generation change.

### Sell a vehicle on installments and track payments

The **Sold** workflow supports either **Paid in full** or **Pay by installments**. For an installment sale, enter the agreed total contract price, the down payment received, its payment method and optional transaction reference, the repayment frequency (weekly, every two weeks or monthly), the number of installments (1–120), and the first due date. The system creates a dated schedule for the remaining balance and records a non-zero down payment in the payment ledger.

Open **Admin → Installment tracking** (`/admin/installments`) to monitor overdue, due-today, upcoming and paid installments. Each financed sale has a complete schedule, amount received, remaining balance, overdue balance, and payment history. Administrators can record full or partial payments using cash, Mobile Money, bank transfer, card, cheque or another method, with an optional transaction reference and internal note. Payments are allocated automatically against the oldest outstanding installments first. The dashboard calculates due and overdue states using the `Africa/Kigali` calendar date.

Once any payment has been recorded, the agreed price, down payment and repayment terms are locked in the vehicle editor to protect the ledger history. Subsequent collections are recorded in Installment tracking; payment entries are append-only. Each recorded down payment and installment collection has a downloadable PDF receipt in the payment history. Receipts include the receipt reference, customer and vehicle, payment method and reference, amount in words, allocation against due instalments, previous collections, total collected and remaining balance. Existing sales from before this feature are kept as **Paid in full** and are not given invented payment or installment history.

The agreed sale price is the total contract amount to be collected. The schedule divides the balance after the down payment into equal installments, distributing any one-cent rounding remainder across the earliest installments. The system does not calculate interest automatically; enter the full agreed contract amount when recording the sale.

For an existing database, apply migration 006 once from the project root in PowerShell:

```powershell
Get-Content .\database\init\006_vehicle_installment_payments.sql -Raw | docker compose exec -T db sh -c 'psql -v ON_ERROR_STOP=1 -U "$POSTGRES_USER" -d "$POSTGRES_DB"'
```

Fresh databases apply migration 006 automatically during initial setup. Do not delete the PostgreSQL volume.

### Add company management and branded sale documents

The Companies workspace lets administrators manage seller/company profiles and select the issuing company when recording a vehicle sale. The selected company's name, address, contact details and logo are snapshotted on the sale so later profile edits do not change previously issued sale documents.

For an existing database, apply migration 009 once from the project root in PowerShell:

```powershell
Get-Content .\database\init\009_companies_and_sale_issuers.sql -Raw | docker compose exec -T db sh -c 'psql -v ON_ERROR_STOP=1 -U "$POSTGRES_USER" -d "$POSTGRES_DB"'
```

This creates the `companies` table and adds the company reference and seller identity snapshot fields to `vehicle_sales`. Existing sales are preserved; sales without a company snapshot remain readable using the existing AutoNation fallback. Fresh databases apply migration 009 automatically during initial setup because Docker processes the numbered files in `database/init` in filename order. Do not delete the PostgreSQL volume.

### Generated agreements and payment receipts

Sale agreements and instalment receipts are generated on demand as PDF documents by the backend. They are rendered from protected sale/payment records in PostgreSQL rather than saved as static files.

- Sale agreement: `GET /api/admin/vehicles/:id/sale-agreement`
- Payment receipt: `GET /api/admin/payments/:paymentId/receipt`

The installment payment history provides a **Download payment receipt PDF** link for each down payment and recorded instalment. The sale agreement can be downloaded from the vehicle editor or private sales record. For financed sales, the PDF contains every saved due date and scheduled amount; agreement generation is blocked if the persisted plan count or total does not reconcile with the contract balance.

Set optional `DEALER_LEGAL_NAME`, `DEALER_ADDRESS`, `DEALER_PHONE`, `DEALER_EMAIL`, `DEALER_REGISTRATION_NUMBER` and `DEALER_TAX_ID` values in the backend environment to print the seller's verified legal and contact details. Do not leave placeholder or unverified registration information in a signed agreement. The default brand is AutoNation Rwanda. If `DEALER_ADDRESS` is blank, generated agreements and receipts display "Not configured" rather than inventing a business address. Enter the company’s verified full business address before signing or issuing documents.

## Admin workspace

Open http://localhost:3001/admin and sign in with the `ADMIN_EMAIL` and `ADMIN_PASSWORD` configured in the backend environment.

The admin workspace supports vehicle creation, editing, search by make, model, IT number, number plate or chassis number, deletion, pricing, availability, featured status, vehicle specifications, descriptions, feature highlights, and up to 10 uploaded photos per vehicle. Sold vehicles have a private buyer and transaction record, a generated sale-agreement PDF and, where financed, a complete saved repayment schedule. Uploaded vehicle photos are stored in the persistent `autonation_vehicle_uploads` Docker volume. The public vehicle detail page displays the saved gallery.

Admin sessions use signed HTTP-only cookies. Admin write endpoints require a configured allowed origin and an active administrator session. The first version uses one environment-configured administrator account.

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

Initialize the database by executing **all** SQL files in `database/init` against the `autonation` database in filename order: `001_schema.sql`, `002_vehicle_admin_gallery.sql`, `003_inquiry_management.sql`, `004_vehicle_identifier.sql`, `005_vehicle_sales.sql`, `006_vehicle_installment_payments.sql`, `007_financial_integrity.sql`, `008_vehicle_chassis_and_sale_price_words.sql`, and `009_companies_and_sale_issuers.sql`. Use `psql -v ON_ERROR_STOP=1` for each file so a failed statement stops the migration instead of being silently skipped. Then, in two terminals:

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
│   ├── app/api/admin/       # Protected administration endpoints
│   ├── app/api/uploads/     # Vehicle photo delivery
│   ├── app/api/health/
│   ├── app/api/inquiries/
│   ├── app/api/vehicles/
│   └── app/lib/
├── frontend/                # Separate Next.js public website
│   └── app/
│       ├── components/
│       ├── lib/
│       ├── vehicles/
│       │   └── [slug]/           # Individual vehicle detail pages
│       ├── globals.css
│       └── page.tsx
├── database/init/            # PostgreSQL schema, migrations, and demo seed data
├── docker-compose.yml
└── .env.example
```


## Customer enquiry management

The admin Customer enquiries workspace is available at `http://localhost:3001/admin/inquiries`. Sign in at `/admin` first using the configured administrator account.

The private inbox includes:
- Search across customer name, email, phone number, enquiry type and message.
- Status and priority filters, summary metrics and paginated results.
- Customer contact details with email and phone actions.
- Lead status, priority and assignee updates.
- Private internal notes and a timestamped activity timeline.

Customer notes and workflow history are stored separately from the public enquiry message and are never returned by the public API. New public submissions automatically create a received event in the timeline.

### Apply the enquiry management migration to an existing database

Fresh databases apply all SQL files in `database/init` during initial setup. If your database already existed before the enquiry management feature, apply migration 003 once from the project root in PowerShell:

```powershell
Get-Content .\database\init\003_inquiry_management.sql -Raw | docker compose exec -T db sh -c 'psql -v ON_ERROR_STOP=1 -U "$POSTGRES_USER" -d "$POSTGRES_DB"'
```

This adds priority, assignment and last-contacted fields, creates the activity timeline, and backfills a received event for existing enquiries. It does not delete or recreate existing data. Do not run `docker compose down -v`.

### Protected enquiry API

- `GET /api/admin/inquiries` — authenticated, searchable and filterable lead list with overview metrics.
- `GET /api/admin/inquiries/:id` — one customer record and its latest activity events.
- `PATCH /api/admin/inquiries/:id` — update status, priority, assignment or add a private note.

All admin endpoints require the signed administrator session. Admin updates also require an allowed request origin.


## Installment payment tracking

The private installment workspace is available at `/admin/installments`. It displays each scheduled installment as paid, upcoming, due today or overdue using the Africa/Kigali calendar date. Filter by status or search by buyer, vehicle or plate. Open a financed sale to view the full repayment schedule and append a payment record.

Payments support partial amounts and methods including cash, Mobile Money, bank transfer, card, cheque and other. The system allocates receipts against the oldest unpaid installment, records who entered the payment, and retains the payment date, method, transaction reference and private notes. The endpoint serializes payment entry per sale and protects the agreed contract terms after the first payment is recorded.

Admin installment endpoints:
- `GET /api/admin/installments` — authenticated, searchable and filterable schedule with overdue, due-today, upcoming and outstanding-balance summaries.
- `GET /api/admin/installments/:vehicleId` — repayment plan, scheduled installments and payment history.
- `POST /api/admin/installments/:vehicleId` — append a payment and automatically allocate it to outstanding installments.

On databases that already have vehicle sales, apply `006_vehicle_installment_payments.sql` once. Existing sales remain paid-in-full records by default; the migration does not create artificial payment history.
