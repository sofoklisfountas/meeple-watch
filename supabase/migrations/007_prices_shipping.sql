-- New price now includes shipping to Greece (delivered total). Ask every game again on the next check.
alter table public.prices add column if not exists shipping numeric; -- EUR, null = unknown
update public.prices set checked_at = '2000-01-01';
