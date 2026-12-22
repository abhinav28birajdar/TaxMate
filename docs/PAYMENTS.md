# TaxMate billing

Client checkout is disabled for this release. The admin payments page can create a fixed ₹100 test checkout with a server-only STRIPE_TEST_SECRET_KEY. It checks the Stripe session, operator, amount and currency on return, rejects live keys and never posts to a client ledger. Clients can review invoice details, see UPI, cards and net banking, and download statements. Contact the issuing CA for settlement instructions. Displaying a method does not create an order or update the ledger.

## Server behavior

- The create-order, create-subscription and payment-method POST endpoints reject unauthenticated requests with 401 and authenticated writes with 403. Configuring Razorpay keys alone cannot activate checkout.
- Existing invoices, transactions and saved methods remain readable. Users may remove their own saved methods. Existing verification and webhook handlers remain available for previously initiated orders.
- The billing access migration revokes direct browser writes to payment methods, subscriptions and payments. The service role is used for authorized server operations.
- Invoice exports use recorded tax. The transaction statement reports the amount and status without inferring a tax classification.

## Release checks

Run `node --env-file=.env.local scripts/check-taxmate.mjs` with Node 24 from the repository root. It checks the configured TaxMate project using the Auth health endpoint and zero-row REST queries. It reports configuration presence without printing credentials. It cannot validate user permissions, backup recoverability or gateway behavior.

Run `npm test -- --runInBand` and exercise `supabase/tests/billing_access.sql` on a migrated test database. Before release, verify invoice visibility with separate client and practitioner sessions, including another client's invoice, a zero-tax invoice and a partially paid invoice. Check that transaction downloads preserve reference, amount and status.

Live payments require separate authorization. Before enabling any checkout, verify server-side prices, invoice ownership, currency, partial payments, repeated callbacks and refunds in a gateway sandbox. Never infer payment success from a browser redirect or a saved method.
