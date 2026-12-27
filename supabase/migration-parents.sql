-- Run once in Supabase > SQL Editor, BEFORE deploying this version.
-- Lets the existing rsvps table accept the "parent" guest type.
-- Only the allowed-values rule changes: no rows, tables or columns are touched.
begin;
alter table public.rsvps drop constraint if exists rsvps_guest_type_check;
alter table public.rsvps add constraint rsvps_guest_type_check check (guest_type in ('parent','principal','secondary','guest'));
commit;
