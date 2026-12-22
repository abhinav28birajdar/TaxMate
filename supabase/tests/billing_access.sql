DO $$
DECLARE
  relation text;
  actor text;
BEGIN
  FOREACH relation IN ARRAY ARRAY['public.subscriptions','public.payments','public.payment_methods'] LOOP
    FOREACH actor IN ARRAY ARRAY['anon','authenticated'] LOOP
      IF has_table_privilege(actor, relation, 'INSERT, UPDATE, DELETE, TRUNCATE') THEN
        RAISE EXCEPTION 'Unexpected write access for % on %', actor, relation;
      END IF;
    END LOOP;
    IF NOT has_table_privilege('authenticated', relation, 'SELECT')
       OR NOT has_table_privilege('service_role', relation, 'UPDATE')
       OR NOT (SELECT relrowsecurity FROM pg_class WHERE oid = relation::regclass) THEN
      RAISE EXCEPTION 'Invalid billing permissions for %', relation;
    END IF;
  END LOOP;
END $$;
