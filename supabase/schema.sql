-- VILTRUM · servidor social (Supabase)
-- Perfiles por dispositivo, amigos por código, chats, días de actividad para las rachas
-- y cupo diario del entrenador IA.
--
-- Cómo usarlo: Supabase › SQL Editor › New query › pega este archivo entero › Run.
-- Se puede ejecutar más de una vez: todo usa IF NOT EXISTS / OR REPLACE.

-- ─────────────────────────────────────────────────────────────────────────────
-- Perfiles
-- ─────────────────────────────────────────────────────────────────────────────

create or replace function public.gen_friend_code() returns text
language plpgsql volatile set search_path = public as $$
declare
  alphabet constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; -- sin 0/O ni 1/I
  code text;
begin
  loop
    code := '';
    for i in 1..8 loop
      code := code || substr(alphabet, 1 + floor(random() * length(alphabet))::int, 1);
    end loop;
    exit when not exists (select 1 from public.profiles p where p.friend_code = code);
  end loop;
  return code;
end $$;

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null check (char_length(btrim(display_name)) between 1 and 40),
  avatar_path text,
  friend_code text not null unique,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- El código de amigo lo pone siempre el servidor; el cliente no puede elegirlo ni cambiarlo.
create or replace function public.profiles_before_write() returns trigger
language plpgsql set search_path = public as $$
begin
  if tg_op = 'INSERT' then
    new.friend_code := public.gen_friend_code();
    new.created_at := now();
  else
    new.friend_code := old.friend_code;
    new.created_at := old.created_at;
  end if;
  new.display_name := btrim(new.display_name);
  new.updated_at := now();
  return new;
end $$;

drop trigger if exists profiles_before_write on public.profiles;
create trigger profiles_before_write before insert or update on public.profiles
  for each row execute function public.profiles_before_write();

-- ─────────────────────────────────────────────────────────────────────────────
-- Amistades (siempre mutuas; user_a < user_b para que no haya duplicados)
-- ─────────────────────────────────────────────────────────────────────────────

create table if not exists public.friendships (
  user_a uuid not null references public.profiles(id) on delete cascade,
  user_b uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_a, user_b),
  check (user_a < user_b)
);
create index if not exists friendships_user_b on public.friendships(user_b);

create or replace function public.are_friends(a uuid, b uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.friendships f
    where f.user_a = least(a, b) and f.user_b = greatest(a, b)
  );
$$;

-- ─────────────────────────────────────────────────────────────────────────────
-- Días de actividad (lo único del entrenamiento que sale del dispositivo)
-- kind = 'train' (entrenó) o 'rest' (descanso planificado: no rompe la racha)
-- ─────────────────────────────────────────────────────────────────────────────

create table if not exists public.activity_days (
  user_id uuid not null references public.profiles(id) on delete cascade,
  day date not null,
  kind text not null check (kind in ('train', 'rest')),
  updated_at timestamptz not null default now(),
  primary key (user_id, day)
);

-- ─────────────────────────────────────────────────────────────────────────────
-- Conversaciones: 'direct' (una por pareja de amigos) y 'group'
-- ─────────────────────────────────────────────────────────────────────────────

create table if not exists public.conversations (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('direct', 'group')),
  title text check (title is null or char_length(btrim(title)) between 1 and 60),
  direct_key text unique,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  last_message_at timestamptz not null default now()
);

create table if not exists public.conversation_members (
  conversation_id uuid not null references public.conversations(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  joined_at timestamptz not null default now(),
  last_read_at timestamptz not null default now(),
  primary key (conversation_id, user_id)
);
create index if not exists conversation_members_user on public.conversation_members(user_id);

create table if not exists public.messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.conversations(id) on delete cascade,
  sender_id uuid not null references public.profiles(id) on delete cascade,
  body text not null check (char_length(btrim(body)) between 1 and 2000),
  created_at timestamptz not null default now()
);
create index if not exists messages_conversation_created on public.messages(conversation_id, created_at desc);

create or replace function public.is_member(conv uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.conversation_members m
    where m.conversation_id = conv and m.user_id = auth.uid()
  );
$$;

