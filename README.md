# Fair Value — ko‘chmas mulk analoglari bazasi

An Uzbek-language workspace for comparable property evidence. React, TypeScript, Tailwind, Leaflet, Recharts and an Express REST API backed by PostgreSQL/PostGIS. The API preserves original prices, photos and immutable record versions. Valuation calculations belong to the receiving platform.

## Run locally

Use Node.js 22.12+ (tested with Node 24) and npm. From the repository root:

```sh
npm ci
npm run dev
```

Open the application on port 3000. The first launch initializes a disk-backed PGlite/PostGIS database under `.data/pg` with 36 clearly marked demonstration records in five Tashkent districts. This single-user demo automatically signs in as a local administrator. The HTTP server binds to loopback. Keep this mode local. Application data and uploaded photos survive a restart. No external service credentials are required. The local WASM PostGIS implementation is intended for development. The map uses OpenStreetMap tiles and needs network access to tile.openstreetmap.org. Coordinate entry and markers also work offline.

```sh
npm test
npm run docs
npm run build
npm start
```

The tests use a fresh isolated database and temporary media storage. The production bundle is in `dist`. Node serves the frontend and API on the same origin. The OpenAPI 3.1 contract is served at `/openapi.json`. To inspect API health, request `GET /api/v1/health`.

## Deployment with Supabase

1. Provision PostgreSQL with PostGIS and a Supabase project with email/password authentication. Configure the Auth site URL, allowed redirects and email delivery. Create a **private** Storage bucket named `analog-photos` (or configure `PHOTO_BUCKET`). The API validates image bytes, resizes and re-encodes them to WebP. Browser clients never receive the service role key.
2. Set the server environment variables shown in `.env.example`. Use a database owner for the isolated `registry` schema with migration privileges. Install the PostGIS extension in advance if the application role cannot create it. Connect over verified TLS using the provider CA. The migration runs on startup under a transaction lock. Keep `registry` outside Supabase's exposed schemas. RLS is enabled on registry tables and direct public schema access is revoked. The trusted backend authorizes operations using the validated Auth identity or the hashed API client credential.
3. Build with `npm ci && npm run build`. Set `NODE_ENV=production` and run `npm start` behind a TLS reverse proxy. The production server requires the database and Supabase variables and starts with an empty property registry. It loads the national location catalog. Configure persistent application logs and limit upload body size at the proxy to the configured per-photo limit plus multipart overhead.
4. Sign up and sign in. Promote the initial confirmed user using a trusted database administrator session with `UPDATE registry.users SET role='admin' WHERE id='<supabase-user-uuid>';`. Subsequent role assignments use **Foydalanuvchilar**. Ordinary users manage their own records. Moderators and administrators review, verify, reject, archive and restore records. Seller contacts are restricted to the owner, moderators and administrators.
5. In **Sozlamalar**, configure score weights, add neighborhoods and issue a distinct API client key. Store the key securely when it is displayed. The API stores only its SHA-256 digest. Revocation takes effect on subsequent requests.

## Fair Value integration

Send `Authorization: Bearer <client-key>` over HTTPS. Look up region, city and district UUIDs using `GET /api/v1/locations`. Send coordinates, type, transaction and area to `POST /api/v1/analogs/search`. Optional rooms, floor, neighborhood, material, condition, maximum listing age and radius refine the ranking. The default result count is three. Ask for additional candidates with `limit`.

The server searches verified records of the requested type and transaction within the same city and district. It uses 500, 1000, 2000, 3000 and 5000 meter bands and optionally the entire district, stopping at the requested cap. The response includes the effective radius, expansion flag, geographical distance, reasons and weighted similarity. Asking prices and confirmed transaction prices remain distinguishable; market summaries group by currency. Demo records are excluded from service-to-service results.

`POST /api/v1/analogs/export` takes exactly three distinct `{id,version}` pairs under `records`. It stores and returns a snapshot. Photo paths resolve relative to the API origin and can be retrieved with the client's authorization. Historical photo paths remain stable. The server issues short-lived signed Storage redirects for authorized requests. Clients should retain the stable API path and omit credentials when following redirects to Storage. Original snapshots exclude private seller contact details.

The preview's **Send to Fair Value** action records a simulation until a compatible receiver is configured. The optional HTTPS adapter sends a JSON envelope with export ID, timestamp and three versioned records, a bearer token and the export ID as an idempotency key. Verify this payload against the real receiver before setting the two adapter variables. If delivery fails, the export remains in the audit database. Only a successful receiver HTTP response is reported as delivered.

## Backups and retention

Configure database PITR or scheduled, encrypted PostgreSQL dumps and verify restoration into a separate database. Back up the private Storage bucket independently. Preserve original immutable object keys and all objects referenced by historical versions and export snapshots for the full valuation-report retention period. Archiving only changes the current record. Storage lifecycle policies must retain objects referenced by snapshots. For a local demo backup, stop the server and copy the entire data directory, including media.

## Source layout and data

- `server/` contains database initialization, seed data, record transactions, search, authentication and API routes.
- `db/` contains SQL migrations. `docs/architecture.md` records the implementation stages and integration assumptions.
- `src/` contains the responsive workspace, registry, editor, map, moderation, analytics and integration preview. Uzbek is the default. Navigation dictionaries provide an extension point for Russian and English.
- `tests/` exercises PostGIS search boundaries, authorization, real uploads, version conflicts and immutable exports.
- Location names and relationships are from the pinned **uzbgeo** package. Example property details and prices are synthetic. Stock photographs illustrate records and do not establish the appearance or location of any actual listing. Demo images originate from the Nexter educational project at https://github.com/jonasschmedtmann/advanced-css-course/tree/master/Nexter/final/img. Obtain appropriate image rights for production listings.
