-- Approval by e-mail: the operator gets a one-time link for every new registration (Brevo via pg_net);
-- the company gets an e-mail after approval. Safe to run again.
-- ───────────────────────── Approval by e-mail ─────────────────────────
-- Every new registration sends the operator an e-mail with a secret one-time link
-- (…/#/freischalten?t=…): the page shows the company and approves or rejects it – no login needed.
-- After approval the company gets an e-mail too. Sending: pg_net → Brevo e-mail API (EU).
-- Nothing is sent until it is set up (once, SQL Editor – type the API key in there yourself):
--   select vault.create_secret('<Brevo API key>', 'brevo_api_key');
--   insert into public.platform_settings(key, value) values
--     ('notify_sender', 'noreply@meinerechnungs.de'), ('notify_to', 'you@example.com')
--     on conflict (key) do update set value = excluded.value;
-- notify_to: comma-separated; without it the e-mail goes to every login in platform_admins.
-- A failed e-mail never blocks a registration or an approval.
do $$ begin
  create extension if not exists pg_net;
exception when others then raise notice 'pg_net not available: %', sqlerrm; end $$;

create table if not exists public.platform_settings (
  key text primary key,
  value text not null default ''
);
alter table public.platform_settings enable row level security;   -- no policies: not readable through the API
revoke all on public.platform_settings from anon, authenticated;

-- one-time approval links (only the SHA-256 of the token is stored)
create table if not exists public.approval_tokens (
  token_hash text primary key,
  company_id uuid not null references public.companies(id) on delete cascade,
  expires_at timestamptz not null default now() + interval '30 days',
  used_at timestamptz
);
alter table public.approval_tokens enable row level security;     -- no policies: not readable through the API
revoke all on public.approval_tokens from anon, authenticated;

create or replace function public.html_escape(t text)
returns text language sql immutable as $$
  select replace(replace(replace(replace(coalesce(t, ''), '&', '&amp;'), '<', '&lt;'), '>', '&gt;'), '"', '&quot;');
$$;
revoke all on function public.html_escape(text) from public, anon, authenticated;

-- send one e-mail through Brevo; false when e-mail is not set up (never raises)
create or replace function public.send_mail(p_to jsonb, p_subject text, p_html text)
returns boolean language plpgsql security definer set search_path = public as $$
declare api_key text; sender text; sender_name text;
begin
  if p_to is null or jsonb_array_length(p_to) = 0 then return false; end if;
  -- only on Supabase with pg_net + Vault (the test database has neither)
  if to_regclass('vault.decrypted_secrets') is null
     or not exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
                    where n.nspname = 'net' and p.proname = 'http_post') then
    return false;
  end if;
  execute $q$select decrypted_secret from vault.decrypted_secrets where name = 'brevo_api_key' limit 1$q$ into api_key;
  select value into sender from platform_settings where key = 'notify_sender';
  select coalesce((select value from platform_settings where key = 'notify_sender_name'), 'Taxi Rechnung') into sender_name;
  if coalesce(api_key, '') = '' or coalesce(sender, '') = '' then return false; end if;
  execute $q$select net.http_post(url := $1, body := $2, headers := $3)$q$
    using 'https://api.brevo.com/v3/smtp/email',
          jsonb_build_object('sender', jsonb_build_object('email', sender, 'name', sender_name), 'to', p_to,
                             'subject', regexp_replace(left(p_subject, 150), '[\r\n]+', ' ', 'g'),
                             'htmlContent', '<div style="font-family:Arial,sans-serif;font-size:15px;color:#111">' || p_html || '</div>'),
          jsonb_build_object('api-key', api_key, 'Content-Type', 'application/json', 'accept', 'application/json');
  return true;
exception when others then
  raise warning 'send_mail: %', sqlerrm;
  return false;
end $$;
revoke all on function public.send_mail(jsonb, text, text) from public, anon, authenticated;

