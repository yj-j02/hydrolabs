-- Overload 전역 운동시간 랭킹 테이블 생성 SQL (Supabase SQL Editor에서 1회 실행)
create table if not exists public.overload_leaderboard (
  player_id text primary key,
  nickname text not null check (char_length(trim(nickname)) between 1 and 24),
  total_seconds integer not null default 0 check (total_seconds >= 0 and total_seconds <= 36000000),
  today_seconds integer not null default 0 check (today_seconds >= 0 and today_seconds <= 86400),
  last_exercise text,
  working_out boolean not null default false,
  updated_at timestamptz not null default now()
);

alter table public.overload_leaderboard enable row level security;

create policy "overload_leaderboard_select"
  on public.overload_leaderboard for select
  using (true);

create policy "overload_leaderboard_insert"
  on public.overload_leaderboard for insert
  with check (true);

create policy "overload_leaderboard_update"
  on public.overload_leaderboard for update
  using (true)
  with check (true);

grant usage on schema public to anon, authenticated;
grant select, insert, update on public.overload_leaderboard to anon, authenticated;

notify pgrst, 'reload schema';


-- (선택) 실시간 채팅 기록 저장용. 실행하지 않아도 채팅은 되지만, 새로 들어온 사람은 이전 메시지를 못 봐요.
create table if not exists public.overload_chat (
  id bigint generated always as identity primary key,
  player_id text not null,
  nickname text not null check (char_length(trim(nickname)) between 1 and 24),
  body text not null check (char_length(trim(body)) between 1 and 200),
  created_at timestamptz not null default now()
);
alter table public.overload_chat enable row level security;
create policy "overload_chat_select" on public.overload_chat for select using (created_at > now() - interval '3 days');
create policy "overload_chat_insert" on public.overload_chat for insert with check (true);
grant select, insert on public.overload_chat to anon, authenticated;
notify pgrst, 'reload schema';
