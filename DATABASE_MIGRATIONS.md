# Database migrations

## Current repository history

Four SQL files are present in `supabase/migrations/`; see [DATABASE_AUDIT.md](DATABASE_AUDIT.md) for their names. There is no local Supabase project link in this checkout, so the remote migration state is unknown.

## Applying future changes safely

1. Obtain authorized, project-scoped access to the existing TaxMate Supabase project and verify its reference against the production application's configured URL.
2. Read the remote migration history and schema before preparing changes; do not assume repository migrations have already run.
3. Make an additive, backward-compatible migration. Preserve data, RLS, grants, and existing function behavior.
4. Validate on an isolated database, inspect the SQL diff, and define recovery steps.
5. Apply only after confirming the target project and migration plan; verify resulting schema and policies.
6. Regenerate types and record the actual hosted result.

No migration has been applied or represented as deployed by this work.