create or replace function public.notify_new_company()
returns trigger language plpgsql security definer set search_path = public, extensions as $$
declare rcpt jsonb; login text; tok text; btn text;
begin
  if new.approved_at is not null then return new; end if;
  select jsonb_agg(jsonb_build_object('email', trim(e))) into rcpt
    from unnest(string_to_array((select value from platform_settings where key = 'notify_to'), ',')) e where trim(e) <> '';
  if rcpt is null then
    select jsonb_agg(jsonb_build_object('email', u.email)) into rcpt
      from platform_admins a join auth.users u on u.id = a.user_id where coalesce(u.email, '') <> '';
  end if;
  if rcpt is null then return new; end if;

  tok := encode(gen_random_bytes(24), 'hex');
  insert into approval_tokens(token_hash, company_id) values (encode(digest(tok, 'sha256'), 'hex'), new.id);
  select email into login from auth.users where id = new.owner_id;
  btn := 'background:#ffc400;color:#111;padding:12px 20px;border-radius:10px;text-decoration:none;font-weight:bold';
  perform send_mail(rcpt, 'Neue Registrierung: ' || new.name,
    '<p>Neue Registrierung bei Taxi Rechnung – bitte prüfen:</p><table cellpadding="6" style="border-collapse:collapse">'
    || format('<tr><td>Firma</td><td><b>%s</b></td></tr><tr><td>Inhaber</td><td>%s</td></tr>'
           || '<tr><td>Anschrift</td><td>%s, %s %s</td></tr><tr><td>Login</td><td>%s</td></tr>'
           || '<tr><td>Telefon</td><td>%s</td></tr><tr><td>Steuernr. / USt-IdNr.</td><td>%s %s</td></tr>'
           || '<tr><td>Konzession</td><td>%s</td></tr>',
           html_escape(new.name), html_escape(new.owner_name), html_escape(new.street), html_escape(new.zip),
           html_escape(new.city), html_escape(login), html_escape(new.phone), html_escape(new.tax_number),
           html_escape(new.vat_id), html_escape(new.concession_number))
    || '</table><p style="margin:24px 0"><a href="https://meinerechnungs.de/#/freischalten?t=' || tok || '" style="' || btn || '">'
    || 'Prüfen und freischalten</a></p>'
    || '<p style="color:#666;font-size:13px">Der Link gilt 30 Tage und nur einmal. Nicht weiterleiten.</p>');
  return new;
exception when others then
  raise warning 'notify_new_company: %', sqlerrm;
  return new;
end $$;
revoke all on function public.notify_new_company() from public, anon, authenticated;
drop trigger if exists trg_notify_new_company on public.companies;
create trigger trg_notify_new_company after insert on public.companies
  for each row execute function public.notify_new_company();

-- the company hears about its approval (from the app, the operator page or the e-mail link)
create or replace function public.notify_company_approved()
returns trigger language plpgsql security definer set search_path = public as $$
declare login text;
begin
  select email into login from auth.users where id = new.owner_id;
  if coalesce(login, '') <> '' then
    perform send_mail(jsonb_build_array(jsonb_build_object('email', login)), 'Ihr Zugang zu Taxi Rechnung ist freigeschaltet',
      format('<p>Hallo%s,</p><p>Ihr Unternehmen <b>%s</b> ist jetzt für Taxi Rechnung freigeschaltet. Sie können sofort Rechnungen schreiben.</p>',
             case when new.owner_name <> '' then ' ' || html_escape(new.owner_name) else '' end, html_escape(new.name))
      || '<p style="margin:24px 0"><a href="https://meinerechnungs.de/" style="background:#ffc400;color:#111;padding:12px 20px;'
      || 'border-radius:10px;text-decoration:none;font-weight:bold">App öffnen</a></p>');
  end if;
  return new;
exception when others then
  raise warning 'notify_company_approved: %', sqlerrm;
  return new;
end $$;
revoke all on function public.notify_company_approved() from public, anon, authenticated;
drop trigger if exists trg_notify_company_approved on public.companies;
create trigger trg_notify_company_approved after update of approved_at on public.companies
  for each row when (old.approved_at is null and new.approved_at is not null)
  execute function public.notify_company_approved();

