-- Validate the actual round snapshot so zero-voter starts and restarts roll back atomically.
create or replace function public.start_round(p_task_id uuid) returns uuid
language plpgsql security definer set search_path=pg_catalog,public as $$
declare v_task public.tasks; v_id uuid; v_no int;
begin
  select * into v_task from public.tasks where id=p_task_id for update;
  if v_task.id is null then raise exception 'La tarea no existe'; end if;
  perform 1 from public.rooms where id=v_task.room_id and status='open' for update;
  if not public.is_room_facilitator(v_task.room_id) then raise exception 'FACILITATOR_ONLY'; end if;
  if exists(select 1 from public.rounds where room_id=v_task.room_id and status in ('voting','revealed')) then raise exception 'Ya existe una ronda activa'; end if;
  if v_task.status='completed' then raise exception 'La tarea ya está finalizada'; end if;
  select coalesce(max(round_number),0)+1 into v_no from public.rounds where task_id=p_task_id;
  insert into public.rounds(room_id,task_id,round_number) values(v_task.room_id,p_task_id,v_no) returning id into v_id;
  insert into public.round_participation(room_id,round_id,member_id,participation_mode,has_voted,voted_at)
  select v_task.room_id,v_id,m.id,m.default_participation_mode,false,null
  from public.room_members m where m.room_id=v_task.room_id and not m.is_kicked;
  if not exists (select 1 from public.round_participation where round_id=v_id and participation_mode='voter') then
    raise exception 'NO_ELIGIBLE_VOTERS';
  end if;
  update public.tasks set status='voting' where id=p_task_id;
  return v_id;
end $$;

create or replace function public.restart_round(p_round_id uuid) returns uuid
language plpgsql security definer set search_path=pg_catalog,public as $$
declare v_round public.rounds; v_id uuid;
begin
  select * into v_round from public.rounds where id=p_round_id for update;
  if v_round.id is null then raise exception 'La ronda no existe'; end if;
  if not public.is_room_facilitator(v_round.room_id) then raise exception 'FACILITATOR_ONLY'; end if;
  if v_round.status<>'revealed' then raise exception 'Revela primero la ronda'; end if;
  update public.rounds set status='closed' where id=p_round_id;
  insert into public.rounds(room_id,task_id,round_number)
  values(v_round.room_id,v_round.task_id,v_round.round_number+1) returning id into v_id;
  insert into public.round_participation(room_id,round_id,member_id,participation_mode,has_voted,voted_at)
  select v_round.room_id,v_id,m.id,m.default_participation_mode,false,null
  from public.room_members m where m.room_id=v_round.room_id and not m.is_kicked;
  if not exists (select 1 from public.round_participation where round_id=v_id and participation_mode='voter') then
    raise exception 'NO_ELIGIBLE_VOTERS';
  end if;
  update public.tasks set status='voting' where id=v_round.task_id;
  return v_id;
end $$;
