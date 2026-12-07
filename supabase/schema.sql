-- Atelier AI — Base Schema, RLS Policies & Private Storage Bucket
-- Run before migrations/002_import_and_analytics.sql

create extension if not exists "pgcrypto";

-- 1. User Style Profiles
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text,
  preferred_currency text not null default 'CHF',
  preferred_metal_tones text[] not null default array['silver']::text[],
  style_archetypes text[] not null default array['minimalist', 'smart-casual']::text[],
  latitude numeric(8, 5),
  longitude numeric(8, 5),
  location_name text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.profiles enable row level security;

create policy "owner_profiles"
  on public.profiles
  for all
  using (auth.uid() = id)
  with check (auth.uid() = id);

-- 2. Wardrobe Items
create table if not exists public.wardrobe_items (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null,
  category text not null check (
    category in ('outerwear', 'top', 'bottom', 'shoes', 'hat', 'watch', 'jewelry', 'accessory')
  ),
  subcategory text,
  image_path text not null,
  cutout_path text,
  primary_hex text not null default '#17171E',
  secondary_hex text,
  material text,
  care_composition text,
  formality smallint not null default 3 check (formality between 1 and 5),
  seasons text[] not null default array['all_season']::text[],
  weather_tags text[] not null default array[]::text[],
  metal_tone text not null default 'none' check (
    metal_tone in ('silver', 'gold', 'rose_gold', 'black', 'titanium', 'none')
  ),
  in_laundry boolean not null default false,
  wears_since_wash smallint not null default 0,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_wardrobe_items_user_category
  on public.wardrobe_items (user_id, category);

alter table public.wardrobe_items enable row level security;

create policy "owner_wardrobe_items"
  on public.wardrobe_items
  for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- 3. Saved Lookbooks
create table if not exists public.lookbooks (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null,
  occasion text,
  rationale text,
  item_ids uuid[] not null,
  weather_summary text,
  temp_c numeric(4, 1),
  created_at timestamptz not null default now()
);

create index if not exists idx_lookbooks_user_created
  on public.lookbooks (user_id, created_at desc);

alter table public.lookbooks enable row level security;

create policy "owner_lookbooks"
  on public.lookbooks
  for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- 4. Private Storage Bucket for Wardrobe Images & Cutouts
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'wardrobe-images',
  'wardrobe-images',
  false,
  8388608,
  array['image/webp', 'image/png', 'image/jpeg']
)
on conflict (id) do nothing;

create policy "owner_wardrobe_storage_select"
  on storage.objects
  for select
  using (
    bucket_id = 'wardrobe-images'
    and auth.uid()::text = (storage.foldername(name))[1]
  );

create policy "owner_wardrobe_storage_insert"
  on storage.objects
  for insert
  with check (
    bucket_id = 'wardrobe-images'
    and auth.uid()::text = (storage.foldername(name))[1]
  );

create policy "owner_wardrobe_storage_update"
  on storage.objects
  for update
  using (
    bucket_id = 'wardrobe-images'
    and auth.uid()::text = (storage.foldername(name))[1]
  );

create policy "owner_wardrobe_storage_delete"
  on storage.objects
  for delete
  using (
    bucket_id = 'wardrobe-images'
    and auth.uid()::text = (storage.foldername(name))[1]
  );
