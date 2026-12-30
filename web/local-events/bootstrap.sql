-- Minimal local compatibility schema for exercising the event migration.
-- This is not a replacement for a Supabase stack.
create schema auth;
create schema storage;
create role anon;
create role authenticated;
create table auth.users(id uuid primary key, email text);
create function auth.uid() returns uuid language sql stable as
  $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
create table public.kouponly_vendors(id text primary key, name text not null, status text);
create table public.kouponly_events(
  id text primary key default gen_random_uuid()::text, title text not null,
  starts_at timestamptz, ends_at timestamptz, image_path text,
  published boolean not null default false, payload jsonb not null default '{}',
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create function public.kouponly_is_admin() returns boolean language sql stable as $$ select false $$;
create table storage.buckets(id text primary key, name text, public boolean, file_size_limit bigint, allowed_mime_types text[]);
create table storage.objects(id uuid primary key default gen_random_uuid(), bucket_id text, name text);
alter table storage.objects enable row level security;
create function storage.foldername(text) returns text[] language sql immutable as
  $$ select (string_to_array($1,'/'))[1:array_length(string_to_array($1,'/'),1)-1] $$;
