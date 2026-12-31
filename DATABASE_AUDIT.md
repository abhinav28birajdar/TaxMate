## TaxMate 3.0 release

Production runs from master. The main branch is a source snapshot with Git deployments disabled. The hosted migration history was checked after the previous release. The new directory uses existing profile visibility and approval fields. No schema change is required for this update.

The free Metered trial passed a two-browser, relay-only consultation with synthetic media. Set CRON_SECRET for the daily relay rotation and monitor the trial traffic limit. General Gemini questions use a server key separate from document processing. Production email requires a verified Resend domain and separate Supabase SMTP setup. Live settlement and third-party filings remain unverified.

## Historical notes

## Portal and database readiness

Signed-out route tests cover CA, client and admin paths, plus legacy link redirects. Run `node scripts/test-routes.mjs https://taxmateone.vercel.app` against a released build. The script checks public HTML and refuses a successful response for signed-out dashboard routes or POSTs to the billing and AI endpoints.

The TaxMate session pooler is confirmed in the Supabase dashboard. The URL template omits the password. Hosted migrations remain pending until a recoverable backup and a catalog comparison are complete. The separate upgrade must stay in preview until that check and authenticated portal testing pass.

Supabase Auth and the users and payments tables responded successfully. The existing project lacks the clients, payment methods, accounting, GST reconciliation and assistant tables. An invoice column check also failed. A database backup connection is required before schema changes. No hosted migrations were applied.

---

## Earlier audit record

# Database audit

## Local repository evidence

- Supabase source files exist under `supabase/`, including `complete_schema.sql`, four migrations, and Edge Function source directories.
- Migrations present:
  - `20261005_align_conversation_schema.sql`
  - `20261005_secure_ca_ratings.sql`
  - `20261018_production_schema_and_clients.sql`
  - `20261111_complete_production_alignment.sql`
- The latest migration describes enum extensions, authorization helpers, schema alignment, and RLS/storage policy work. This description is not an independent verification of the SQL or hosted database.
- No `supabase/config.toml` or local `.env.local` was present. No project reference was established.

## Hosted state

**Not inspected.** This checkout has no visible local Supabase link or configured Supabase credentials. Hosted schemas, actual migration history, grants, policies, Storage buckets, Realtime publications, Auth settings, function deployments, backups, logs, and advisor findings are unknown.

## Safety

No production connection or taxpayer data was accessed. No SQL was applied. Do not infer that the latest repository migration has been applied to any hosted database. Before any hosted change, identify and confirm the existing project, review remote migration history and recovery options, and validate a non-destructive migration plan.
