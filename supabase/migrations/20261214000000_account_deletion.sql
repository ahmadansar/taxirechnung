-- Konto löschen: Google Play requires in-app account deletion (also DSGVO Art. 17).
alter table public.companies add column if not exists deletion_requested_at timestamptz;

-- GoBD: no deletes, no content changes after issue.
-- Only exception: the company owner closes the account ("Konto löschen", delete_my_account),
-- which removes the whole company. Keeping the invoices is then the company's own duty (backup).
create or replace function public.protect_invoice()
returns trigger language plpgsql as $$
begin
  if tg_op = 'DELETE' then
    if current_setting('app.account_deletion', true) = 'on' then return old; end if;
    raise exception 'Rechnungen dürfen nicht gelöscht werden (GoBD). Bitte stornieren.';
  end if;
  -- a deleted driver login leaves created_by empty (on delete set null)
  if new.created_by is distinct from old.created_by and new.created_by is not null then
    raise exception 'Rechnungsinhalt ist unveränderbar (GoBD).';
  end if;
  -- allowed to change: payment status, cancellation, customer link, archive note, reminders
  if (to_jsonb(new) - array['paid','paid_at','status','customer_id','paid_via','archived_at','reminder_count','last_reminder_at','created_by'])
     is distinct from (to_jsonb(old) - array['paid','paid_at','status','customer_id','paid_via','archived_at','reminder_count','last_reminder_at','created_by']) then
    raise exception 'Rechnungsinhalt ist unveränderbar (GoBD).';
  end if;
  if old.archived_at is not null and new.archived_at is distinct from old.archived_at then
    raise exception 'Archivierungsdatum ist unveränderbar (GoBD).';
  end if;
  if old.status = 'cancelled' and new.status <> 'cancelled' then
    raise exception 'Stornierte Rechnungen können nicht reaktiviert werden.';
  end if;
  return new;
end $$;

-- only operators may set approved_at (also blocks self-approval on insert);
-- deletion_requested_at is only set through request_account_deletion()
create or replace function public.guard_company_approval()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null or is_platform_admin() then return new; end if;  -- SQL Editor / operator
  if tg_op = 'INSERT' then
    new.approved_at := null;
    new.deletion_requested_at := null;
  elsif new.approved_at is distinct from old.approved_at then
    raise exception 'Freischaltung nur durch den Betreiber.';
  elsif new.deletion_requested_at is distinct from old.deletion_requested_at
        and current_setting('app.account_deletion', true) is distinct from 'on' then
    raise exception 'Nur über „Konto löschen“.';
  end if;
  return new;
end $$;

-- ───────────────────────── Konto löschen (DSGVO Art. 17, Google Play) ─────────────────────────
-- Driver: the login is deleted; their invoices stay with the company.
-- Owner: 1. request_account_deletion() marks the company,
--        2. the app removes the company's archived files (allowed only while marked),
--        3. delete_my_account() removes the company with all its data and the login.
-- The app asks the owner to download the full backup first: keeping invoices for
-- 8 years (§ 147 AO) is the company's own duty.
create or replace function public.request_account_deletion()
returns uuid language plpgsql security definer set search_path = public as $$
declare c uuid;
begin
  if auth.uid() is null then raise exception 'not authenticated'; end if;
  select id into c from companies where owner_id = auth.uid();
  if c is null then return null; end if;   -- driver or no company: nothing to prepare
  perform set_config('app.account_deletion', 'on', true);
  update companies set deletion_requested_at = coalesce(deletion_requested_at, now()) where id = c;
  return c;
end $$;
revoke all on function public.request_account_deletion() from public, anon;
grant execute on function public.request_account_deletion() to authenticated;

create or replace function public.delete_my_account()
returns void language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid(); c uuid; requested timestamptz;
begin
  if uid is null then raise exception 'not authenticated'; end if;
  select id, deletion_requested_at into c, requested from companies where owner_id = uid;
  if c is not null then
    if requested is null then raise exception 'Bitte zuerst die Löschung starten.'; end if;
    perform set_config('app.account_deletion', 'on', true);
    delete from invoices where company_id = c;
    delete from companies where id = c;   -- members, counters, customers, invites, bank login go with it
  end if;
  delete from auth.users where id = uid;
end $$;
revoke all on function public.delete_my_account() from public, anon;
grant execute on function public.delete_my_account() to authenticated;

do $$ begin
  drop policy if exists archive_delete_on_account_deletion on storage.objects;
  create policy archive_delete_on_account_deletion on storage.objects for delete to authenticated
    using (bucket_id = 'archive' and (storage.foldername(name))[1] in (select c.id::text from public.companies c where c.owner_id = auth.uid() and c.deletion_requested_at is not null));
  -- also lets the owner of a blocked company list its files for removal
  drop policy if exists archive_list_on_account_deletion on storage.objects;
  create policy archive_list_on_account_deletion on storage.objects for select to authenticated
    using (bucket_id = 'archive' and (storage.foldername(name))[1] in (select c.id::text from public.companies c where c.owner_id = auth.uid() and c.deletion_requested_at is not null));
exception when undefined_table or invalid_schema_name or undefined_function then raise notice 'storage schema not available'; end $$;

