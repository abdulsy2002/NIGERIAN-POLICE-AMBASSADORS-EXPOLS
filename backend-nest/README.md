# EX-POLS NestJS Backend

This is the migrated backend running alongside the legacy Express/MongoDB API.

## Development

Create `.env` from `.env.example`, then set:

```env
DATABASE_URL=your_postgresql_connection_string
JWT_SECRET=your_long_random_secret
PORT=5100
CORS_ORIGIN=http://localhost:3000
```

The backend loads `backend-nest/.env` regardless of whether you start it from the backend folder or the repository root. Environment variables supplied by the shell or deployment environment take precedence.

`npm run dev` sets `NODE_ENV=development`, so the API can start without Redis and use its bounded in-process rate-limit fallback. Staging and production must set `REDIS_URL`; the API will refuse to start without it.

Install and run:

```powershell
npm install
npx prisma generate
npm run dev
```

The API runs at `http://localhost:5100`.

- Health: `GET /health`
- Swagger: `http://localhost:5100/docs`

## Database

Apply committed migrations:

```powershell
npx prisma migrate deploy
```

Do not use `prisma migrate reset` against the Neon database.

## Board appointments and permissions

The board RBAC migration adds editable offices, permission definitions, reusable roles, and dated appointments. An appointment can have national scope or a specific chapter scope. The seed command populates an initial office catalog and permission catalog plus a `NO_ACCESS` system role; it creates no users and grants no permissions.

After applying migrations, run `npm run prisma:seed:rbac` from `backend-nest` to seed this catalog. `@RequirePermissions('members.read')` with `PermissionsGuard` enforces all declared permissions against the user's active, in-date appointments. The guard exposes only the matching appointment scopes on `request.boardAccessScopes`; endpoint handlers must apply those scopes to their data queries. The existing `SUPER_ADMIN` user role bypasses appointment grants.

The board-management screen is available at `/admin/board-management` to `SUPER_ADMIN` and `STATE_ADMIN` accounts. Super Administrators manage the global office and permission-role catalogs and national or chapter appointments. Chapter administrators can only search members in their assigned base, assign preconfigured chapter-safe roles to members in that base, and manage appointments scoped to that same chapter; they cannot change offices, roles, permissions, or national appointments. The API enforces these limits independently of the UI. Every mutation is audit logged. Office/role records with appointment history cannot be deleted; appointments are suspended or revoked to retain their history. Appointments are assigned to existing active, approved alumni or ambassador accounts; this phase does not create credentials or send invitations.

Super Administrators may also promote an existing active, approved member to `STATE_ADMIN` or `NATIONAL_ADMIN` from Manage Admins. The member keeps their existing password and profile records; the primary account role changes, existing refresh sessions are revoked, and the promotion is audit logged. The promoted user must sign in again through the admin login.

## Member account status

Members have an account status of `ACTIVE`, `SUSPENDED`, or `DELETED`. Admins can update a member with `PATCH /admin/members/:id/status` and a JSON body such as `{"status":"SUSPENDED"}`. Deletion is recoverable: the member and related records remain available to admins and can be restored by setting the status to `ACTIVE`.

Suspending or deleting a member revokes their refresh sessions and invalidates their access tokens. Alumni and ambassador lists support `search` and `status` query parameters; omitting `status` or setting it to `all` includes every account status.

## Tests

```powershell
npm run build
npm test -- --runInBand
```

## Docker

Local PostgreSQL and Redis services are defined in `docker-compose.yml`:

```powershell
docker compose up -d postgres redis
```

The application uses Redis for distributed request rate limits outside development/test; configure `REDIS_URL` before deploying to staging or production. Development/test may use the bounded in-process fallback. The queue service is optional until background workers are introduced.

Registration confirmations and approval welcome emails use Resend when `RESEND_API_KEY` is set. Configure `RESEND_FROM_EMAIL` to a sender verified by Resend. If no Resend key is set, the service uses SMTP only when `MAIL_USER` and `MAIL_PASS` are configured. Successful account creation is retained even if the provider is unavailable; the API reports `emailSent: false` and logs the delivery error so the registration can be handled without a duplicate retry.

Set `TRUST_PROXY_HOPS` to the exact number of trusted reverse proxies in front of the API (`0` for direct local access). `PRISMA_CONNECTION_LIMIT` is an optional positive integer that overrides Prisma's per-instance pool limit; calculate it from the database connection allocation, maximum API replicas, and reserved operational headroom before setting it.

The read-only k6 capacity harness is `load-tests/capacity.js`. Its explicit environment confirmation is required, and it must only be run against an approved isolated environment populated with synthetic data.

## Migration Strategy

The current frontend and legacy Express/MongoDB backend remain available during migration. Migrated frontend actions use `NEXT_PUBLIC_NEST_API_URL` where their NestJS module is ready. Keep both APIs running until all modules and E2E tests have been cut over.
