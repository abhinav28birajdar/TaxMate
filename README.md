# TaxMate 3.0

A shared workspace for chartered accountants and clients. Manage practice work, exchange documents, review returns and track invoices in separate, role-based portals.

[Open TaxMate](https://taxmateone.vercel.app/) · [For chartered accountants](https://taxmateone.vercel.app/for-chartered-accountants) · [For individuals](https://taxmateone.vercel.app/for-individuals) · [Security](https://taxmateone.vercel.app/security)

## Find a CA

Search [published practices](https://taxmateone.vercel.app/find-ca) by name, firm, language, location or service. Try combining terms like **Pune GST**. Clients can open a profile, send a request and check its status in the client workspace. Only approved practices show an approval badge.

CAs can open **Public CA Profile → Edit Profile**, check **List my practice in Find a CA** and save. Switch it off to remove the public listing. Linked clients retain access to their existing practice.

## In your workspace

CAs can start a return, add a client and review the practice’s filing pipeline from the dashboard. Clients can upload files, track their latest return and check what is due next. Both dashboards show tasks, upcoming appointments and recent activity. Select a card to open its records. The views refresh on database events, reconnect and periodic checks.

Select the illustrated **TaxMate help** button in the bottom right to ask how to use the app. Suggested questions open the built-in guide directly. For typed questions, Gemini matches the question to a guide entry. The guide works locally if the provider is unavailable. The help panel keeps the last ten exchanges in memory and sends no workspace records or previous turns to Gemini. Keep financial details and identifiers out of questions.

For general tax questions, open **Tax Assistant** after signing in. Check tax advice and filing status with a qualified professional.

## Watch the looping walkthrough

[![Watch the TaxMate screen recording, from a CA’s task board to the client invoice](docs/media/taxmate-tour.gif)](https://taxmateone.vercel.app/tour)

**[Play the 50-second tour](https://taxmateone.vercel.app/tour)** · [Download the MP4](https://raw.githubusercontent.com/abhinav28birajdar/TaxMate/master/public/media/taxmate-tour.mp4) · [Video file](public/media/taxmate-tour.mp4)

The recording uses two temporary accounts and sample records. On-screen captions explain each step. There is no audio.

| Time | Workspace | What happens |
| --- | --- | --- |
| 0:00 | Public site | See the TaxMate home page. |
| 0:09 | CA | Search the directory for a client. |
| 0:16 | CA | Switch between the six-stage task board and list view. |
| 0:25 | CA | Update a fee and save the service. |
| 0:34 | Client | Check the tasks assigned by the practice. |
| 0:40 | Client | Review the tax return draft and assessment year. |
| 0:45 | Client | Check the invoice total and due date. |

## Light and dark modes

[![TaxMate in light and dark mode with illustrated CA and client portraits](docs/media/themes.png)](https://taxmateone.vercel.app/)

Use the sun or moon in the top navigation to select light, dark or system mode.

## Dashboard previews

| CA practice · light | Client workspace · dark |
| --- | --- |
| [![CA dashboard with a filing pipeline, open task and deadline](docs/media/practice.png)](docs/media/practice.png) | [![Client dashboard showing the same linked return and deadline](docs/media/client.png)](docs/media/client.png) |

These examples use temporary test accounts. The figures and dates are sample records.

## Inside the two workspaces

[![Six TaxMate screenshots in browser frames showing the client directory, task board, fee editor, client tasks, return review and invoice details](docs/media/workspace-grid.png)](docs/media/workspace-grid.png)

[Open the full-resolution grid](docs/media/workspace-grid.png)

## Production and source mirror

Vercel deploys production from `master`. The `main` branch is a source snapshot. Git deployments for `main` are disabled in [vercel.json](vercel.json). Copy only reviewed commits from master with a fast-forward push. Neither branch contains production data or environment secrets.

## Run locally

TaxMate uses Next.js 16, React 19, TypeScript, Tailwind CSS and Supabase Auth, Postgres, Storage and Realtime. Use Node.js 24 and npm.

~~~sh
git clone https://github.com/abhinav28birajdar/TaxMate.git
cd TaxMate
npm ci
~~~

Copy [.env.example](.env.example) to `.env.local`. Select a development Supabase project with the TaxMate baseline schema. Set `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY` and `NEXT_PUBLIC_APP_URL`. Set a random server-only `JWT_SECRET` of at least 32 characters for legacy sessions. Configure the Auth callback at `/auth/callback` for your site origin.

~~~sh
npm run dev
~~~

Open [localhost:3000](http://localhost:3000). Create a CA or client account, complete verification and sign in. A client relationship must be linked before exchanging confidential records.

### Database and migrations

Check the project reference and existing history before using [the migration directory](supabase/migrations). These upgrades assume a pre-existing TaxMate database. Back up the database, Auth and Storage independently. Restore to a disposable project first, review the changes to policies and triggers and run [the SQL checks](supabase/tests) there. Never reset an existing production project as a setup step.

### External services

| Feature | Configuration |
| --- | --- |
| Video consultations | Both parties need a confirmed appointment, browser media permissions and a secure origin. For temporary relay credentials choose one of Metered (`METERED_APP`, `METERED_SECRET_KEY`, `CRON_SECRET` for daily rotation), Cloudflare (`TURN_KEY_ID`, `TURN_KEY_API_TOKEN`) or coturn (`TURN_URLS`, `TURN_SHARED_SECRET`). |
| Email | Verify a sender domain in Resend. Configure `RESEND_FROM_EMAIL` and `RESEND_API_KEY` for app mail. Set up custom SMTP separately in Supabase Auth. [The SMTP utility](scripts/configure-smtp.mjs) targets the existing hosted project and only writes with `--apply`. |
| FAQ and general questions | Set `GEMINI_API_KEY` on the server. Use only non-sensitive questions. Workspace summaries stay separate. |
| Document review | Configure a separate `GEMINI_DOCUMENT_API_KEY` only with appropriate processing terms. Extraction requires explicit approval to process a document. Compare results with the original and review before filing. |
| Payments | Test mode and a displayed payment method do not establish settlement. Confirm provider onboarding, signed webhook delivery and reconciliation before enabling real collections. |

Keep server keys, tokens, backup files and tax records out of Git and browser bundles. Redeploy when changing production environment variables.

## Verification

~~~sh
npm run typecheck
npm test -- --runInBand
npm run lint
npm run build
npm start
node scripts/test-routes.mjs http://localhost:3000
~~~

[The workspace browser checks](scripts/workspace-smoke.cjs) use Chrome and create disposable accounts. Set `TAXMATE_TEST_PROJECT` to the intended project reference and `TAXMATE_TEST_ORIGIN` to the approved test origin. Use a local server on port 3100 with the same Supabase environment for development checks.

~~~sh
node --env-file=.env.local scripts/workspace-smoke.cjs
~~~

Route checks cover navigation and role boundaries. Exercise provider delivery, record changes and recovery independently before a production rollout.

[Previous setup reference](https://github.com/abhinav28birajdar/TaxMate/blob/704612a9665ccd1ca0dfed49e53c7c05bfd0ab0e/README.md) · [Project by Abhinav](https://github.com/abhinav28birajdar)
