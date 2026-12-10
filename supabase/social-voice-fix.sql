-- NEXORA SOCIAL + VOICE FIX (idempotent; does not delete existing user data)
-- Run once in Supabase SQL Editor.

-- Profiles: allow authenticated users to discover usernames, without exposing auth.users/email.
grant select on table public.profiles to authenticated;
drop policy if exists "Authenticated users can discover profiles" on public.profiles;
create policy "Authenticated users can discover profiles" on public.profiles
  for select to authenticated using (true);

-- Backfill username from signup metadata for accounts whose profile still contains the email prefix.
update public.profiles p
set username = coalesce(nullif(trim(u.raw_user_meta_data->>'username'), ''), p.username)
from auth.users u
where u.id = p.id
  and nullif(trim(u.raw_user_meta_data->>'username'), '') is not null
  and (p.username is null or lower(p.username) = lower(split_part(u.email, '@', 1)) or p.username = 'Pengguna');

-- Keep profile usernames synced for newly registered users.
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles(id, username, last_login_date)
  values(new.id,
    coalesce(nullif(trim(new.raw_user_meta_data->>'username'), ''), split_part(coalesce(new.email,''),'@',1), 'Pengguna'),
    (now() at time zone 'Asia/Jakarta')::date)
  on conflict (id) do update set
    username = case
      when public.profiles.username is null or public.profiles.username = 'Pengguna'
        or lower(public.profiles.username) = lower(split_part(coalesce(new.email,''),'@',1))
      then excluded.username else public.profiles.username end;
  return new;
end; $$;

-- Create social tables first so this script also works if the previous social setup was not run.
create table if not exists public.friend_requests (
 id uuid primary key default gen_random_uuid(), sender_id uuid not null references public.profiles(id) on delete cascade,
 receiver_id uuid not null references public.profiles(id) on delete cascade,
 status text not null default 'pending' check(status in ('pending','accepted','declined')),
 created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
 constraint friend_requests_not_self check(sender_id<>receiver_id), constraint friend_requests_unique_pair unique(sender_id,receiver_id)
);
create table if not exists public.direct_messages (
 id uuid primary key default gen_random_uuid(), sender_id uuid not null references public.profiles(id) on delete cascade,
 recipient_id uuid not null references public.profiles(id) on delete cascade,
 body text not null check(char_length(body) between 1 and 4000), created_at timestamptz not null default now(),
 constraint direct_messages_not_self check(sender_id<>recipient_id)
);

-- Friends and direct messages grants + RLS policies.
grant select, insert, update, delete on public.friend_requests to authenticated;
grant select, insert on public.direct_messages to authenticated;
drop policy if exists "Participants read friend requests" on public.friend_requests;
create policy "Participants read friend requests" on public.friend_requests for select to authenticated using (auth.uid()=sender_id or auth.uid()=receiver_id);
drop policy if exists "Users send friend requests" on public.friend_requests;
create policy "Users send friend requests" on public.friend_requests for insert to authenticated with check (auth.uid()=sender_id and status='pending');
drop policy if exists "Receiver responds to friend requests" on public.friend_requests;
create policy "Receiver responds to friend requests" on public.friend_requests for update to authenticated using (auth.uid()=receiver_id and status='pending') with check (auth.uid()=receiver_id and status in ('accepted','declined'));
drop policy if exists "Sender cancels pending request" on public.friend_requests;
create policy "Sender cancels pending request" on public.friend_requests for delete to authenticated using (auth.uid()=sender_id and status='pending');

-- Voice servers and rooms.
create table if not exists public.private_servers (
 id uuid primary key default gen_random_uuid(),
 name text not null check (char_length(name) between 2 and 48),
 description text,
 owner_id uuid not null references public.profiles(id) on delete cascade,
 invite_code text not null unique default encode(gen_random_bytes(9),'hex'),
 created_at timestamptz not null default now()
);
create table if not exists public.private_server_members (
 server_id uuid not null references public.private_servers(id) on delete cascade,
 user_id uuid not null references public.profiles(id) on delete cascade,
 role text not null default 'member' check (role in ('owner','member')),
 joined_at timestamptz not null default now(),
 primary key(server_id,user_id)
);
create table if not exists public.voice_rooms (
 id uuid primary key default gen_random_uuid(),
 name text not null check (char_length(name) between 2 and 48),
 scope text not null check (scope in ('global','private')),
 server_id uuid references public.private_servers(id) on delete cascade,
 owner_id uuid not null references public.profiles(id) on delete cascade,
 created_at timestamptz not null default now(),
 constraint voice_room_scope_server_check check ((scope='global' and server_id is null) or (scope='private' and server_id is not null))
);
create index if not exists voice_rooms_scope_created_idx on public.voice_rooms(scope,created_at desc);
create index if not exists private_server_members_user_idx on public.private_server_members(user_id);

alter table public.private_servers enable row level security;
alter table public.private_server_members enable row level security;
alter table public.voice_rooms enable row level security;
grant select, insert, update, delete on public.private_servers to authenticated;
grant select, insert, update, delete on public.private_server_members to authenticated;
grant select, insert, update, delete on public.voice_rooms to authenticated;

