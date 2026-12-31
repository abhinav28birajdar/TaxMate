## TaxMate 3.0 release

Production runs from master. The main branch is a source snapshot with Git deployments disabled. The hosted migration history was checked after the previous release. The new directory uses existing profile visibility and approval fields. No schema change is required for this update.

The free Metered trial passed a two-browser, relay-only consultation with synthetic media. Set CRON_SECRET for the daily relay rotation and monitor the trial traffic limit. General Gemini questions use a server key separate from document processing. Production email requires a verified Resend domain and separate Supabase SMTP setup. Live settlement and third-party filings remain unverified.

## Historical notes

## Portal and database readiness

Signed-out route tests cover CA, client and admin paths, plus legacy link redirects. Run `node scripts/test-routes.mjs https://taxmateone.vercel.app` against a released build. The script checks public HTML and refuses a successful response for signed-out dashboard routes or POSTs to the billing and AI endpoints.

The TaxMate session pooler is confirmed in the Supabase dashboard. The URL template omits the password. Hosted migrations remain pending until a recoverable backup and a catalog comparison are complete. The separate upgrade must stay in preview until that check and authenticated portal testing pass.

## Current release verification

The Vercel CLI confirmed the TaxMate project, GitHub repository and master production branch. Public navigation and billing changes can be released independently of the pending database upgrade. Check the production alias after deployment. Client payments are display-only. Admin Stripe tests require a server-only STRIPE_TEST_SECRET_KEY and reject live keys. No Stripe credentials belong in the repository.



---

## Earlier audit record

# Deployment

## Existing production target

The requested production URL is `https://taxmateone.vercel.app/`, but its Vercel project identity and deployment state have not been independently verified in this checkout.

## Current blocker

No `.vercel/project.json`, Vercel CLI executable, or Vercel credentials were found. No Supabase credentials or project link were found either. Consequently no preview or production deployment, environment-variable change, hosted migration, or live smoke test was attempted.

## Safe release sequence

1. Obtain authorized access to the existing Vercel and Supabase projects; verify their identities, domains, and production branch.
2. Validate local checks and a preview against isolated/test data.
3. Review and apply only the required backward-compatible database migrations to the confirmed existing project.
4. Configure secrets through provider secret-management interfaces, never source control or chat.
5. Deploy to the existing Vercel project, inspect logs, and smoke-test the preview.
6. Promote only after preview and migration verification; run production smoke tests and document the actual deployment identifier.

There is no deployment URL or identifier from this work because no deployment occurred.