-- Un perfil se ve si es el tuyo, el de un amigo o el de alguien de un grupo tuyo.
create or replace function public.can_see_profile(target uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select target = auth.uid()
      or public.are_friends(auth.uid(), target)
      or exists (
        select 1
        from public.conversation_members mine
        join public.conversation_members theirs on theirs.conversation_id = mine.conversation_id
        where mine.user_id = auth.uid() and theirs.user_id = target
      );
$$;

create or replace function public.messages_after_insert() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  update public.conversations set last_message_at = new.created_at where id = new.conversation_id;
  -- quien escribe ya ha leído hasta su propio mensaje
  update public.conversation_members set last_read_at = new.created_at
    where conversation_id = new.conversation_id and user_id = new.sender_id;
  return new;
end $$;

drop trigger if exists messages_after_insert on public.messages;
create trigger messages_after_insert after insert on public.messages
  for each row execute function public.messages_after_insert();

-- La hora del mensaje la pone el servidor.
create or replace function public.messages_before_insert() returns trigger
language plpgsql set search_path = public as $$
begin
  new.created_at := now();
  new.body := btrim(new.body);
  return new;
end $$;

drop trigger if exists messages_before_insert on public.messages;
create trigger messages_before_insert before insert on public.messages
  for each row execute function public.messages_before_insert();

-- ─────────────────────────────────────────────────────────────────────────────
-- Cupo diario del entrenador IA (lo usa la función «coach»)
-- ─────────────────────────────────────────────────────────────────────────────

create table if not exists public.coach_usage (
  user_id uuid not null references public.profiles(id) on delete cascade,
  day date not null,
  count int not null default 0,
  primary key (user_id, day)
);

-- ─────────────────────────────────────────────────────────────────────────────
-- Seguridad a nivel de fila
-- ─────────────────────────────────────────────────────────────────────────────

alter table public.profiles enable row level security;
alter table public.friendships enable row level security;
alter table public.activity_days enable row level security;
alter table public.conversations enable row level security;
alter table public.conversation_members enable row level security;
alter table public.messages enable row level security;
alter table public.coach_usage enable row level security; -- sin políticas: solo vía RPC

drop policy if exists "profiles: ver" on public.profiles;
create policy "profiles: ver" on public.profiles for select to authenticated
  using (public.can_see_profile(id));
drop policy if exists "profiles: crear el mío" on public.profiles;
create policy "profiles: crear el mío" on public.profiles for insert to authenticated
  with check (id = auth.uid());
drop policy if exists "profiles: editar el mío" on public.profiles;
create policy "profiles: editar el mío" on public.profiles for update to authenticated
  using (id = auth.uid()) with check (id = auth.uid());

drop policy if exists "friendships: ver las mías" on public.friendships;
create policy "friendships: ver las mías" on public.friendships for select to authenticated
  using (auth.uid() in (user_a, user_b));

drop policy if exists "activity: ver mías y de amigos" on public.activity_days;
create policy "activity: ver mías y de amigos" on public.activity_days for select to authenticated
  using (user_id = auth.uid() or public.are_friends(auth.uid(), user_id));
drop policy if exists "activity: crear las mías" on public.activity_days;
create policy "activity: crear las mías" on public.activity_days for insert to authenticated
  with check (user_id = auth.uid());
drop policy if exists "activity: cambiar las mías" on public.activity_days;
create policy "activity: cambiar las mías" on public.activity_days for update to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());
drop policy if exists "activity: borrar las mías" on public.activity_days;
create policy "activity: borrar las mías" on public.activity_days for delete to authenticated
  using (user_id = auth.uid());

drop policy if exists "conversations: ver si soy miembro" on public.conversations;
create policy "conversations: ver si soy miembro" on public.conversations for select to authenticated
  using (public.is_member(id));

drop policy if exists "members: ver los de mis chats" on public.conversation_members;
create policy "members: ver los de mis chats" on public.conversation_members for select to authenticated
  using (public.is_member(conversation_id));

drop policy if exists "messages: leer si soy miembro" on public.messages;
create policy "messages: leer si soy miembro" on public.messages for select to authenticated
  using (public.is_member(conversation_id));
drop policy if exists "messages: escribir si soy miembro" on public.messages;
create policy "messages: escribir si soy miembro" on public.messages for insert to authenticated
  with check (sender_id = auth.uid() and public.is_member(conversation_id));

-- ─────────────────────────────────────────────────────────────────────────────
-- Funciones que llama la app
-- ─────────────────────────────────────────────────────────────────────────────

