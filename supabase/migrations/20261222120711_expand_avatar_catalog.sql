create or replace function public.is_valid_avatar_key(p_avatar_key text)
returns boolean
language sql immutable
set search_path=pg_catalog,public as $$
  select p_avatar_key = any(array[
    '🦊','🐼','🐙','🦁','🐸','🦄','🐧','🐨',
    '🐶','🐱','🦋','🐷','🦩','🦆','🦅','🦤',
    '🦥','🦔','🦘','🐰','🦈','🫍','🐬','🐋','🐌',
    '🦉','🦑','🪼','🦐','🦖','🦕','🐘','🦒',
    '🦓','🐢','🐊','🦦','🦝','🦜'
  ]::text[])
$$;
