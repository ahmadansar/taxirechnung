-- New companies need approval by the operator before they can work (driver accounts, invoices, archive).
-- Existing companies are approved automatically when the column is added.

-- New companies wait for approval by the app operator. Companies that existed before
-- this column was added count as approved (default now() only while adding the column).
alter table public.companies add column if not exists approved_at timestamptz default now();
alter table public.companies alter column approved_at set default null;


-- member of an APPROVED company (all data access goes through this)
create or replace function public.is_member(p_company uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from company_members m join companies c on c.id = m.company_id
    where m.company_id = p_company and m.user_id = auth.uid() and c.approved_at is not null);
$$;

create or replace function public.create_invite()
returns text language plpgsql security definer set search_path = public as $$
declare cid uuid; code text;
begin
  select m.company_id into cid from company_members m join companies c on c.id = m.company_id
   where m.user_id = auth.uid() and m.role = 'owner' and c.approved_at is not null;
  if cid is null then raise exception 'forbidden'; end if;
  -- 8 characters without look-alikes (0/O, 1/I)
  select string_agg(substr('ABCDEFGHJKLMNPQRSTUVWXYZ23456789', 1 + (get_byte(b, i) % 32), 1), '')
    into code from (select gen_random_bytes(8) b) x, generate_series(0, 7) i;
  insert into company_invites(code, company_id, created_by) values (code, cid, auth.uid());
  return code;
end $$;
revoke all on function public.create_invite() from public, anon;
grant execute on function public.create_invite() to authenticated;

-- ───────────────────────── Approval of new companies ─────────────────────────
-- Anyone can create a login, but a new company can only work after the operator approves it.
-- Operators ("platform admins") are added by hand in the SQL Editor:
--   insert into public.platform_admins(user_id) select id from auth.users where email = 'you@example.com';
create table if not exists public.platform_admins (
  user_id uuid primary key references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);
alter table public.platform_admins enable row level security;   -- no policies: not readable through the API
revoke all on public.platform_admins from anon, authenticated;

create or replace function public.is_platform_admin()
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from platform_admins where user_id = auth.uid());
$$;
revoke all on function public.is_platform_admin() from public, anon;
grant execute on function public.is_platform_admin() to authenticated;

-- only operators may set approved_at (also blocks self-approval on insert)
create or replace function public.guard_company_approval()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null or is_platform_admin() then return new; end if;  -- SQL Editor / operator
  if tg_op = 'INSERT' then
    new.approved_at := null;
  elsif new.approved_at is distinct from old.approved_at then
    raise exception 'Freischaltung nur durch den Betreiber.';
  end if;
  return new;
end $$;
drop trigger if exists trg_company_approval on public.companies;
create trigger trg_company_approval before insert or update on public.companies
  for each row execute function public.guard_company_approval();

create or replace function public.admin_companies()
returns table (id uuid, name text, owner_name text, city text, email text, phone text, tax_number text, vat_id text,
               login_email text, created_at timestamptz, approved_at timestamptz, invoice_count bigint)
language plpgsql stable security definer set search_path = public as $$
begin
  if not is_platform_admin() then raise exception 'forbidden'; end if;
  return query
    select c.id, c.name, c.owner_name, c.city, c.email, c.phone, c.tax_number, c.vat_id,
           u.email::text, c.created_at, c.approved_at,
           (select count(*) from invoices i where i.company_id = c.id)
      from companies c left join auth.users u on u.id = c.owner_id
     order by c.approved_at is not null, c.created_at desc;
end $$;
revoke all on function public.admin_companies() from public, anon;
grant execute on function public.admin_companies() to authenticated;

create or replace function public.admin_set_approved(p_company uuid, p_approved boolean)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not is_platform_admin() then raise exception 'forbidden'; end if;
  update companies set approved_at = case when p_approved then coalesce(approved_at, now()) else null end
   where id = p_company;
end $$;
revoke all on function public.admin_set_approved(uuid, boolean) from public, anon;
grant execute on function public.admin_set_approved(uuid, boolean) to authenticated;

-- reject a registration: removes a company that was never approved and has no invoices
create or replace function public.admin_reject(p_company uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not is_platform_admin() then raise exception 'forbidden'; end if;
  delete from companies c where c.id = p_company and c.approved_at is null
     and not exists (select 1 from invoices i where i.company_id = c.id);
  if not found then raise exception 'Nur nicht freigeschaltete Firmen ohne Rechnungen können abgelehnt werden.'; end if;
end $$;
revoke all on function public.admin_reject(uuid) from public, anon;
grant execute on function public.admin_reject(uuid) to authenticated;

do $$ begin
  drop policy if exists archive_read on storage.objects;
  create policy archive_read on storage.objects for select to authenticated
    using (bucket_id = 'archive' and (storage.foldername(name))[1] in (select m.company_id::text from public.company_members m join public.companies c on c.id = m.company_id where m.user_id = auth.uid() and c.approved_at is not null));
  drop policy if exists archive_insert on storage.objects;
  create policy archive_insert on storage.objects for insert to authenticated
    with check (bucket_id = 'archive' and (storage.foldername(name))[1] in (select m.company_id::text from public.company_members m join public.companies c on c.id = m.company_id where m.user_id = auth.uid() and c.approved_at is not null));
exception when undefined_table or invalid_schema_name or undefined_function then raise notice 'storage schema not available'; end $$;