create or replace function public.require_user() returns uuid
language plpgsql stable set search_path = public as $$
declare me uuid := auth.uid();
begin
  if me is null then raise exception 'Sin sesión' using errcode = '28000'; end if;
  if not exists (select 1 from public.profiles where id = me) then
    raise exception 'Primero crea tu perfil' using errcode = 'P0002';
  end if;
  return me;
end $$;

-- Crea (o devuelve) el chat directo entre dos amigos.
create or replace function public.ensure_direct(a uuid, b uuid) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  k text := least(a, b)::text || ':' || greatest(a, b)::text;
  conv uuid;
begin
  select id into conv from public.conversations where direct_key = k;
  if conv is null then
    insert into public.conversations (kind, direct_key, created_by) values ('direct', k, a)
      on conflict (direct_key) do nothing
      returning id into conv;
    if conv is null then select id into conv from public.conversations where direct_key = k; end if;
  end if;
  insert into public.conversation_members (conversation_id, user_id) values (conv, a), (conv, b)
    on conflict do nothing;
  return conv;
end $$;
revoke all on function public.ensure_direct(uuid, uuid) from public, anon, authenticated;

-- Añadir un amigo con su código. Devuelve el id del amigo.
create or replace function public.add_friend(code text) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  me uuid := public.require_user();
  friend uuid;
begin
  select id into friend from public.profiles
    where friend_code = upper(regexp_replace(coalesce(code, ''), '[^A-Za-z0-9]', '', 'g'));
  if friend is null then raise exception 'No hay ningún perfil con ese código' using errcode = 'P0002'; end if;
  if friend = me then raise exception 'Ese es tu propio código' using errcode = '22023'; end if;
  insert into public.friendships (user_a, user_b) values (least(me, friend), greatest(me, friend))
    on conflict do nothing;
  perform public.ensure_direct(me, friend);
  return friend;
end $$;

-- Quitar un amigo: se borra la amistad y el chat directo (para los dos).
create or replace function public.remove_friend(friend uuid) returns void
language plpgsql security definer set search_path = public as $$
declare me uuid := public.require_user();
begin
  delete from public.friendships where user_a = least(me, friend) and user_b = greatest(me, friend);
  delete from public.conversations where direct_key = least(me, friend)::text || ':' || greatest(me, friend)::text;
end $$;

-- Crear un grupo con amigos.
create or replace function public.create_group(title text, member_ids uuid[]) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  me uuid := public.require_user();
  conv uuid;
  m uuid;
begin
  if title is null or char_length(btrim(title)) = 0 then raise exception 'El grupo necesita un nombre' using errcode = '22023'; end if;
  if coalesce(array_length(member_ids, 1), 0) = 0 then raise exception 'Elige al menos un amigo' using errcode = '22023'; end if;
  if array_length(member_ids, 1) > 30 then raise exception 'Máximo 30 personas por grupo' using errcode = '22023'; end if;
  foreach m in array member_ids loop
    if m <> me and not public.are_friends(me, m) then
      raise exception 'Solo puedes añadir a amigos' using errcode = '42501';
    end if;
  end loop;
  insert into public.conversations (kind, title, created_by) values ('group', btrim(title), me) returning id into conv;
  insert into public.conversation_members (conversation_id, user_id)
    select conv, u from unnest(array_append(member_ids, me)) as u
    on conflict do nothing;
  return conv;
end $$;

-- Salir de un grupo (si se queda vacío, se borra).
create or replace function public.leave_group(conv uuid) returns void
language plpgsql security definer set search_path = public as $$
declare me uuid := public.require_user();
begin
  delete from public.conversation_members m
    using public.conversations c
    where m.conversation_id = conv and m.user_id = me and c.id = conv and c.kind = 'group';
  delete from public.conversations c
    where c.id = conv and c.kind = 'group'
      and not exists (select 1 from public.conversation_members m where m.conversation_id = conv);
end $$;

