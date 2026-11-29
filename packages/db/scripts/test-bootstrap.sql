-- The slice of Supabase that the migrations assume, for throwaway test databases.
create role anon nologin;
create role authenticated nologin;
create role service_role nologin;
create schema storage;
create table storage.buckets (
  id text primary key,
  name text not null,
  public boolean not null default false,
  file_size_limit bigint,
  allowed_mime_types text[]
);
