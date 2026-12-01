
create type public.app_role as enum ('admin', 'bdr');
create type public.lead_status as enum ('new','contacted','callback','interested','meeting_booked','not_interested','voicemail','lost','dnc');
create type public.call_disposition as enum ('meeting_booked','lead_lost','dnc','voicemail','not_interested','callback_requested');
create type public.agent_status as enum ('offline','available','on_break','on_call');

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null default '',
  email text not null default '',
  title text not null default '',
  status public.agent_status not null default 'offline',
  status_since timestamptz not null default now(),
  created_at timestamptz not null default now()
);
grant select, insert, update on public.profiles to authenticated;
grant all on public.profiles to service_role;
alter table public.profiles enable row level security;

create table public.user_roles (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users(id) on delete cascade not null,
  role public.app_role not null,
  unique (user_id, role)
);
grant select on public.user_roles to authenticated;
grant all on public.user_roles to service_role;
alter table public.user_roles enable row level security;

create or replace function public.has_role(_user_id uuid, _role public.app_role)
returns boolean language sql stable security definer set search_path = public
as $$ select exists (select 1 from public.user_roles where user_id = _user_id and role = _role) $$;

create policy "read profiles" on public.profiles for select to authenticated using (true);
create policy "update own profile" on public.profiles for update to authenticated using (id = auth.uid() or public.has_role(auth.uid(),'admin'));
create policy "read own roles" on public.user_roles for select to authenticated using (user_id = auth.uid() or public.has_role(auth.uid(),'admin'));

create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public
as $$
begin
  insert into public.profiles (id, full_name, email, title)
  values (new.id, coalesce(new.raw_user_meta_data->>'full_name', split_part(new.email,'@',1)), new.email, coalesce(new.raw_user_meta_data->>'title','Sales Executive'));
  insert into public.user_roles (user_id, role) values (new.id, 'bdr');
  return new;
end; $$;
create trigger on_auth_user_created after insert on auth.users for each row execute function public.handle_new_user();

create table public.shifts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  clock_in timestamptz not null default now(),
  clock_out timestamptz,
  created_at timestamptz not null default now()
);
grant select, insert, update on public.shifts to authenticated;
grant all on public.shifts to service_role;
alter table public.shifts enable row level security;
create policy "own shifts" on public.shifts for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "admin read shifts" on public.shifts for select to authenticated using (public.has_role(auth.uid(),'admin'));

create table public.breaks (
  id uuid primary key default gen_random_uuid(),
  shift_id uuid not null references public.shifts(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  kind text not null check (kind in ('lunch','rest')),
  started_at timestamptz not null default now(),
  ended_at timestamptz
);
grant select, insert, update on public.breaks to authenticated;
grant all on public.breaks to service_role;
alter table public.breaks enable row level security;
create policy "own breaks" on public.breaks for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "admin read breaks" on public.breaks for select to authenticated using (public.has_role(auth.uid(),'admin'));

create table public.campaigns (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  description text not null default '',
  status text not null default 'active' check (status in ('active','paused','completed')),
  created_at timestamptz not null default now()
);
grant select, insert, update, delete on public.campaigns to authenticated;
grant all on public.campaigns to service_role;
alter table public.campaigns enable row level security;
create policy "read campaigns" on public.campaigns for select to authenticated using (true);
create policy "admin manage campaigns" on public.campaigns for all to authenticated using (public.has_role(auth.uid(),'admin')) with check (public.has_role(auth.uid(),'admin'));

create table public.leads (
  id uuid primary key default gen_random_uuid(),
  campaign_id uuid not null references public.campaigns(id) on delete cascade,
  assigned_to uuid references public.profiles(id) on delete set null,
  first_name text not null default '',
  last_name text not null default '',
  job_title text not null default '',
  linkedin_url text not null default '',
  company text not null default '',
  phone text not null default '',
  email text not null default '',
  status public.lead_status not null default 'new',
  is_dnc boolean not null default false,
  notes text not null default '',
  last_called_at timestamptz,
  callback_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index leads_assigned_idx on public.leads(assigned_to);
create index leads_campaign_idx on public.leads(campaign_id);
grant select, insert, update, delete on public.leads to authenticated;
grant all on public.leads to service_role;
alter table public.leads enable row level security;
create policy "admin manage leads" on public.leads for all to authenticated using (public.has_role(auth.uid(),'admin')) with check (public.has_role(auth.uid(),'admin'));
create policy "bdr read own leads" on public.leads for select to authenticated using (assigned_to = auth.uid());
create policy "bdr update own leads" on public.leads for update to authenticated using (assigned_to = auth.uid()) with check (assigned_to = auth.uid());

create or replace function public.guard_lead_update()
returns trigger language plpgsql security definer set search_path = public
as $$
begin
  new.updated_at := now();
  if auth.uid() is not null and not public.has_role(auth.uid(),'admin') then
    if new.assigned_to is distinct from old.assigned_to or new.campaign_id is distinct from old.campaign_id then
      raise exception 'Only admins can reassign leads';
    end if;
  end if;
  return new;
end; $$;
create trigger leads_guard before update on public.leads for each row execute function public.guard_lead_update();

create table public.calls (
  id uuid primary key default gen_random_uuid(),
  lead_id uuid not null references public.leads(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  campaign_id uuid references public.campaigns(id) on delete set null,
  phone text not null default '',
  status text not null default 'active' check (status in ('active','wrap_up','completed')),
  connected boolean not null default false,
  started_at timestamptz not null default now(),
  connected_at timestamptz,
  ended_at timestamptz,
  talk_seconds integer not null default 0,
  disposition public.call_disposition,
  notes text not null default '',
  dnc_override boolean not null default false,
  recording_seconds integer not null default 0,
  supervisor_id uuid references public.profiles(id) on delete set null,
  supervisor_mode text check (supervisor_mode in ('listen','whisper','barge')),
  created_at timestamptz not null default now()
);
create index calls_user_idx on public.calls(user_id, started_at desc);
grant select, insert, update on public.calls to authenticated;
grant all on public.calls to service_role;
alter table public.calls enable row level security;
create policy "own calls read" on public.calls for select to authenticated using (user_id = auth.uid() or public.has_role(auth.uid(),'admin'));
create policy "own calls insert" on public.calls for insert to authenticated with check (user_id = auth.uid());
create policy "own calls update" on public.calls for update to authenticated using (user_id = auth.uid() or public.has_role(auth.uid(),'admin'));

create or replace function public.guard_call_insert()
returns trigger language plpgsql security definer set search_path = public
as $$
declare l public.leads;
begin
  select * into l from public.leads where id = new.lead_id;
  if l.id is null then raise exception 'Lead not found'; end if;
  if btrim(l.first_name) = '' or btrim(l.last_name) = '' or btrim(l.job_title) = '' or btrim(l.linkedin_url) = '' then
    raise exception 'Prospect First Name, Last Name, Job Title and LinkedIn URL are required before calling';
  end if;
  if l.is_dnc and not new.dnc_override then
    raise exception 'This lead is on the Do Not Call list';
  end if;
  if exists (select 1 from public.calls where user_id = new.user_id and status in ('active','wrap_up')) then
    raise exception 'Finish your current call and log its disposition first';
  end if;
  new.campaign_id := l.campaign_id;
  return new;
end; $$;
create trigger calls_guard before insert on public.calls for each row execute function public.guard_call_insert();