-- Marcar un chat como leído.
create or replace function public.mark_read(conv uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  update public.conversation_members set last_read_at = now()
    where conversation_id = conv and user_id = auth.uid();
end $$;

-- Mis amigos, con el chat directo de cada uno.
create or replace function public.my_friends()
returns table (id uuid, display_name text, avatar_path text, friend_since timestamptz, conversation_id uuid)
language sql stable security definer set search_path = public as $$
  select p.id, p.display_name, p.avatar_path, f.created_at,
         (select c.id from public.conversations c
           where c.direct_key = least(auth.uid(), p.id)::text || ':' || greatest(auth.uid(), p.id)::text)
  from public.friendships f
  join public.profiles p on p.id = case when f.user_a = auth.uid() then f.user_b else f.user_a end
  where auth.uid() in (f.user_a, f.user_b)
  order by p.display_name;
$$;

-- Mis chats, con el último mensaje y los no leídos.
create or replace function public.my_conversations()
returns table (
  id uuid, kind text, title text, last_message_at timestamptz,
  last_body text, last_sender uuid, unread int,
  other_id uuid, other_name text, other_avatar text, member_count int
)
language sql stable security definer set search_path = public as $$
  select c.id, c.kind, c.title, c.last_message_at,
         lm.body, lm.sender_id,
         (select count(*)::int from public.messages x
           where x.conversation_id = c.id and x.sender_id <> auth.uid() and x.created_at > me.last_read_at),
         o.id, o.display_name, o.avatar_path,
         (select count(*)::int from public.conversation_members y where y.conversation_id = c.id)
  from public.conversation_members me
  join public.conversations c on c.id = me.conversation_id
  left join lateral (
    select body, sender_id from public.messages x
    where x.conversation_id = c.id order by x.created_at desc limit 1
  ) lm on true
  left join lateral (
    select p.id, p.display_name, p.avatar_path
    from public.conversation_members y join public.profiles p on p.id = y.user_id
    where c.kind = 'direct' and y.conversation_id = c.id and y.user_id <> auth.uid()
    limit 1
  ) o on true
  where me.user_id = auth.uid()
  order by c.last_message_at desc;
$$;

-- Cupo del entrenador IA: suma una consulta y dice si aún queda cupo hoy.
create or replace function public.coach_take_quota(daily_limit int default 40) returns boolean
language plpgsql security definer set search_path = public as $$
declare
  me uuid := public.require_user();
  n int;
begin
  insert into public.coach_usage (user_id, day, count) values (me, current_date, 1)
    on conflict (user_id, day) do update set count = public.coach_usage.count + 1
    returning count into n;
  return n <= greatest(daily_limit, 1);
end $$;

-- Borrar mi perfil y todo lo mío del servidor (los datos de entrenamiento del iPhone no se tocan).
-- La app borra antes la foto con la API de Storage (Supabase no deja borrarla desde SQL).
create or replace function public.delete_my_account() returns void
language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid();
begin
  if me is null then raise exception 'Sin sesión' using errcode = '28000'; end if;
  delete from public.conversations where direct_key like '%' || me::text || '%';
  delete from auth.users where id = me;
end $$;

revoke all on function public.coach_take_quota(int) from public, anon;
revoke all on function public.add_friend(text) from public, anon;
revoke all on function public.remove_friend(uuid) from public, anon;
revoke all on function public.create_group(text, uuid[]) from public, anon;
revoke all on function public.leave_group(uuid) from public, anon;
revoke all on function public.mark_read(uuid) from public, anon;
revoke all on function public.my_friends() from public, anon;
revoke all on function public.my_conversations() from public, anon;
revoke all on function public.delete_my_account() from public, anon;
grant execute on function public.coach_take_quota(int) to authenticated;
grant execute on function public.add_friend(text) to authenticated;
grant execute on function public.remove_friend(uuid) to authenticated;
grant execute on function public.create_group(text, uuid[]) to authenticated;
grant execute on function public.leave_group(uuid) to authenticated;
grant execute on function public.mark_read(uuid) to authenticated;
grant execute on function public.my_friends() to authenticated;
grant execute on function public.my_conversations() to authenticated;
grant execute on function public.delete_my_account() to authenticated;

-- ─────────────────────────────────────────────────────────────────────────────
-- Fotos de perfil: bucket público «avatars», cada uno escribe solo en su carpeta
-- ─────────────────────────────────────────────────────────────────────────────

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
  values ('avatars', 'avatars', true, 2097152, array['image/jpeg', 'image/png', 'image/webp'])
  on conflict (id) do update set public = true, file_size_limit = 2097152,
    allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp'];

-- Leer las propias: la API de Storage la necesita para listar y borrar (la vista pública va por URL).
drop policy if exists "avatars: ver las mías" on storage.objects;
create policy "avatars: ver las mías" on storage.objects for select to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);
drop policy if exists "avatars: subir la mía" on storage.objects;
create policy "avatars: subir la mía" on storage.objects for insert to authenticated
  with check (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);
