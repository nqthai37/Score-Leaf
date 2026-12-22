-- Each submission is also its durable job. A lease prevents stale workers publishing.
create table public.productive_submissions (
 id uuid primary key, owner_id uuid not null references auth.users on delete cascade,
 prompt_id text not null, version integer not null default 1, body text, audio_path text,
 status text not null default 'Queued', created_at timestamptz not null default now(),
 attempts integer not null default 0, lease uuid, lease_until timestamptz,
 transcript text, result jsonb, audio_deleted boolean not null default false
);
alter table public.productive_submissions enable row level security;
revoke all on public.productive_submissions from anon, authenticated;
grant select(id,prompt_id,version,body,audio_path,status,created_at,transcript,result,audio_deleted) on public.productive_submissions to authenticated;
create policy productive_owner on public.productive_submissions for select to authenticated using(owner_id=auth.uid());
create index productive_owner_history on public.productive_submissions(owner_id,created_at desc);
create table private.productive_usage(month date primary key, reserved numeric not null default 0);
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values('productive-audio','productive-audio',false,10485760,array['audio/webm','audio/mp4']);
create policy productive_upload on storage.objects for insert to authenticated with check (
 bucket_id='productive-audio' and (auth.jwt()->'app_metadata'->>'productive_beta')='true'
 and name ~ ('^'||auth.uid()::text||'/[0-9a-f-]{36}$'));
create policy productive_play on storage.objects for select to authenticated using (
 bucket_id='productive-audio' and split_part(name,'/',1)=auth.uid()::text);
create table private.productive_settings(singleton boolean primary key check(singleton), accepting boolean not null);
insert into private.productive_settings values(true,true);
create function public.submit_productive(p_id uuid,p_prompt text,p_body text) returns uuid
language plpgsql security definer set search_path='' as $$
declare u uuid:=auth.uid(); object_path text;
begin
 if u is null or coalesce(auth.jwt()->'app_metadata'->>'productive_beta','false')<>'true' then raise exception 'Invitation required'; end if;
 perform pg_advisory_xact_lock(hashtextextended(u::text,0));
 if exists(select from public.productive_submissions where id=p_id and owner_id=u) then return p_id; end if;
 if not (select accepting from private.productive_settings where singleton) then raise exception 'New submissions are paused'; end if;
 if p_prompt !~ '^(email|essay|opinion|question)-[1-5]$' or p_prompt is null then raise exception 'Unknown prompt'; end if;
 if p_prompt ~ '^(essay|email)' then
  if coalesce(p_body,'') !~ '[^[:space:]]' or length(p_body)>30000 or cardinality(regexp_split_to_array(trim(regexp_replace(p_body,'[[:space:]]+',' ','g')),' '))>1500 then raise exception 'Enter up to 1500 words'; end if;
 else
  object_path:=u::text||'/'||p_id::text;
  if p_body is not null or not exists(select from storage.objects where bucket_id='productive-audio' and name=object_path and created_at>now()-interval '23 hours') then raise exception 'Upload recording first'; end if;
 end if;
 if exists(select from public.productive_submissions where owner_id=u and status in ('Queued','Transcribing','Grading')) then raise exception 'One submission is already processing'; end if;
 -- Separate ledger keeps daily quota intact even after deletion.
 insert into private.productive_daily(owner_id,day,used) values(u,(now() at time zone 'UTC')::date,1)
 on conflict(owner_id,day) do update set used=private.productive_daily.used+1 where private.productive_daily.used<2;
 if not found then raise exception 'Daily limit reached'; end if;
 insert into public.productive_submissions(id,owner_id,prompt_id,body,audio_path) values(p_id,u,p_prompt,p_body,object_path);
 return p_id;
end $$;
create table private.productive_daily(owner_id uuid references auth.users on delete cascade,day date,used int,primary key(owner_id,day));
revoke all on function public.submit_productive(uuid,text,text) from public, anon, authenticated;
grant execute on function public.submit_productive(uuid,text,text) to authenticated;
create function public.claim_productive() returns setof public.productive_submissions language plpgsql security definer set search_path='' as $$
begin
 update public.productive_submissions set status='Failed',lease=null where lease_until<now() and attempts>=3 and status in ('Grading','Transcribing');
 return query
 with candidate as (select id from public.productive_submissions where status='Queued' or
 (status in ('Transcribing','Grading') and lease_until<now() and attempts<3)
 order by created_at for update skip locked limit 1)
 update public.productive_submissions s set attempts=attempts+1,lease=gen_random_uuid(),lease_until=now()+interval '10 minutes',
 status=case when audio_path is not null and transcript is null then 'Transcribing' else 'Grading' end
 from candidate c where s.id=c.id returning s.*;
end $$;
create function public.reserve_productive_cost(p_max numeric,p_cap numeric) returns boolean language plpgsql security definer set search_path='' as $$
begin
 insert into private.productive_usage(month,reserved) values(date_trunc('month',now() at time zone 'UTC')::date,p_max)
 on conflict(month) do update set reserved=private.productive_usage.reserved+p_max where private.productive_usage.reserved+p_max<=p_cap;
 return found;
end $$;
revoke all on function public.claim_productive(), public.reserve_productive_cost(numeric,numeric) from public, anon, authenticated;
grant execute on function public.claim_productive(), public.reserve_productive_cost(numeric,numeric) to service_role;
grant select, update, delete on public.productive_submissions to service_role;
create function public.delete_productive(p_id uuid) returns void language sql security definer set search_path='' as $$
 update public.productive_submissions set status='Deleting',lease=null where owner_id=auth.uid() and id=p_id
$$;
revoke all on function public.delete_productive(uuid) from public, anon, authenticated;
grant execute on function public.delete_productive(uuid) to authenticated;

-- Uploads abandoned before final submission must also expire.
create function public.productive_abandoned_audio() returns table(path text)
language sql stable security definer set search_path='' as $$
 select o.name from storage.objects o where o.bucket_id='productive-audio'
 and o.created_at<now()-interval '1 day' and not exists(
 select from public.productive_submissions s where s.audio_path=o.name) limit 50
$$;
revoke all on function public.productive_abandoned_audio() from public, anon, authenticated;
grant execute on function public.productive_abandoned_audio() to service_role;
alter table private.productive_usage enable row level security;
alter table private.productive_daily enable row level security;
alter table private.productive_settings enable row level security;
