-- NEXORA Discord-style server inbox invitations
-- Safe migration: does not drop existing tables or user data. Run once in Supabase SQL Editor.

create table if not exists public.server_invites (
  id uuid primary key default gen_random_uuid(),
  server_id uuid not null references public.private_servers(id) on delete cascade,
  inviter_id uuid not null references public.profiles(id) on delete cascade,
  invited_user_id uuid not null references public.profiles(id) on delete cascade,
  status text not null default 'pending' check (status in ('pending','accepted','declined')),
  created_at timestamptz not null default now(),
  constraint server_invites_not_self check (inviter_id <> invited_user_id),
  constraint server_invites_unique_user_server unique(server_id, invited_user_id)
);
create index if not exists server_invites_inbox_idx on public.server_invites(invited_user_id,status,created_at desc);
alter table public.server_invites enable row level security;
grant select on public.server_invites to authenticated;
drop policy if exists "Users view their server invites" on public.server_invites;
create policy "Users view their server invites" on public.server_invites for select to authenticated
  using (auth.uid()=invited_user_id or auth.uid()=inviter_id);

create or replace function public.send_private_server_invite(server_id_input uuid, username_input text)
returns uuid language plpgsql security definer set search_path=public as $$
declare target_user uuid; target_owner uuid; invite_id uuid;
begin
  if auth.uid() is null then raise exception 'Not authenticated'; end if;
  select owner_id into target_owner from public.private_servers where id=server_id_input;
  if target_owner is null then raise exception 'Server tidak ditemukan'; end if;
  if target_owner <> auth.uid() then raise exception 'Hanya owner server yang bisa mengirim undangan'; end if;
  select id into target_user from public.profiles where lower(username)=lower(trim(username_input)) limit 1;
  if target_user is null then raise exception 'Username tidak ditemukan'; end if;
  if target_user=auth.uid() then raise exception 'Kamu tidak bisa mengundang diri sendiri'; end if;
  if exists(select 1 from public.private_server_members where server_id=server_id_input and user_id=target_user) then raise exception 'Pengguna sudah menjadi anggota server'; end if;
  insert into public.server_invites(server_id,inviter_id,invited_user_id,status)
  values(server_id_input,auth.uid(),target_user,'pending')
  on conflict(server_id,invited_user_id) do update set inviter_id=excluded.inviter_id,status='pending',created_at=now()
  returning id into invite_id;
  return invite_id;
end; $$;
grant execute on function public.send_private_server_invite(uuid,text) to authenticated;

create or replace function public.accept_private_server_invite(invite_id_input uuid)
returns uuid language plpgsql security definer set search_path=public as $$
declare target_server uuid;
begin
  if auth.uid() is null then raise exception 'Not authenticated'; end if;
  select server_id into target_server from public.server_invites where id=invite_id_input and invited_user_id=auth.uid() and status='pending' for update;
  if target_server is null then raise exception 'Undangan tidak ditemukan atau sudah diproses'; end if;
  insert into public.private_server_members(server_id,user_id,role) values(target_server,auth.uid(),'member') on conflict do nothing;
  update public.server_invites set status='accepted' where id=invite_id_input;
  return target_server;
end; $$;
grant execute on function public.accept_private_server_invite(uuid) to authenticated;

create or replace function public.decline_private_server_invite(invite_id_input uuid)
returns void language plpgsql security definer set search_path=public as $$
begin
  if auth.uid() is null then raise exception 'Not authenticated'; end if;
  update public.server_invites set status='declined' where id=invite_id_input and invited_user_id=auth.uid() and status='pending';
  if not found then raise exception 'Undangan tidak ditemukan atau sudah diproses'; end if;
end; $$;
grant execute on function public.decline_private_server_invite(uuid) to authenticated;

-- Let an invite recipient read the invited server's display name before accepting.
drop policy if exists "Invitees view invited server details" on public.private_servers;
create policy "Invitees view invited server details" on public.private_servers for select to authenticated
  using (exists(select 1 from public.server_invites i where i.server_id=private_servers.id and i.invited_user_id=auth.uid() and i.status='pending'));
