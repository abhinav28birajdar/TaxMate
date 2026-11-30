# Security report

## Findings addressed in this pass

- **Weak JWT signing fallback** — `src/lib/utils/auth-helpers.ts` and `src/lib/middleware-helpers.ts` used `your-secret-key` when `JWT_SECRET` was missing. A token signed with this public value could pass those helpers. Both now reject JWT verification if `JWT_SECRET` is absent or shorter than 32 characters.
- **Placeholder server Storage credentials** — `src/lib/storage.ts` supplied a placeholder Supabase URL and key when configuration was absent. It now fails explicitly instead of constructing a client with fake credentials.
- **Excessive signed document URL lifetime** — document uploads requested a one-year signed URL. They now use the existing one-hour default.
- Focused regression tests cover missing/short JWT secrets, a correctly configured JWT, and missing Storage credentials.

## Not assessed / not certified

This was a bounded source-level pass, not a complete security audit. Hosted RLS and Storage policies, production bundles, runtime environment, API authorization, payment/provider configuration, penetration tests, and regulatory compliance were not verified. Do not treat this report as a security certification or proof that all findings are resolved.

## Dependency risk

`npm audit` reported 112 advisories across the lockfile. The `--omit=dev` report still contained 102 advisories, including one critical Next.js finding for installed `next@14.2.35`; the available npm fix is `next@16.4.6` and requires a major framework upgrade. This upgrade was not attempted because the installed application remains on React 18 / Next.js 14 and an unvalidated framework migration would risk breaking the application. Treat production readiness as blocked until dependencies are reviewed and the framework is upgraded and retested.

## Follow-up

Review all JWT issuance paths and legacy token consumers against the new minimum length; confirm production configuration uses a random secret of at least 32 characters before enabling custom JWT flows. Review all private Storage URL lifetimes and authorization paths.
