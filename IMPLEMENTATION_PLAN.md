# TaxMate implementation plan

This plan follows the requested dependency order. It is an execution checklist, not evidence that a feature is complete. Current verified progress is recorded in [IMPLEMENTATION_STATUS.md](IMPLEMENTATION_STATUS.md).

1. Audit repository and identify connected infrastructure.
2. Audit the existing hosted schema and migration state.
3. Verify database security, Storage, and Realtime.
4. Verify authentication, authorization, and role routing.
5. Verify CA, client, and administration dashboards.
6. Verify profiles, clients, firms, and workspace management.
7. Verify documents, OCR, and AI extraction.
8. Verify GST, ITR, tax calculations, and compliance.
9. Verify tasks, projects, Kanban, and CRM.
10. Verify realtime chat, notifications, and presence.
11. Verify LiveKit, meetings, and appointment booking.
12. Verify invoices, payments, and subscriptions.
13. Verify Gemini assistant and authorized retrieval.
14. Verify marketplace, analytics, and remaining business modules.
15. Address UI/UX and performance gaps.
16. Complete automated and security testing.
17. Apply and verify safe migrations against the identified Supabase project.
18. Commit and push verified repository changes.
19. Deploy and smoke-test a preview on the existing Vercel project.
20. Deploy and verify production, only after the preview and migrations are validated.

Production database changes and deployment require confirmed project identity, authorized access, and a reviewed migration/deployment diff. Missing access must remain a blocker; it is not permission to create replacement services.
