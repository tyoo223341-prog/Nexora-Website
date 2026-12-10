-- NEXORA Music V1
-- Jalankan seluruh isi file ini di Supabase > SQL Editor > New query > Run.
create table if not exists public.music_playlists (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  title text not null check (char_length(title) between 1 and 60),
  cover_url text,
  created_at timestamptz not null default now()
);
create table if not exists public.music_tracks (
  id uuid primary key default gen_random_uuid(),
  playlist_id uuid not null references public.music_playlists(id) on delete cascade,
  title text not null,
  artist text,
  source text not null check (source in ('youtube','spotify','soundcloud','audio')),
  source_url text not null,
  position integer not null default 0,
  created_at timestamptz not null default now()
);
create index if not exists music_playlists_owner_idx on public.music_playlists(owner_id);
create index if not exists music_tracks_playlist_position_idx on public.music_tracks(playlist_id, position);

alter table public.music_playlists enable row level security;
alter table public.music_tracks enable row level security;

drop policy if exists "music playlists select own" on public.music_playlists;
create policy "music playlists select own" on public.music_playlists for select to authenticated using (auth.uid() = owner_id);
drop policy if exists "music playlists insert own" on public.music_playlists;
create policy "music playlists insert own" on public.music_playlists for insert to authenticated with check (auth.uid() = owner_id);
drop policy if exists "music playlists update own" on public.music_playlists;
create policy "music playlists update own" on public.music_playlists for update to authenticated using (auth.uid() = owner_id) with check (auth.uid() = owner_id);
drop policy if exists "music playlists delete own" on public.music_playlists;
create policy "music playlists delete own" on public.music_playlists for delete to authenticated using (auth.uid() = owner_id);

drop policy if exists "music tracks select own" on public.music_tracks;
create policy "music tracks select own" on public.music_tracks for select to authenticated using (
  exists (select 1 from public.music_playlists p where p.id = playlist_id and p.owner_id = auth.uid())
);
drop policy if exists "music tracks insert own" on public.music_tracks;
create policy "music tracks insert own" on public.music_tracks for insert to authenticated with check (
  exists (select 1 from public.music_playlists p where p.id = playlist_id and p.owner_id = auth.uid())
);
drop policy if exists "music tracks update own" on public.music_tracks;
create policy "music tracks update own" on public.music_tracks for update to authenticated using (
  exists (select 1 from public.music_playlists p where p.id = playlist_id and p.owner_id = auth.uid())
) with check (
  exists (select 1 from public.music_playlists p where p.id = playlist_id and p.owner_id = auth.uid())
);
drop policy if exists "music tracks delete own" on public.music_tracks;
create policy "music tracks delete own" on public.music_tracks for delete to authenticated using (
  exists (select 1 from public.music_playlists p where p.id = playlist_id and p.owner_id = auth.uid())
);

-- Public bucket for playlist artwork. Users may only upload/manage artwork inside their own playlist folder.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('playlist-covers', 'playlist-covers', true, 5242880, array['image/jpeg','image/png','image/webp','image/gif'])
on conflict (id) do nothing;

drop policy if exists "playlist covers public read" on storage.objects;
create policy "playlist covers public read" on storage.objects for select using (bucket_id = 'playlist-covers');
drop policy if exists "playlist covers upload own" on storage.objects;
create policy "playlist covers upload own" on storage.objects for insert to authenticated with check (
  bucket_id = 'playlist-covers' and exists (
    select 1 from public.music_playlists p where p.id::text = (storage.foldername(name))[1] and p.owner_id = auth.uid()
  )
);
drop policy if exists "playlist covers update own" on storage.objects;
create policy "playlist covers update own" on storage.objects for update to authenticated using (
  bucket_id = 'playlist-covers' and exists (
    select 1 from public.music_playlists p where p.id::text = (storage.foldername(name))[1] and p.owner_id = auth.uid()
  )
) with check (
  bucket_id = 'playlist-covers' and exists (
    select 1 from public.music_playlists p where p.id::text = (storage.foldername(name))[1] and p.owner_id = auth.uid()
  )
);
drop policy if exists "playlist covers delete own" on storage.objects;
create policy "playlist covers delete own" on storage.objects for delete to authenticated using (
  bucket_id = 'playlist-covers' and exists (
    select 1 from public.music_playlists p where p.id::text = (storage.foldername(name))[1] and p.owner_id = auth.uid()
  )
);
