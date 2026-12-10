-- NEXORA Cloud: private per-user file storage.
-- Run once in the Supabase SQL Editor for the existing NEXORA project.

insert into storage.buckets (id, name, public, file_size_limit)
values ('nexora-cloud', 'nexora-cloud', false, 104857600)
on conflict (id) do update
set public = false,
    file_size_limit = 104857600;

drop policy if exists "NEXORA Cloud users can view their own files" on storage.objects;
drop policy if exists "NEXORA Cloud users can upload their own files" on storage.objects;
drop policy if exists "NEXORA Cloud users can delete their own files" on storage.objects;

create policy "NEXORA Cloud users can view their own files"
on storage.objects for select
to authenticated
using (
  bucket_id = 'nexora-cloud'
  and (storage.foldername(name))[1] = auth.uid()::text
);

create policy "NEXORA Cloud users can upload their own files"
on storage.objects for insert
to authenticated
with check (
  bucket_id = 'nexora-cloud'
  and (storage.foldername(name))[1] = auth.uid()::text
);

create policy "NEXORA Cloud users can delete their own files"
on storage.objects for delete
to authenticated
using (
  bucket_id = 'nexora-cloud'
  and (storage.foldername(name))[1] = auth.uid()::text
);
