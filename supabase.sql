-- СОЗВУЧИЕ: схема базы данных для Supabase.
-- Откройте Supabase → SQL Editor → New query, вставьте весь файл и нажмите Run.
create extension if not exists pgcrypto;

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  name text not null check (char_length(name) between 2 and 80),
  city text not null check (char_length(city) between 2 and 80),
  instrument text not null,
  education text,
  school text,
  experience text,
  genre text,
  goal text,
  bio text check (char_length(coalesce(bio,'')) <= 1200),
  links text,
  is_open boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table if not exists public.favorites (
  user_id uuid not null references auth.users(id) on delete cascade,
  profile_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key(user_id, profile_id),
  check (user_id <> profile_id)
);
create table if not exists public.conversations (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table if not exists public.conversation_members (
  conversation_id uuid not null references public.conversations(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  joined_at timestamptz not null default now(),
  primary key(conversation_id,user_id)
);
create table if not exists public.messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.conversations(id) on delete cascade,
  sender_id uuid not null references auth.users(id) on delete cascade,
  body text not null check (char_length(body) between 1 and 4000),
  created_at timestamptz not null default now()
);
create index if not exists messages_conversation_created_idx on public.messages(conversation_id,created_at);
create table if not exists public.events (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  title text not null check (char_length(title) between 2 and 120),
  kind text not null default 'Другое',
  starts_at timestamptz not null,
  city text not null,
  place text,
  description text check (char_length(coalesce(description,'')) <= 1200),
  created_at timestamptz not null default now()
);
create table if not exists public.reports (
  id uuid primary key default gen_random_uuid(),
  reporter_id uuid not null references auth.users(id) on delete cascade,
  reported_profile_id uuid references public.profiles(id) on delete cascade,
  reason text not null check (char_length(reason) between 5 and 1000),
  created_at timestamptz not null default now()
);

alter table public.profiles enable row level security;
alter table public.favorites enable row level security;
alter table public.conversations enable row level security;
alter table public.conversation_members enable row level security;
alter table public.messages enable row level security;
alter table public.events enable row level security;
alter table public.reports enable row level security;

-- Анкеты видны сообществу, но редактировать можно только собственную.
drop policy if exists "Profiles visible" on public.profiles;
create policy "Profiles visible" on public.profiles for select to authenticated using (is_open = true or id = auth.uid());
drop policy if exists "Create own profile" on public.profiles;
create policy "Create own profile" on public.profiles for insert to authenticated with check (id = auth.uid());
drop policy if exists "Update own profile" on public.profiles;
create policy "Update own profile" on public.profiles for update to authenticated using (id = auth.uid()) with check (id = auth.uid());
drop policy if exists "Delete own profile" on public.profiles;
create policy "Delete own profile" on public.profiles for delete to authenticated using (id = auth.uid());

drop policy if exists "Read own favorites" on public.favorites;
create policy "Read own favorites" on public.favorites for select to authenticated using (user_id = auth.uid());
drop policy if exists "Add own favorites" on public.favorites;
create policy "Add own favorites" on public.favorites for insert to authenticated with check (user_id = auth.uid());
drop policy if exists "Remove own favorites" on public.favorites;
create policy "Remove own favorites" on public.favorites for delete to authenticated using (user_id = auth.uid());

-- SECURITY DEFINER helper avoids recursive RLS checks on conversation_members.
create or replace function public.is_conversation_member(target_conversation uuid)
returns boolean language sql stable security definer set search_path = public
as $$
  select exists(
    select 1 from public.conversation_members m
    where m.conversation_id=target_conversation and m.user_id=auth.uid()
  );
$$;
revoke all on function public.is_conversation_member(uuid) from public;
grant execute on function public.is_conversation_member(uuid) to authenticated;

drop policy if exists "Members read conversations" on public.conversations;
create policy "Members read conversations" on public.conversations for select to authenticated using (public.is_conversation_member(id));
drop policy if exists "Members read membership" on public.conversation_members;
create policy "Members read membership" on public.conversation_members for select to authenticated using (user_id=auth.uid() or public.is_conversation_member(conversation_id));
drop policy if exists "Members read messages" on public.messages;
create policy "Members read messages" on public.messages for select to authenticated using (public.is_conversation_member(conversation_id));
drop policy if exists "Members send messages" on public.messages;
create policy "Members send messages" on public.messages for insert to authenticated with check (sender_id=auth.uid() and public.is_conversation_member(conversation_id));
drop policy if exists "Read events" on public.events;
create policy "Read events" on public.events for select to authenticated using (true);
drop policy if exists "Create own events" on public.events;
create policy "Create own events" on public.events for insert to authenticated with check (user_id=auth.uid());
drop policy if exists "Update own events" on public.events;
create policy "Update own events" on public.events for update to authenticated using (user_id=auth.uid()) with check (user_id=auth.uid());
drop policy if exists "Delete own events" on public.events;
create policy "Delete own events" on public.events for delete to authenticated using (user_id=auth.uid());
drop policy if exists "Submit reports" on public.reports;
create policy "Submit reports" on public.reports for insert to authenticated with check (reporter_id=auth.uid());

-- RPC безопасно создаёт диалог и добавляет обоих участников.
create or replace function public.start_conversation(other_user_id uuid)
returns uuid language plpgsql security definer set search_path = public
as $$
declare new_id uuid;
begin
  if auth.uid() is null then raise exception 'Необходимо войти в аккаунт'; end if;
  if other_user_id = auth.uid() then raise exception 'Нельзя создать диалог с самим собой'; end if;
  if not exists(select 1 from public.profiles where id=other_user_id and is_open=true) then raise exception 'Анкета недоступна'; end if;
  select c.id into new_id
  from public.conversations c
  join public.conversation_members a on a.conversation_id=c.id and a.user_id=auth.uid()
  join public.conversation_members b on b.conversation_id=c.id and b.user_id=other_user_id
  where (select count(*) from public.conversation_members x where x.conversation_id=c.id)=2
  limit 1;
  if new_id is not null then return new_id; end if;
  insert into public.conversations default values returning id into new_id;
  insert into public.conversation_members(conversation_id,user_id) values(new_id,auth.uid()),(new_id,other_user_id);
  return new_id;
end; $$;
revoke all on function public.start_conversation(uuid) from public;
grant execute on function public.start_conversation(uuid) to authenticated;

-- Для отображения имён участников диалога авторизованным пользователям:
-- политики profiles уже дают доступ к открытым анкетам.

-- Явные SQL-права для клиентской роли. RLS выше продолжает ограничивать строки.
grant usage on schema public to authenticated;
grant select, insert, update, delete on public.profiles to authenticated;
grant select, insert, delete on public.favorites to authenticated;
grant select on public.conversations to authenticated;
grant select on public.conversation_members to authenticated;
grant select, insert on public.messages to authenticated;
grant select, insert, update, delete on public.events to authenticated;
grant insert on public.reports to authenticated;
