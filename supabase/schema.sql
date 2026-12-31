-- PayCollect initial Supabase schema
-- Run this in a NEW Supabase project's SQL Editor.
-- This creates a private, owner-scoped workspace. It does not send messages
-- or connect to accounting/payment providers.

create extension if not exists pgcrypto;

create table if not exists public.businesses (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  business_name text not null check (char_length(trim(business_name)) between 1 and 120),
  timezone text not null default 'America/New_York',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (owner_id)
);

create table if not exists public.invoices (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  customer_name text not null check (char_length(trim(customer_name)) between 1 and 120),
  invoice_number text not null check (char_length(trim(invoice_number)) between 1 and 60),
  amount_cents bigint not null check (amount_cents > 0),
  due_date date not null,
  status text not null default 'unpaid' check (status in ('unpaid', 'paid', 'void')),
  paid_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (business_id, invoice_number),
  check ((status = 'paid' and paid_at is not null) or (status <> 'paid' and paid_at is null))
);

create table if not exists public.reminder_drafts (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  invoice_id uuid not null references public.invoices(id) on delete cascade,
  message text not null check (char_length(message) between 1 and 5000),
  approved_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists invoices_business_due_date_idx
  on public.invoices (business_id, due_date);
create index if not exists reminder_drafts_business_created_idx
  on public.reminder_drafts (business_id, created_at desc);

alter table public.businesses enable row level security;
alter table public.invoices enable row level security;
alter table public.reminder_drafts enable row level security;

drop policy if exists "Owners can manage their business" on public.businesses;
create policy "Owners can manage their business"
  on public.businesses for all
  using (owner_id = auth.uid())
  with check (owner_id = auth.uid());

drop policy if exists "Owners can manage their invoices" on public.invoices;
create policy "Owners can manage their invoices"
  on public.invoices for all
  using (exists (
    select 1 from public.businesses b
    where b.id = invoices.business_id and b.owner_id = auth.uid()
  ))
  with check (exists (
    select 1 from public.businesses b
    where b.id = invoices.business_id and b.owner_id = auth.uid()
  ));

drop policy if exists "Owners can manage their reminder drafts" on public.reminder_drafts;
create policy "Owners can manage their reminder drafts"
  on public.reminder_drafts for all
  using (exists (
    select 1 from public.businesses b
    where b.id = reminder_drafts.business_id and b.owner_id = auth.uid()
  ))
  with check (
    exists (
      select 1 from public.businesses b
      where b.id = reminder_drafts.business_id and b.owner_id = auth.uid()
    )
    and exists (
      select 1 from public.invoices i
      where i.id = reminder_drafts.invoice_id
        and i.business_id = reminder_drafts.business_id
    )
  );

-- Keep updated_at accurate for business and invoice edits.
create or replace function public.set_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists businesses_set_updated_at on public.businesses;
create trigger businesses_set_updated_at before update on public.businesses
for each row execute function public.set_updated_at();

drop trigger if exists invoices_set_updated_at on public.invoices;
create trigger invoices_set_updated_at before update on public.invoices
for each row execute function public.set_updated_at();
