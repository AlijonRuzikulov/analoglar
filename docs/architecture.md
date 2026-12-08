# Fair Value analog registry
1. Establish the PostGIS schema, administrative hierarchy, private storage and access boundary.
2. Build the versioned API, bounded spatial search and immutable export.
3. Build the Uzbek workspace and upload, review and integration flows.
4. Exercise migration, persistence, permission checks, upload and search using local PostgreSQL (PGlite).

The API owns all registry tables. Supabase Auth identifies people. Integration clients use scoped, hashed bearer credentials. Private photographs have immutable object keys and are served through authorized API routes. The local demo uses a separate embedded PostgreSQL database and local file storage. Demo verification is simulated and records always retain the demo flag.

Regions contain cities and districts, with neighborhoods under districts. Analogs reference these locations, an owner, physical characteristics and ordered photographs. Versions, verification, prices and exports preserve history. Matching is bounded by property type, transaction and city, uses PostGIS geography in meters, and reports radius expansion. All prices retain their original currency.

The v1 contract provides list/create/detail/update, search, photos, export, locations and health. Export takes three distinct analog IDs and their versions. The existing valuation service has supplied no ingestion contract. An optional server-side adapter can send the versioned export envelope to an explicitly configured compatible HTTPS receiver. Development export is labeled simulation.
