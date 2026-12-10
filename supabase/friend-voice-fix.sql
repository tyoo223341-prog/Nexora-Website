-- NEXORA FIX: friend-request duplicates + WebRTC voice signaling support.
-- Safe to run repeatedly. Does not delete existing users, friends, messages or rooms.

create or replace function public.send_friend_request(target_user_id uuid)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  me uuid := auth.uid();
  existing public.friend_requests%rowtype;
begin
  if me is null then raise exception 'Not authenticated'; end if;
  if target_user_id is null or target_user_id = me then
    raise exception 'Username tidak valid.';
  end if;
  if not exists(select 1 from public.profiles where id=target_user_id) then
    raise exception 'Pengguna tidak ditemukan.';
  end if;

  select * into existing
  from public.friend_requests
  where (sender_id=me and receiver_id=target_user_id)
     or (sender_id=target_user_id and receiver_id=me)
  order by case when status='accepted' then 0 when status='pending' then 1 else 2 end
  limit 1
  for update;

  if found then
    if existing.status='accepted' then
      return 'Kalian sudah berteman.';
    elsif existing.status='pending' then
      if existing.receiver_id=me then
        return 'Orang ini sudah mengirim permintaan. Cek Permintaan masuk.';
      end if;
      return 'Permintaan pertemanan sudah pernah dikirim.';
    else
      update public.friend_requests
      set sender_id=me, receiver_id=target_user_id, status='pending', updated_at=now()
      where id=existing.id;
      return 'Permintaan pertemanan terkirim.';
    end if;
  end if;

  insert into public.friend_requests(sender_id,receiver_id,status)
  values(me,target_user_id,'pending')
  on conflict(sender_id,receiver_id) do update
    set status='pending', updated_at=now()
    where public.friend_requests.status='declined';

  if not exists(select 1 from public.friend_requests
                where sender_id=me and receiver_id=target_user_id and status='pending') then
    return 'Permintaan pertemanan sudah ada.';
  end if;
  return 'Permintaan pertemanan terkirim.';
end;
$$;
grant execute on function public.send_friend_request(uuid) to authenticated;

-- Realtime publication is needed for the client-to-client signaling channel
-- only if project Realtime is enabled. Voice signaling itself uses Supabase
-- Realtime Broadcast; no new table is required.