create or replace function public.is_private_server_member(server_id_input uuid, user_id_input uuid default auth.uid())
returns boolean language sql stable security definer set search_path=public as $$
 select exists(select 1 from public.private_server_members m where m.server_id=server_id_input and m.user_id=user_id_input);
$$;
grant execute on function public.is_private_server_member(uuid,uuid) to authenticated;
drop policy if exists "Members view private servers" on public.private_servers;
create policy "Members view private servers" on public.private_servers for select to authenticated
 using (public.is_private_server_member(id,auth.uid()) or owner_id=auth.uid());
drop policy if exists "Users create own private servers" on public.private_servers;
create policy "Users create own private servers" on public.private_servers for insert to authenticated with check (owner_id=auth.uid());
drop policy if exists "Owners update private servers" on public.private_servers;
create policy "Owners update private servers" on public.private_servers for update to authenticated using (owner_id=auth.uid()) with check (owner_id=auth.uid());
drop policy if exists "Owners delete private servers" on public.private_servers;
create policy "Owners delete private servers" on public.private_servers for delete to authenticated using (owner_id=auth.uid());

drop policy if exists "Members view server members" on public.private_server_members;
create policy "Members view server members" on public.private_server_members for select to authenticated
 using (public.is_private_server_member(server_id,auth.uid()));
drop policy if exists "Owners manage server members" on public.private_server_members;
create policy "Owners manage server members" on public.private_server_members for all to authenticated
 using (exists(select 1 from public.private_servers s where s.id=server_id and s.owner_id=auth.uid()))
 with check (exists(select 1 from public.private_servers s where s.id=server_id and s.owner_id=auth.uid()));

drop policy if exists "Authenticated users view global voice rooms" on public.voice_rooms;
create policy "Authenticated users view global voice rooms" on public.voice_rooms for select to authenticated
 using (scope='global' or public.is_private_server_member(voice_rooms.server_id,auth.uid()));
drop policy if exists "Users create global voice rooms" on public.voice_rooms;
create policy "Users create global voice rooms" on public.voice_rooms for insert to authenticated
 with check (owner_id=auth.uid() and scope='global' and server_id is null);
drop policy if exists "Server members create private voice rooms" on public.voice_rooms;
create policy "Server members create private voice rooms" on public.voice_rooms for insert to authenticated
 with check (owner_id=auth.uid() and scope='private' and public.is_private_server_member(voice_rooms.server_id,auth.uid()));
drop policy if exists "Room owners update own voice rooms" on public.voice_rooms;
create policy "Room owners update own voice rooms" on public.voice_rooms for update to authenticated using (owner_id=auth.uid()) with check (owner_id=auth.uid());
drop policy if exists "Room owners delete own voice rooms" on public.voice_rooms;
create policy "Room owners delete own voice rooms" on public.voice_rooms for delete to authenticated using (owner_id=auth.uid());

-- Automatically add server creator as owner member.
create or replace function public.add_private_server_owner()
returns trigger language plpgsql security definer set search_path=public as $$
begin
 insert into public.private_server_members(server_id,user_id,role) values(new.id,new.owner_id,'owner') on conflict do nothing;
 return new;
end; $$;
drop trigger if exists private_server_owner_member on public.private_servers;
create trigger private_server_owner_member after insert on public.private_servers for each row execute function public.add_private_server_owner();

-- Join using a private invite code. The code is not exposed in public room listings.
create or replace function public.join_private_server_by_invite(invite_code_input text)
returns uuid language plpgsql security definer set search_path=public as $$
declare target_server uuid;
begin
 if auth.uid() is null then raise exception 'Not authenticated'; end if;
 select id into target_server from public.private_servers where invite_code=invite_code_input;
 if target_server is null then raise exception 'Invite link tidak valid atau server tidak ditemukan'; end if;
 insert into public.private_server_members(server_id,user_id,role) values(target_server,auth.uid(),'member') on conflict do nothing;
 return target_server;
end; $$;
grant execute on function public.join_private_server_by_invite(text) to authenticated;

-- Enable RLS on social tables.
alter table public.friend_requests enable row level security;
alter table public.direct_messages enable row level security;
create or replace function public.are_friends(a uuid,b uuid) returns boolean language sql stable security definer set search_path=public as $$
 select exists(select 1 from public.friend_requests f where f.status='accepted' and ((f.sender_id=a and f.receiver_id=b) or (f.sender_id=b and f.receiver_id=a)));
$$;
grant execute on function public.are_friends(uuid,uuid) to authenticated;
drop policy if exists "Friends read direct messages" on public.direct_messages;
create policy "Friends read direct messages" on public.direct_messages for select to authenticated using ((auth.uid()=sender_id or auth.uid()=recipient_id) and public.are_friends(sender_id,recipient_id));
drop policy if exists "Friends send direct messages" on public.direct_messages;
create policy "Friends send direct messages" on public.direct_messages for insert to authenticated with check (auth.uid()=sender_id and public.are_friends(sender_id,recipient_id));

-- Enable Realtime for incoming messages.
do $$ begin
 if not exists(select 1 from pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename='direct_messages') then alter publication supabase_realtime add table public.direct_messages; end if;
end $$;
