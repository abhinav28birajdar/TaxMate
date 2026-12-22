-- Run on a disposable database after the client baseline and alignment migrations.
BEGIN;

INSERT INTO public.users (id, email, role)
VALUES ('541426e7-68ad-46f9-b081-3663d3ce0a5d', 'practitioner@example.test', 'CA'),
       ('dd8a00f3-c9a4-4520-8928-bfcb02c61da1', 'other-practitioner@example.test', 'CA'),
       ('f60606b2-c053-46a7-9152-cdaa168d4b5a', 'portal-client@example.test', 'CLIENT');

INSERT INTO public.clients (id, assigned_ca_id, portal_user_id, full_name, email)
VALUES ('9b2be3ab-b936-422e-a10a-12ad45c386c6', '541426e7-68ad-46f9-b081-3663d3ce0a5d',
        'f60606b2-c053-46a7-9152-cdaa168d4b5a', 'Own client', 'portal-client@example.test'),
       ('bc0f1652-c964-4b28-ab2d-ca2a968b3097', 'dd8a00f3-c9a4-4520-8928-bfcb02c61da1',
        NULL, 'Unrelated client', 'unrelated-client@example.test');

SET LOCAL ROLE authenticated;
SET LOCAL request.jwt.claim.sub = '541426e7-68ad-46f9-b081-3663d3ce0a5d';
DO $$
BEGIN
  ASSERT EXISTS (SELECT FROM public.clients WHERE id = '9b2be3ab-b936-422e-a10a-12ad45c386c6');
  ASSERT NOT EXISTS (SELECT FROM public.clients WHERE id = 'bc0f1652-c964-4b28-ab2d-ca2a968b3097');
  ASSERT NOT has_table_privilege(current_user, 'public.clients', 'UPDATE');
  ASSERT NOT has_table_privilege(current_user, 'public.tags', 'SELECT');
END;
$$;

SET LOCAL request.jwt.claim.sub = 'f60606b2-c053-46a7-9152-cdaa168d4b5a';
DO $$
BEGIN
  ASSERT EXISTS (SELECT FROM public.clients WHERE id = '9b2be3ab-b936-422e-a10a-12ad45c386c6');
  ASSERT NOT EXISTS (SELECT FROM public.clients WHERE id = 'bc0f1652-c964-4b28-ab2d-ca2a968b3097');
END;
$$;

ROLLBACK;
