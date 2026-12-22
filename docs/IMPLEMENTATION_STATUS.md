# TaxMate 3.0 implementation status

This is an unreleased upgrade on the existing TaxMate checkout. The package version is 1.0.0. The public release includes updated navigation and a separate Stripe sandbox for administrators. The database-dependent upgrade is on the codex/taxmate-upgrade preview branch.

## Billing update

[Payment methods](PAYMENTS.md) are display-only for clients. Admins have a separate sandbox check. The app blocks order creation, subscription purchases and saving new methods. Invoice exports use recorded tax. The latest read-only Supabase probe returned HTTP 200 for Auth, users, payments and subscriptions, HTTP 400 for the required invoice columns and HTTP 404 for clients, payment methods, accounting, GST reconciliation and AI history tables. All 14 migrations passed locally. The hosted database still needs a backup and migration review.

## Implemented in the working tree

| Area | Delivered | Evidence |
| --- | --- | --- |
| Accounting | Practitioner chart of accounts, legacy journal import, immutable posted vouchers, draft withdrawal, paginated transactions, Trial Balance, Profit and Loss, Balance Sheet, CSV export, and print/PDF. A voucher currently has one debit and one credit. | `src/app/(ca)/ca/accounting`, `src/app/api/accounting`, `supabase/migrations/20261203073000_accounting_books.sql`, `src/__tests__/accounting.test.ts` |
| GST filing tracker | Preserve the submitted tax amount, status and reporting period. Validate form and status fields. Limit client reads to their own filing identifiers and practitioner edits to their owned GST filing rows. Restrict direct browser writes to GST returns. | `src/app/(ca)/ca/gst/returns`, `src/app/api/gst/route.ts`, `supabase/tests/gst_and_ai_access.sql` |
| GSTR-2B reconciliation | Import two normalized CSV files for an assigned client, compare supplier GSTIN, invoice reference, date, and exact paise amounts, flag discrepancies and duplicates, save private runs and item reviews, and export results. The feature does not post ledger adjustments or submit filings. | `src/app/(ca)/ca/gst/reconciliation`, `src/app/api/gst/reconciliation`, `src/lib/gst/reconcile.ts`, `supabase/migrations/20261203105047_gst_reconciliation.sql`, `src/__tests__/gst-reconciliation.test.ts` |
| AI assistant | Shared CA and client assistant, private saved turns, Gemini request validation and timeout, and a separate account-scoped Supabase summary. Workspace summary rows are kept out of Gemini requests. External prompts require the configured Gemini key. | `src/components/ai/TaxAssistant.tsx`, `src/app/api/ai/chat/route.ts`, `supabase/migrations/20261203104936_ai_chat_turns.sql` |
| Authentication | Registered the App Router proxy and covered protected-page redirects for missing Supabase configuration. Incorporated the fetched upstream JWT and Storage hardening into the checkout. | `src/proxy.ts`, `src/lib/supabase/middleware.ts`, `src/__tests__/middleware.test.ts` |
| Interface | Existing TaxMate palette and shared inputs, buttons, cards, and tables. Add discoverable navigation to accounting, AI, and reconciliation. | `src/components/layout/CASidebar.tsx`, `src/app/(ca)/ca/gst/page.tsx` |
| Git tooling | Workspace VS Code and repository Copilot CLI co-author settings. Commit-message hook rejects known AI trailers and accepts human trailers. | `.vscode/settings.json`, `.github/copilot/settings.json`, `.githooks/commit-msg` |

Legacy journal JSON is retained for data recovery. New accounting data is stored in dedicated relations with exact PostgreSQL numeric amounts. Reports use posted vouchers only. Classification is required for imported accounts with relevant activity before generating a balance sheet or P&L. Accounting is practitioner-owned to match the legacy ownership model. Firm and client accounting workspaces remain a separate requirement.

The GSTR-2B importer checks GSTIN format and compares provided data. GST registration and statutory eligibility require separate verification. Workbooks may contain prior-period invoices, so the saved statement period labels the supplied extracts and does not filter their invoice dates.

## Coverage against the brief

| Brief sections | Status |
| --- | --- |
| 1–8, audit, architecture, Supabase and entities | Audited existing routes and migrations, verified the Vercel project and public Supabase reference, and added the accounting, assistant, and GST reconciliation schema. Original baseline and hosted schema access remain open. |
| 9–14, security, roles, UI, portals | Existing portal and auth changes are present in staged work. The new API and database permissions were checked using isolated fixtures. The six-role matrix, full portal acceptance, Storage and hosted RLS checks remain open. |
| 15–22, GST, ITR, rules, accounting, compliance, documents | GST tracker fixes, GSTR-2B comparison, and the core practitioner ledger are implemented. Full registration and filing workflows, Excel import, ITR and effective-dated rules, bank reconciliation, cash-flow, firm ledgers, and verified document/OCR workflows remain open. |
| 23–27, AI, RAG, workflows | Private assistant history and real workspace summaries are implemented. End-to-end Gemini, RAG, notices analysis, the approval-gated agent and workflow builder remain open. |
| 28–37, communication, marketplace, billing, Realtime, operations | Existing code and staged updates cover parts of these workflows. Two-user communication, appointment acceptance, test-mode billing, advisor checks, background processing, administration, and external delivery remain unverified. |
| 38–43, privacy, configuration, optimization, PWA and CI | TypeScript and automated tests cover the delivered changes. Deployment-level security, dependency remediation, performance baselines, PWA, observability and end-to-end CI coverage remain open. |
| 44–50, deployment and acceptance | Verified the existing production identity and homepage. Hosted changes, complete acceptance and release remain pending. |

