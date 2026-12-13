-- Run only against the disposable fixture database.
\set ON_ERROR_STOP on
do $$
begin
  if has_table_privilege('authenticated','public.push_devices','SELECT')
     or has_table_privilege('anon','public.push_outbox','SELECT')
     or has_table_privilege('authenticated','public.push_deliveries','UPDATE')
     or has_function_privilege('anon','public.register_push_device(uuid,text,text,boolean,boolean,boolean)','EXECUTE')
     or has_function_privilege('authenticated','public.claim_android_push(integer)','EXECUTE') then
    raise exception 'Unexpected push privilege';
  end if;
end $$;

set role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000001',false);
select public.register_push_device('10000000-0000-4000-8000-000000000001','android','fixture-author-token',true,true,false);
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000002',false);
select public.register_push_device('10000000-0000-4000-8000-000000000002','android','fixture-recipient-token',true,true,false);
select public.register_push_device('10000000-0000-4000-8000-000000000002','android','fixture-rotated-token',true,true,false);
select public.unregister_push_device('10000000-0000-4000-8000-000000000001');
do $$
begin
  begin
    perform public.register_push_device('10000000-0000-4000-8000-000000000004','android','fixture-author-token',true,false,false);
    raise exception 'Cross-account token accepted';
  exception when unique_violation then null; end;
  begin
    perform public.register_push_device('10000000-0000-4000-8000-000000000004','android','fixture-token',false,false,false);
    raise exception 'Registration with no consent accepted';
  exception when invalid_parameter_value then null; end;
  begin
    perform token from public.push_devices;
    raise exception 'Token table readable';
  exception when insufficient_privilege then null; end;
end $$;
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000003',false);
do $$
begin
  begin
    perform public.register_push_device('10000000-0000-4000-8000-000000000003','android','fixture-inactive-token',true,false,false);
    raise exception 'Inactive account registered';
  exception when insufficient_privilege then null; end;
end $$;
reset role;
do $$
begin
  if (select count(*) from public.push_devices) <> 2
     or not exists(select 1 from public.push_devices where token = 'fixture-rotated-token')
     or exists(select 1 from public.push_devices where token = 'fixture-recipient-token') then
    raise exception 'Registration isolation or rotation failed';
  end if;
end $$;

-- Enable triggers only in this temporary database.
create trigger push_chat after insert on public.chat_messages for each row execute function public.enqueue_push_event();
create trigger push_ideas after insert on public.meeting_ideas for each row execute function public.enqueue_push_event();
create trigger push_jackpot after insert on public.meeting_events for each row execute function public.enqueue_push_event();
insert into public.chat_messages(id,user_id,message)
values ('20000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000001','private fixture text');
insert into public.meeting_ideas(id,author_id,day,title)
values ('20000000-0000-4000-8000-000000000002','00000000-0000-4000-8000-000000000001',current_date,'private fixture idea');
insert into public.meeting_events(id,event_type,day)
values ('20000000-0000-4000-8000-000000000003','jackpot',current_date);
insert into public.push_outbox(category,source_id) values ('jackpot','20000000-0000-4000-8000-000000000003') on conflict do nothing;
do $$
begin
  if (select count(*) from public.push_outbox) <> 3 then raise exception 'Outbox deduplication failed'; end if;
end $$;

set role service_role;
do $$
declare
  chat_id uuid;
  idea_id uuid;
  picked record;
  again record;
begin
  select id into chat_id from public.push_outbox where category='chat';
  select id into idea_id from public.push_outbox where category='ideas';
  if (select count(*) from public.push_recipients(chat_id)) <> 1
     or not exists(select 1 from public.push_recipients(chat_id) where token='fixture-rotated-token')
     or exists(select 1 from public.push_recipients(idea_id)) then
    raise exception 'Recipient filtering failed';
  end if;
  -- Three eligible Android deliveries: chat recipient plus two jackpot recipients.
  create temporary table initial_claims on commit drop as select * from public.claim_android_push(10);
  if (select count(*) from initial_claims) <> 3 then raise exception 'Incorrect number of claims'; end if;
  if exists(select 1 from public.claim_android_push(10)) then raise exception 'Leased delivery claimed twice'; end if;
  select * into picked from initial_claims limit 1;
  if not exists(select 1 from public.current_android_push(picked.delivery_id,picked.claim_id)) then
    raise exception 'Current recipient missing';
  end if;
  perform public.finish_android_push(picked.delivery_id,picked.claim_id,'retry',60,null);
  if not exists(select 1 from public.push_deliveries where id=picked.delivery_id and state='pending' and attempts=1) then
    raise exception 'Retry not scheduled';
  end if;
  if exists(select 1 from public.claim_android_push(10)) then raise exception 'Early retry'; end if;
  update public.push_deliveries set next_attempt_at=now()-interval '1 second' where id=picked.delivery_id;
  select * into again from public.claim_android_push(10);
  if again.delivery_id is distinct from picked.delivery_id or again.attempt<>2 or again.claim_id=picked.claim_id then
    raise exception 'Retry lease not renewed';
  end if;
  perform public.finish_android_push(picked.delivery_id,picked.claim_id,'sent',60,null);
  if not exists(select 1 from public.push_deliveries where id=picked.delivery_id and state='leased') then
    raise exception 'Stale worker changed new lease';
  end if;
  perform public.finish_android_push(again.delivery_id,again.claim_id,'sent',60,null);
  if not exists(select 1 from public.push_deliveries where id=picked.delivery_id and state='sent') then
    raise exception 'Delivery not finalized';
  end if;
end $$;
reset role;

update public.profiles set is_active=false where id='00000000-0000-4000-8000-000000000002';
update public.profiles set is_active=true where id='00000000-0000-4000-8000-000000000002';
do $$
begin
  if exists(select 1 from public.push_devices where user_id='00000000-0000-4000-8000-000000000002') then
    raise exception 'Blocked account kept registration';
  end if;
end $$;
select 'Push SQL fixture: all assertions passed' as result;

-- Separate APNs scenario, after applying push_delivery_ios.sql.
set role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000002',false);
select public.register_push_device('10000000-0000-4000-8000-000000000005','ios',repeat('ab',32),true,false,false);
reset role;
insert into public.chat_messages(user_id,message) values ('00000000-0000-4000-8000-000000000001','second fixture');
set role service_role;
do $$
declare picked record; row_data record;
begin
  select * into picked from public.claim_ios_push(1);
  if picked.delivery_id is null then raise exception 'No APNs claim'; end if;
  select * into row_data from public.current_ios_push(picked.delivery_id,picked.claim_id);
  if row_data.token is distinct from repeat('ab',32) then raise exception 'APNs token mismatch'; end if;
  perform public.finish_ios_push(picked.delivery_id,picked.claim_id,'unregistered',60,row_data.token,now()-interval '1 day');
  if not exists(select 1 from public.push_devices where token=repeat('ab',32)) then
    raise exception 'Older APNs invalidation removed current registration';
  end if;
  select * into picked from public.claim_ios_push(1);
  if picked.delivery_id is not null then
    perform public.finish_ios_push(picked.delivery_id,picked.claim_id,'unregistered',60,repeat('ab',32),now());
    if exists(select 1 from public.push_devices where token=repeat('ab',32)) then raise exception 'APNs token not removed'; end if;
  end if;
end $$;
reset role;
select 'APNs SQL fixture: assertions passed' as result;
