-- Jalankan sekali di Supabase SQL Editor. Tidak menghapus tabel/data yang sudah ada.
-- Izinkan pengguna login menemukan username untuk fitur add friends.
 drop policy if exists "Authenticated users can discover profiles" on public.profiles;
 create policy "Authenticated users can discover profiles" on public.profiles for select to authenticated using (true);

create table if not exists public.friend_requests (
 id uuid primary key default gen_random_uuid(),
 sender_id uuid not null references public.profiles(id) on delete cascade,
 receiver_id uuid not null references public.profiles(id) on delete cascade,
 status text not null default 'pending' check (status in ('pending','accepted','declined')),
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 constraint friend_requests_not_self check (sender_id <> receiver_id),
 constraint friend_requests_unique_pair unique(sender_id, receiver_id)
);
alter table public.friend_requests enable row level security;
drop policy if exists "Participants read friend requests" on public.friend_requests;
create policy "Participants read friend requests" on public.friend_requests for select to authenticated using (auth.uid()=sender_id or auth.uid()=receiver_id);
drop policy if exists "Users send friend requests" on public.friend_requests;
create policy "Users send friend requests" on public.friend_requests for insert to authenticated with check (auth.uid()=sender_id and status='pending');
drop policy if exists "Receiver responds to friend requests" on public.friend_requests;
create policy "Receiver responds to friend requests" on public.friend_requests for update to authenticated using (auth.uid()=receiver_id and status='pending') with check (auth.uid()=receiver_id and status in ('accepted','declined'));
drop policy if exists "Sender cancels pending request" on public.friend_requests;
create policy "Sender cancels pending request" on public.friend_requests for delete to authenticated using (auth.uid()=sender_id and status='pending');
create index if not exists friend_requests_receiver_status_idx on public.friend_requests(receiver_id,status);

create table if not exists public.direct_messages (
 id uuid primary key default gen_random_uuid(),
 sender_id uuid not null references public.profiles(id) on delete cascade,
 recipient_id uuid not null references public.profiles(id) on delete cascade,
 body text not null check (char_length(body) between 1 and 4000),
 created_at timestamptz not null default now(),
 constraint direct_messages_not_self check(sender_id <> recipient_id)
);
alter table public.direct_messages enable row level security;
create or replace function public.are_friends(a uuid,b uuid) returns boolean
language sql stable security definer set search_path=public as $$
 select exists(select 1 from public.friend_requests f where f.status='accepted' and ((f.sender_id=a and f.receiver_id=b) or (f.sender_id=b and f.receiver_id=a)));
$$;
grant execute on function public.are_friends(uuid,uuid) to authenticated;
drop policy if exists "Friends read direct messages" on public.direct_messages;
create policy "Friends read direct messages" on public.direct_messages for select to authenticated using ((auth.uid()=sender_id or auth.uid()=recipient_id) and public.are_friends(sender_id,recipient_id));
drop policy if exists "Friends send direct messages" on public.direct_messages;
create policy "Friends send direct messages" on public.direct_messages for insert to authenticated with check (auth.uid()=sender_id and public.are_friends(sender_id,recipient_id));
create index if not exists direct_messages_pair_created_idx on public.direct_messages(sender_id,recipient_id,created_at);

-- Realtime untuk pesan masuk secara langsung.
do $$ begin
 if not exists (select 1 from pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename='direct_messages') then
  alter publication supabase_realtime add table public.direct_messages;
 end if;
end $$;
