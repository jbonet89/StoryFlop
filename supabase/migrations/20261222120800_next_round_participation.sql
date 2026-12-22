create or replace function public.set_my_participation_mode(
  p_room_id uuid,
  p_mode text,
  p_round_id uuid default null
) returns table(
  member_id uuid,
  round_id uuid,
  default_participation_mode text,
  participation_mode text,
  has_voted boolean,
  voted_at timestamptz
)
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_member public.room_members;
  v_participation public.round_participation;
begin
  if auth.uid() is null then raise exception 'AUTH_REQUIRED'; end if;
  if p_mode is null or p_mode not in ('voter', 'observer') then
    raise exception 'PARTICIPATION_MODE_INVALID';
  end if;

  -- Only the room preference changes. Starting or restarting a round copies it.
  update public.room_members m
  set default_participation_mode = p_mode
  where m.room_id = p_room_id and m.user_id = auth.uid() and not m.is_kicked
  returning m.* into v_member;
  if v_member.id is null then raise exception 'NOT_A_ROOM_MEMBER'; end if;

  select rp.* into v_participation
  from public.round_participation rp
  join public.rounds r on r.id = rp.round_id
  where r.room_id = p_room_id and r.status in ('voting', 'revealed')
    and rp.member_id = v_member.id
  order by r.created_at desc
  limit 1;

  if v_participation.round_id is not null then
    return query select v_member.id, v_participation.round_id, p_mode,
      v_participation.participation_mode, v_participation.has_voted, v_participation.voted_at;
  else
    return query select v_member.id, null::uuid, p_mode, p_mode, false, null::timestamptz;
  end if;
end;
$$;

comment on function public.set_my_participation_mode(uuid,text,uuid) is
  'Sets the authenticated member preference for future rounds, preserving existing participation and votes.';
