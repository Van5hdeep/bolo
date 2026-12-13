-- Run once in the Supabase SQL editor (project bolo-register).
create table if not exists records (
  id text primary key,
  kind text not null,
  asha_id text,
  anm_id text,
  updated_at timestamptz not null,
  received_at timestamptz not null default now(),
  ack_at timestamptz,
  ack_by text,
  review jsonb,
  data jsonb not null
);
create index if not exists records_anm on records (anm_id, updated_at desc);
create index if not exists records_asha_sos on records (asha_id, kind);
alter table records enable row level security;  -- no policies: only the server's secret key can read or write

-- Newer projects do not give the server's role access to tables made in the SQL editor. Only service_role (the secret key); anon gets nothing.
grant usage on schema public to service_role;
grant all on table public.records to service_role;