## Infrastructure and rollout

- GitHub repository `abhinav28birajdar/TaxMate`, production branch `master`. At inspection the working checkout was three commits behind the fetched remote. The prior staged work was preserved. No commits or pushes were made in this pass.
- Vercel project `abhinavs-projects-b8835813/taxmate`. The deployment serving [TaxMate](https://taxmateone.vercel.app/) returned HTTP 200 and showed Ready in Vercel.
- The running public bundle and local configuration both identify `bjlwgvnettayyjzdbhir.supabase.co`. The signed-in dashboard verified the Taxmate project and its organization, `bhgilznmdsiteqngfzmt`. The owner resumed the project and its Auth health endpoint subsequently returned HTTP 200. The dashboard and schema metadata show no migration ledger or scheduled backup. The connected Supabase integration still lacks access to this project.
- The live catalog contains the same 62 public table names as `supabase/complete_schema.sql` at commit `af3ec4b`. It lacks the `clients` prerequisite and the new ledger, GST reconciliation, and assistant tables. The matching table names can be used to rehearse migrations, while existing columns, data constraints, and privileges still require comparison against a recoverable export.
- The working tree restores the `20261018` prerequisite migration with scoped client reads and server-only writes, and assigns distinct versions to the two earlier `20261005` migrations. The original staged changes are preserved. Record the reconciliation and these migration versions before applying them to the existing project.
- `docs/PRODUCT_SPECIFICATION.md` is absent from the checkout, its local history, and the fetched production branch. The supplied 50-section brief drove this implementation.
- No hosted migrations, buckets, Realtime settings, credentials, or Vercel deployments were changed. Live Gemini, Auth, Storage, Realtime, LiveKit, email and payment flows were not exercised.

## Verification

- The Next.js 16 production-mode candidate build generated 234 static pages and registered the route proxy. Hosted latency was not measured.
- The 108 Jest tests cover accounting amounts and statements, GST parsing and classification, and existing auth, booking and payment behavior. They include the upstream regression tests for missing JWT and Storage credentials.
- Local HTTP smoke testing returned 200 on the public homepage, 307 on signed-out accounting, client payments and portal invoices, and 401 on the ledger, journal, reconciliation assistant and payment initiation APIs.
- The complete local migration sequence and four SQL assertion suites ran on isolated PostgreSQL with the historical baseline, synthetic roles, and sample rows. Checks covered client isolation, legacy journal retention, draft posting, exact paise, voucher reuse, private chat grants, and GST browser write restrictions. The production REST integration and data-dependent constraints remain unverified.
- The hook was exercised through Git with synthetic accepted and rejected commit messages and enabled in the checkout's local Git configuration.
- The patched Next.js 16.5.0 and React 19 upgrade passed a production-mode build, all 33 Jest tests, and the authentication smoke test in an isolated copy. Its production dependency audit reported 0 critical, 16 high, 17 moderate, and 1 low findings. Next.js 16 moves route protection to `src/proxy.ts`. [Next.js upgrade guide](https://nextjs.org/docs/app/guides/upgrading/version-16)

## Local use and release sequence

Use the environment setup guide to point `.env.local` to an authorized TaxMate development database with the baseline schema and preceding migrations. Set the optional server-side `GEMINI_API_KEY` for general assistant questions. Use `npm ci`, `npm run dev`, `npm run typecheck`, `npm test -- --runInBand`, and `npm run build`.

1. Reconcile this checkout and its staged changes with the current upstream branch before preparing a release.
2. Establish a recoverable database export before hosted SQL changes. For local backup tooling, use the existing project connection string via the ignored `TAXMATE_DB_URL` setting in `.env.local`. Compare the verified export and its constraints with the historical baseline and do not bootstrap or reset the nonempty project.
3. Apply and exercise the migrations in an isolated development database. Run the SQL scripts under `supabase/tests` through PostgreSQL with errors set to stop the test. Verify development Auth and REST calls with synthetic users.
4. Repeat deployment checks on the Vercel preview for the verified TaxMate project. Verify owner and client isolation, login, ledger, reconciliation and assistant workflows before promoting.
5. For rollback, use the previous verified Vercel deployment and retain the new relations. Earlier accounting code reads the archived settings vouchers and cannot see postings made after cutover. Pause accounting writes and reconcile any new vouchers before reverting that route or restoring data.