drop policy if exists "avatars: cambiar la mía" on storage.objects;
create policy "avatars: cambiar la mía" on storage.objects for update to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);
drop policy if exists "avatars: borrar la mía" on storage.objects;
create policy "avatars: borrar la mía" on storage.objects for delete to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);

-- ─────────────────────────────────────────────────────────────────────────────
-- Conector de la app de Claude (opcional: solo si lo activas en VILTRUM)
-- training_snapshots: resumen de tus entrenamientos que sube la app (sin rutas GPS ni fotos)
-- coach_commands: cambios que pide Claude; la app los aplica en el dispositivo
-- mcp_tokens: enlaces personales del conector (solo se guarda el hash)
-- ─────────────────────────────────────────────────────────────────────────────

create table if not exists public.training_snapshots (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  data jsonb not null,
  updated_at timestamptz not null default now()
);

create table if not exists public.coach_commands (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  source text not null default 'claude' check (source in ('claude')),
  action text not null check (char_length(action) <= 40),
  args jsonb not null default '{}'::jsonb,
  status text not null default 'pending' check (status in ('pending', 'applied', 'failed')),
  result text check (result is null or char_length(result) <= 2000),
  created_at timestamptz not null default now(),
  applied_at timestamptz
);
create index if not exists coach_commands_user_status on public.coach_commands(user_id, status, created_at);

create table if not exists public.mcp_tokens (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  token_hash text not null unique,
  created_at timestamptz not null default now(),
  last_used_at timestamptz
);

alter table public.training_snapshots enable row level security;
alter table public.coach_commands enable row level security;
alter table public.mcp_tokens enable row level security;

drop policy if exists "snapshots: los míos" on public.training_snapshots;
create policy "snapshots: los míos" on public.training_snapshots for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

-- Los cambios solo los crea la función «mcp» (con la clave de servicio); la app los lee y marca como hechos.
drop policy if exists "commands: ver los míos" on public.coach_commands;
create policy "commands: ver los míos" on public.coach_commands for select to authenticated
  using (user_id = auth.uid());
drop policy if exists "commands: marcar los míos" on public.coach_commands;
create policy "commands: marcar los míos" on public.coach_commands for update to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

drop policy if exists "mcp tokens: ver los míos" on public.mcp_tokens;
create policy "mcp tokens: ver los míos" on public.mcp_tokens for select to authenticated
  using (user_id = auth.uid());
drop policy if exists "mcp tokens: borrar los míos" on public.mcp_tokens;
create policy "mcp tokens: borrar los míos" on public.mcp_tokens for delete to authenticated
  using (user_id = auth.uid());

-- Al marcar un cambio, solo se pueden tocar estado, resultado y hora (no la acción ni sus datos).
create or replace function public.coach_commands_guard() returns trigger
language plpgsql set search_path = public as $$
begin
  if current_user in ('authenticated', 'anon') then
    new.id := old.id; new.user_id := old.user_id; new.source := old.source;
    new.action := old.action; new.args := old.args; new.created_at := old.created_at;
  end if;
  return new;
end $$;
drop trigger if exists coach_commands_guard on public.coach_commands;
create trigger coach_commands_guard before update on public.coach_commands
  for each row execute function public.coach_commands_guard();

-- Crea un enlace nuevo para el conector (borra los anteriores) y lo devuelve una sola vez.
create or replace function public.create_mcp_token() returns text
language plpgsql security definer set search_path = public as $$
declare
  me uuid := public.require_user();
  token text := replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', '');
begin
  delete from public.mcp_tokens where user_id = me;
  insert into public.mcp_tokens (user_id, token_hash) values (me, encode(sha256(convert_to(token, 'UTF8')), 'hex'));
  return token;
end $$;
revoke all on function public.create_mcp_token() from public, anon;
grant execute on function public.create_mcp_token() to authenticated;

-- ─────────────────────────────────────────────────────────────────────────────
-- Tiempo real para los mensajes nuevos y los cambios pedidos desde Claude
-- ─────────────────────────────────────────────────────────────────────────────

do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'messages'
  ) then
    alter publication supabase_realtime add table public.messages;
  end if;
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'coach_commands'
  ) then
    alter publication supabase_realtime add table public.coach_commands;
  end if;
end $$;
