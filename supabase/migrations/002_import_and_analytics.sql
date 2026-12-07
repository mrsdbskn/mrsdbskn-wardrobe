-- Atelier AI — Migration 002: Commercial Metadata, Wear Logs & Live Analytics View

-- 1. Extend public.wardrobe_items with commercial metadata
alter table public.wardrobe_items
  add column if not exists brand text,
  add column if not exists sku_code text,
  add column if not exists purchase_price numeric(10, 2),
  add column if not exists currency text not null default 'CHF',
  add column if not exists source_url text;

-- 2. Create public.wear_logs
create table if not exists public.wear_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  worn_date date not null default current_date,
  lookbook_id uuid references public.lookbooks(id) on delete set null,
  occasion text,
  location_name text,
  temp_c numeric(4, 1),
  weather_code smallint,
  item_ids uuid[] not null,
  rating smallint check (rating between 1 and 5),
  notes text,
  created_at timestamptz default now()
);

create index if not exists idx_wear_logs_user_date
  on public.wear_logs (user_id, worn_date desc);

create index if not exists idx_wear_logs_items_gin
  on public.wear_logs using gin (item_ids);

alter table public.wear_logs enable row level security;

create policy "owner_wear_logs"
  on public.wear_logs
  for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- 3. Live Analytics View with security_invoker = true
create or replace view public.wardrobe_item_stats
with (security_invoker = true) as
select
  i.id,
  i.user_id,
  count(l.id)::int as total_wears,
  max(l.worn_date) as last_worn_date,
  case
    when count(l.id) > 0 and i.purchase_price is not null
      then round(i.purchase_price / count(l.id), 2)
    else i.purchase_price
  end as cost_per_wear
from public.wardrobe_items i
left join public.wear_logs l
  on l.user_id = i.user_id
  and i.id = any(l.item_ids)
group by i.id, i.user_id, i.purchase_price;
