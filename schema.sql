-- =====================================================================
-- Attendance system schema (Supabase / PostgreSQL)
-- Run this once in Supabase SQL Editor.
-- =====================================================================
create extension if not exists pg_trgm;

create table departments (
  id   uuid primary key default gen_random_uuid(),
  name text not null unique
);

-- One row per login user. id = auth.users.id
create table profiles (
  id            uuid primary key references auth.users(id) on delete cascade,
  full_name     text not null,
  role          text not null check (role in ('super_admin','admin','dept_manager','supervisor')),
  department_id uuid references departments(id),
  is_active     boolean not null default true,
  valid_from    timestamptz,   -- login access start (null = no start limit)
  valid_until   timestamptz    -- login access end   (null = no end limit)
);

create table supervisors (
  id            uuid primary key default gen_random_uuid(),
  name          text not null,
  phone         text,
  employee_no   text unique,
  department_id uuid not null references departments(id),
  profile_id    uuid unique references profiles(id) on delete set null
);

create table workers (
  id            uuid primary key default gen_random_uuid(),
  employee_no   text not null unique,
  name          text not null,
  department_id uuid not null references departments(id),
  supervisor_id uuid references supervisors(id),
  is_active     boolean not null default true
);

create table attendance (
  id         uuid primary key default gen_random_uuid(),
  worker_id  uuid not null references workers(id),
  work_date  date not null,
  status     text not null check (status in ('present','absent','late','leave')),
  marked_by  uuid references auth.users(id),
  marked_at  timestamptz not null default now(),
  unique (worker_id, work_date)
);

create table audit_log (
  id         bigserial primary key,
  table_name text not null,
  row_id     text not null,
  action     text not null,
  old_data   jsonb,
  new_data   jsonb,
  actor      uuid default auth.uid(),
  at         timestamptz not null default now()
);

-- Indexes for 6000+ workers
create index on workers (department_id);
create index on workers (supervisor_id);
create index on attendance (work_date);
create index workers_name_trgm on workers using gin (name gin_trgm_ops);
create index supervisors_name_trgm on supervisors using gin (name gin_trgm_ops);

-- ---------------------------------------------------------------------
-- Helper functions (security definer so policies can read profile data)
-- A profile is "live" only if active AND inside its valid_from/valid_until window.
-- ---------------------------------------------------------------------
create or replace function public.my_profile()
returns profiles language sql stable security definer set search_path = public as $$
  select p.* from profiles p
  where p.id = auth.uid()
    and p.is_active
    and (p.valid_from  is null or p.valid_from  <= now())
    and (p.valid_until is null or p.valid_until >= now())
$$;

create or replace function public.app_role() returns text
language sql stable security definer set search_path = public as $$
  select (public.my_profile()).role
$$;

create or replace function public.app_dept() returns uuid
language sql stable security definer set search_path = public as $$
  select (public.my_profile()).department_id
$$;

create or replace function public.app_supervisor() returns uuid
language sql stable security definer set search_path = public as $$
  select s.id from supervisors s
  where s.profile_id = auth.uid() and exists (select 1 from public.my_profile())
  limit 1
$$;

create or replace function public.can_access_worker(wid uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from workers w
    where w.id = wid and (
      app_role() in ('super_admin','admin')
      or (app_role() = 'dept_manager' and w.department_id = app_dept())
      or (app_role() = 'supervisor'   and w.supervisor_id = app_supervisor())
    )
  )
$$;

-- ---------------------------------------------------------------------
-- Row Level Security
-- ---------------------------------------------------------------------
alter table departments enable row level security;
alter table profiles    enable row level security;
alter table supervisors enable row level security;
alter table workers     enable row level security;
alter table attendance  enable row level security;
alter table audit_log   enable row level security;

create policy departments_read on departments for select
  using (app_role() is not null);
create policy departments_admin on departments for all
  using (app_role() in ('super_admin','admin'))
  with check (app_role() in ('super_admin','admin'));

create policy profiles_read on profiles for select
  using (id = auth.uid() or app_role() in ('super_admin','admin'));
create policy profiles_admin on profiles for all
  using (app_role() in ('super_admin','admin'))
  with check (app_role() in ('super_admin','admin'));

create policy supervisors_read on supervisors for select
  using (
    app_role() in ('super_admin','admin')
    or (app_role() = 'dept_manager' and department_id = app_dept())
    or profile_id = auth.uid()
  );
create policy supervisors_admin on supervisors for all
  using (app_role() in ('super_admin','admin'))
  with check (app_role() in ('super_admin','admin'));

create policy workers_read on workers for select
  using (
    app_role() in ('super_admin','admin')
    or (app_role() = 'dept_manager' and department_id = app_dept())
    or (app_role() = 'supervisor'   and supervisor_id = app_supervisor())
  );
create policy workers_admin on workers for all
  using (app_role() in ('super_admin','admin'))
  with check (app_role() in ('super_admin','admin'));

create policy attendance_read on attendance for select
  using (can_access_worker(worker_id));
create policy attendance_insert on attendance for insert
  with check (can_access_worker(worker_id) and marked_by = auth.uid());
create policy attendance_update on attendance for update
  using (can_access_worker(worker_id))
  with check (can_access_worker(worker_id) and marked_by = auth.uid());
-- no delete policy: attendance rows cannot be deleted by app users

create policy audit_read on audit_log for select
  using (app_role() in ('super_admin','admin'));

-- ---------------------------------------------------------------------
-- Audit trail for attendance (writes only via trigger, never by app users)
-- ---------------------------------------------------------------------
create or replace function public.audit_attendance() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into audit_log(table_name, row_id, action, old_data, new_data)
  values ('attendance', coalesce(new.id, old.id)::text, tg_op, to_jsonb(old), to_jsonb(new));
  return coalesce(new, old);
end $$;

create trigger attendance_audit
  after insert or update or delete on attendance
  for each row execute function public.audit_attendance();

revoke update, delete, truncate on audit_log from anon, authenticated;
revoke delete on attendance from anon, authenticated;
