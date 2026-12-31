-- Apply AFTER schema.sql in a fresh development Supabase project.
-- Explicit database grants: authenticated users can use the RLS-scoped tables.
-- Anonymous browser clients have no access to these invoice and customer records.
begin;
revoke all privileges on table public.businesses, public.invoices, public.reminder_drafts from public, anon;
grant usage on schema public to authenticated;
grant select, insert, update, delete on table public.businesses, public.invoices, public.reminder_drafts to authenticated;
commit;
