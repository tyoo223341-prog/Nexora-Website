-- Jalankan di Supabase SQL Editor.
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  username text not null default 'Pengguna',
  streak integer not null default 1,
  last_login_date date,
  created_at timestamptz not null default now()
);
alter table public.profiles enable row level security;
create policy "Users can read own profile" on public.profiles for select using (auth.uid() = id);
create policy "Users can update own profile" on public.profiles for update using (auth.uid() = id);
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles(id, username, last_login_date)
  values(new.id, coalesce(new.raw_user_meta_data->>'username', split_part(new.email,'@',1)), (now() at time zone 'Asia/Jakarta')::date)
  on conflict (id) do nothing;
  return new;
end; $$;
drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users for each row execute procedure public.handle_new_user();

-- Catatan: panggil fungsi ini setelah login dari server/edge function untuk memperbarui streak.
create or replace function public.record_daily_login()
returns table(new_streak integer, login_date date)
language plpgsql security definer set search_path = public as $$
declare
  today_jakarta date := (now() at time zone 'Asia/Jakarta')::date;
  previous_date date;
  current_streak integer;
begin
  if auth.uid() is null then raise exception 'Not authenticated'; end if;
  select last_login_date, streak into previous_date, current_streak
  from public.profiles where id = auth.uid() for update;
  if previous_date is null then current_streak := 1;
  elsif previous_date = today_jakarta then null;
  elsif previous_date = today_jakarta - 1 then current_streak := current_streak + 1;
  else current_streak := 1;
  end if;
  update public.profiles set streak=current_streak, last_login_date=today_jakarta where id=auth.uid();
  return query select current_streak, today_jakarta;
end; $$;
grant execute on function public.record_daily_login() to authenticated;