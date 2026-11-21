-- Bol ke Order: initial schema.
-- Eight tables from the Build Spec's data model, one demo shop, one distributor.
-- Every shop-owned row can be traced to shop_id, so per-shop policies in the
-- pilot are a policy change and not a migration.

create extension if not exists pg_trgm;

-- ---------------------------------------------------------------------------
-- Distributors and shops
-- ---------------------------------------------------------------------------

create table distributors (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  whatsapp_number text not null,
  ondc_seller_id text,
  created_at timestamptz not null default now()
);

create table shops (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  owner_phone text,
  language_code text not null default 'hi-IN',
  distributor_id uuid not null references distributors (id),
  created_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- Catalogue
-- ---------------------------------------------------------------------------

create table catalogue_items (
  id uuid primary key default gen_random_uuid(),
  distributor_id uuid not null references distributors (id),
  brand text,
  name text not null,
  variant text,
  pack_size text,
  unit text not null default 'piece'
    check (unit in ('piece', 'carton', 'box', 'dozen', 'kg', 'litre', 'packet')),
  mrp numeric(10, 2),
  -- Pieces per carton; converts cartons to pieces for the estimated total.
  case_size integer check (case_size > 0),
  -- Brand, name, variant and pack, lower-cased. Aliases live in
  -- catalogue_aliases and are matched through their own trigram index,
  -- because a generated column cannot read another table.
  search_text text generated always as (
    lower(
      coalesce(brand, '') || ' ' || name || ' ' ||
      coalesce(variant, '') || ' ' || coalesce(pack_size, '')
    )
  ) stored,
  created_at timestamptz not null default now()
);

create index catalogue_items_distributor_idx on catalogue_items (distributor_id);
create index catalogue_items_search_trgm_idx
  on catalogue_items using gin (search_text gin_trgm_ops);

create table catalogue_aliases (
  id uuid primary key default gen_random_uuid(),
  catalogue_item_id uuid not null references catalogue_items (id) on delete cascade,
  -- Latin or Devanagari, stored lower-cased.
  alias text not null,
  source text not null default 'seed' check (source in ('seed', 'clarification')),
  created_at timestamptz not null default now(),
  unique (catalogue_item_id, alias)
);

create index catalogue_aliases_alias_trgm_idx
  on catalogue_aliases using gin (alias gin_trgm_ops);

-- ---------------------------------------------------------------------------
-- Orders
-- ---------------------------------------------------------------------------

create table orders (
  id uuid primary key default gen_random_uuid(),
  shop_id uuid not null references shops (id),
  status text not null default 'draft' check (status in ('draft', 'confirmed', 'sent')),
  transcript_full text,
  summary_hi text,
  summary_audio_url text,
  estimated_total numeric(12, 2),
  created_at timestamptz not null default now(),
  sent_at timestamptz
);

create index orders_shop_created_idx on orders (shop_id, created_at desc);

create table order_lines (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references orders (id) on delete cascade,
  line_index integer not null,
  catalogue_item_id uuid references catalogue_items (id),
  raw_phrase text not null,
  brand text,
  item text not null,
  variant text,
  pack_size text,
  quantity numeric(10, 2) check (quantity > 0),
  unit text not null
    check (unit in ('piece', 'carton', 'box', 'dozen', 'kg', 'litre', 'packet')),
  confidence real check (confidence >= 0 and confidence <= 1),
  needs_clarification boolean not null default false,
  resolved_by text check (resolved_by in ('auto', 'voice', 'tap')),
  delta_vs_last text check (delta_vs_last in ('new', 'same', 'more', 'less')),
  unique (order_id, line_index)
);

-- One row per mic chunk. The timing columns are how latency is tuned.
create table utterances (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references orders (id) on delete cascade,
  -- Path inside the private "audio" bucket; null if the upload failed.
  audio_url text,
  transcript text,
  language_code text,
  language_probability real,
  duration_ms integer,
  stt_ms integer,
  parse_ms integer,
  sarvam_request_id text,
  created_at timestamptz not null default now()
);

create index utterances_order_created_idx on utterances (order_id, created_at);

-- One row per send; re-sends append.
create table po_documents (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references orders (id) on delete cascade,
  pdf_url text not null,
  whatsapp_message_id text,
  ondc_ref text,
  delivered_at timestamptz,
  created_at timestamptz not null default now()
);

create index po_documents_order_idx on po_documents (order_id);

-- ---------------------------------------------------------------------------
-- Access
-- ---------------------------------------------------------------------------
-- The Build Spec keeps row-level security "off" for the weekend, meaning no
-- per-shop policies. It is switched ON here with no policies at all, which
-- denies the publishable (anon) key everything through Supabase's Data API.
-- The app is unaffected: it only uses the secret key, which bypasses RLS.
-- The pilot adds per-shop policies on top.

alter table distributors enable row level security;
alter table shops enable row level security;
alter table catalogue_items enable row level security;
alter table catalogue_aliases enable row level security;
alter table orders enable row level security;
alter table order_lines enable row level security;
alter table utterances enable row level security;
alter table po_documents enable row level security;

-- ---------------------------------------------------------------------------
-- Storage
-- ---------------------------------------------------------------------------
-- audio: utterance clips, private. po-pdfs: public read for the hackathon so
-- the WhatsApp document link resolves; made private in the pilot.

insert into storage.buckets (id, name, public, file_size_limit)
values
  ('audio', 'audio', false, 1048576),
  ('po-pdfs', 'po-pdfs', true, 5242880)
on conflict (id) do nothing;
