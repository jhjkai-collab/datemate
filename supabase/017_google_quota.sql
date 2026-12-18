-- 017: 구글 평점 1순위 추천의 "횟수 제한" (이미 서버에 적용돼 있어요. 기록용으로 저장해 둔 파일이에요)
--
-- 왜 필요해요?
--   구글 Places API는 많이 부르면 돈이 나와요. 그래서 우리가 정한 상한을 넘지 않게 DB가 세어 줘요.
--   - 앱 전체: 한 달 900번 (구글 요금 달력이 미국 서부 시간 기준이라 그 기준으로 달을 나눠요)
--   - 한 사람: 하루 20번 (한국 시간 기준)
--   넘으면 서버 함수(google-rank)가 구글을 부르지 않고, 앱은 카카오 순서 그대로 보여 줘요.
--   'blocked' 줄의 count가 0보다 크면 = 이번 달 900번을 넘겨서 막힌 적이 있다는 뜻 → 현준에게 알려 주기.

create table if not exists google_usage (
  bucket text not null,          -- 'all'(한 달 전체) / 'day'(하루 전체) / 'u:사용자id'(한 사람) / 'blocked'(막힌 횟수)
  window_start timestamptz not null, -- 이 칸이 세는 기간의 시작 시각
  count int not null default 0,
  primary key (bucket, window_start)
);
alter table google_usage enable row level security; -- 정책이 없으니 앱(anon)에서는 아무도 못 읽고 못 써요

create or replace function public.google_quota_take(p_uid uuid)
 returns text
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
declare
  month_start timestamptz := date_trunc('month', now() at time zone 'America/Los_Angeles') at time zone 'America/Los_Angeles';
  day_start   timestamptz := date_trunc('day',   now() at time zone 'Asia/Seoul')          at time zone 'Asia/Seoul';
  n int;
begin
  if p_uid is null then return 'no_user'; end if;

  insert into google_usage (bucket, window_start, count) values ('u:' || p_uid, day_start, 1)
    on conflict (bucket, window_start) do update set count = google_usage.count + 1
    where google_usage.count < 20
    returning count into n;
  if n is null then return 'user_limit'; end if;

  n := null;
  insert into google_usage (bucket, window_start, count) values ('all', month_start, 1)
    on conflict (bucket, window_start) do update set count = google_usage.count + 1
    where google_usage.count < 900
    returning count into n;
  if n is null then
    insert into google_usage (bucket, window_start, count) values ('blocked', month_start, 1)
      on conflict (bucket, window_start) do update set count = google_usage.count + 1;
    return 'month_limit';
  end if;

  insert into google_usage (bucket, window_start, count) values ('day', day_start, 1)
    on conflict (bucket, window_start) do update set count = google_usage.count + 1;

  if random() < 0.02 then
    delete from google_usage where bucket like 'u:%' and window_start < now() - interval '3 days';
  end if;
  return 'ok';
end $function$;

-- 서버 함수(서버 전용 키)만 부를 수 있게: 앱에서 직접 불러 횟수를 조작하지 못하게 막아요.
revoke all on function public.google_quota_take(uuid) from public, anon, authenticated;