-- page behind the e-mail link (no login): what is being approved?
create or replace function public.approval_info(p_token text)
returns jsonb language sql stable security definer set search_path = public, extensions as $$
  select jsonb_build_object('name', c.name, 'owner_name', c.owner_name, 'street', c.street, 'zip', c.zip, 'city', c.city,
           'phone', c.phone, 'tax_number', c.tax_number, 'vat_id', c.vat_id, 'concession_number', c.concession_number,
           'login', u.email, 'created_at', c.created_at, 'approved', c.approved_at is not null, 'used', t.used_at is not null)
    from approval_tokens t join companies c on c.id = t.company_id left join auth.users u on u.id = c.owner_id
   where length(p_token) >= 40 and t.token_hash = encode(digest(p_token, 'sha256'), 'hex') and t.expires_at > now();
$$;
revoke all on function public.approval_info(text) from public;
grant execute on function public.approval_info(text) to anon, authenticated;

-- approve (true) or reject (false) with the one-time link
create or replace function public.approve_with_token(p_token text, p_approve boolean)
returns text language plpgsql security definer set search_path = public, extensions as $$
declare t approval_tokens;
begin
  select * into t from approval_tokens
   where length(p_token) >= 40 and token_hash = encode(digest(p_token, 'sha256'), 'hex') and expires_at > now() for update;
  if not found then raise exception 'Link ungültig oder abgelaufen.'; end if;
  if t.used_at is not null then raise exception 'Dieser Link wurde schon benutzt.'; end if;
  update approval_tokens set used_at = now() where token_hash = t.token_hash;
  perform set_config('app.approval_by_link', 'on', true);
  if p_approve then
    update companies set approved_at = coalesce(approved_at, now()) where id = t.company_id;
    return 'approved';
  end if;
  delete from companies c where c.id = t.company_id and c.approved_at is null
     and not exists (select 1 from invoices i where i.company_id = c.id);
  if not found then raise exception 'Nur nicht freigeschaltete Firmen ohne Rechnungen können abgelehnt werden.'; end if;
  return 'rejected';
end $$;
revoke all on function public.approve_with_token(text, boolean) from public;
grant execute on function public.approve_with_token(text, boolean) to anon, authenticated;

-- only operators may set approved_at (also blocks self-approval on insert);
-- deletion_requested_at is only set through request_account_deletion()
create or replace function public.guard_company_approval()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  -- SQL Editor / operator / one-time approval link from the e-mail
  if auth.uid() is null or is_platform_admin() or current_setting('app.approval_by_link', true) = 'on' then return new; end if;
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

-- Brevo switches off API keys after 90 days without use: a weekly harmless read keeps the key alive.
-- (pg_cron + pg_net on Supabase; skipped where they are missing)
create or replace function public.brevo_keepalive()
returns boolean language plpgsql security definer set search_path = public as $$
declare api_key text;
begin
  if to_regclass('vault.decrypted_secrets') is null
     or not exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
                    where n.nspname = 'net' and p.proname = 'http_get') then
    return false;
  end if;
  execute $q$select decrypted_secret from vault.decrypted_secrets where name = 'brevo_api_key' limit 1$q$ into api_key;
  if coalesce(api_key, '') = '' then return false; end if;
  execute $q$select net.http_get(url := $1, headers := $2)$q$
    using 'https://api.brevo.com/v3/smtp/statistics/aggregatedReport?days=1',
          jsonb_build_object('api-key', api_key, 'accept', 'application/json');
  return true;
exception when others then
  raise warning 'brevo_keepalive: %', sqlerrm;
  return false;
end $$;
revoke all on function public.brevo_keepalive() from public, anon, authenticated;

do $$ begin
  create extension if not exists pg_cron;
  perform cron.schedule('brevo-keepalive', '17 5 * * 1', 'select public.brevo_keepalive()');
exception when others then raise notice 'pg_cron not available: %', sqlerrm; end $$;

