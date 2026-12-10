-- Name of the shop behind the new price, and its link (boardgameprices.eu redirect to the shop).
alter table public.prices add column if not exists shop text;
alter table public.prices add column if not exists shop_url text;
-- Ask every game again on the next checks, so the shop names get filled in.
update public.prices set checked_at = '2000-01-01' where shop is null and price is not null;
