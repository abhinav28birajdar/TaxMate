# Repository guidance

- Preserve existing user and production data; prefer additive migrations.
- Do not apply database migrations or deploy without confirming the linked project and authorized credentials.
- Keep secrets out of source, logs, browser bundles, and documentation. Use blank values in `.env.example`.
- Validate access on the server and preserve Supabase RLS; never use placeholder credentials or disable policies to make a flow work.
- Use `npm ci`, `npm run typecheck`, `npm test -- --runInBand`, and `npm run build` for local validation when dependencies and required environment are available.
- The checked-in Supabase migrations are the database change history. Never reset a hosted project or overwrite migration history.
- Record unverified external state and deployment blockers in `IMPLEMENTATION_STATUS.md`, `DATABASE_AUDIT.md`, and `DEPLOYMENT.md`.
