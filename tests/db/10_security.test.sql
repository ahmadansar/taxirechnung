-- Security tests: tenant isolation, roles, GoBD rules. Every line must pass.
\set ON_ERROR_STOP on
\set QUIET on
set client_min_messages = notice;
grant all on all tables in schema public to authenticated;

insert into auth.users values
  ('a0000000-0000-0000-0000-000000000001', 'owner-a@test'),
  ('a0000000-0000-0000-0000-000000000002', 'driver-a@test'),
  ('b0000000-0000-0000-0000-000000000001', 'owner-b@test'),
  ('c0000000-0000-0000-0000-000000000001', 'stranger@test'),
  ('d0000000-0000-0000-0000-000000000001', 'operator@test')
on conflict do nothing;
insert into platform_admins(user_id) values ('d0000000-0000-0000-0000-000000000001') on conflict do nothing;

set role authenticated;

-- ── owner A creates a company, a customer and invoices ──
select test.login('a0000000-0000-0000-0000-000000000001');
insert into companies(name, invoice_prefix, tax_number, iban, approved_at) values ('Taxi A', 'RE', '1/2/3', 'DE89370400440532013000', now());
select id as a_id from companies \gset

-- ── approval: a new company cannot work until the operator approves it ──
select test.ok((select approved_at from companies where id = :'a_id') is null, 'new company starts unapproved (self-approval on insert ignored)');
select test.throws($$update companies set approved_at = now()$$, 'Betreiber', 'owner cannot approve own company');
select test.throws(format($$insert into customers(company_id, name) values (%L, 'Zu früh')$$, :'a_id'), 'row-level security', 'unapproved: no customers');
select test.throws(format($$select issue_invoice(jsonb_build_object('company_id', %L, 'kind', 'invoice', 'issue_date', '2026-11-02',
  'payment_method', 'cash', 'trip', '{}'::jsonb, 'items', '[]'::jsonb, 'totals', '{"gross": 100}'::jsonb))$$, :'a_id'), 'forbidden', 'unapproved: no invoices');
select test.throws($$select create_invite()$$, 'forbidden', 'unapproved: no driver invites');
select test.throws($$select * from admin_companies()$$, 'forbidden', 'owner is not an operator');
select test.throws(format($$select admin_set_approved(%L, true)$$, :'a_id'), 'forbidden', 'owner cannot call the approval function');
update companies set name = 'Taxi A' where id = :'a_id';
select test.ok((select count(*) from companies) = 1, 'unapproved owner still sees and edits own company');

select test.login('d0000000-0000-0000-0000-000000000001');
select test.ok((select count(*) from admin_companies() where approved_at is null) = 1, 'operator sees the pending registration');
select admin_set_approved(:'a_id', true);
select test.ok((select approved_at from admin_companies() where id = :'a_id') is not null, 'operator approves');
select test.login('a0000000-0000-0000-0000-000000000001');
update companies set account_holder = 'Ahmed Sumbul GbR' where id = :'a_id';
select test.ok((select role from company_members where user_id = auth.uid()) = 'owner', 'creator becomes owner');
insert into customers(company_id, name) values (:'a_id', 'Hotel Krone');
select test.ok((select customer_number from customers limit 1) = 'K-0001', 'customer numbers are assigned');

select id as inv1 from issue_invoice(jsonb_build_object('company_id', :'a_id', 'kind', 'invoice', 'issue_date', '2026-11-02',
  'payment_method', 'transfer', 'trip', '{}'::jsonb, 'items', '[]'::jsonb, 'totals', '{"gross": 2350}'::jsonb)) \gset
select test.ok((select number from invoices where id = :'inv1') = 'RE-2026-0001', 'first invoice number RE-2026-0001');
select test.ok((select created_by from invoices where id = :'inv1') = auth.uid(), 'created_by is recorded');
select test.ok(not ((select seller from invoices where id = :'inv1') ? 'fints_product_id'), 'internal fields are not frozen into the invoice');

-- GoBD
select test.throws($$update invoices set gross_cents = 1$$, 'unveränderbar', 'invoice content cannot change');
delete from invoices;
select test.ok((select count(*) from invoices) = 1, 'invoices cannot be deleted (no delete rule + GoBD trigger)');
update invoices set paid = true, paid_at = '2026-11-02', paid_via = 'manual' where id = :'inv1';
update invoices set reminder_count = 1, last_reminder_at = '2026-11-02' where id = :'inv1';
select test.ok((select paid and reminder_count = 1 from invoices where id = :'inv1'), 'payment status and reminders may change');
update invoices set paid = false, paid_at = null where id = :'inv1';

-- ── owner A invites a driver ──
select create_invite() as code \gset
select test.ok(:'code' ~ '^[A-HJ-NP-Z2-9]{8}$', 'invite code has 8 readable characters');

-- ── stranger cannot see anything ──
select test.login('c0000000-0000-0000-0000-000000000001');
select test.ok((select count(*) from invoices) = 0, 'stranger sees no invoices');
select test.ok((select count(*) from company_invites) = 0, 'stranger cannot read invite codes');
select test.throws($$select create_invite()$$, 'forbidden', 'stranger cannot create invites');
select test.throws($$select accept_invite('WRONGCOD')$$, 'ungültig', 'wrong code is rejected');

-- ── driver joins with the code ──
select test.login('a0000000-0000-0000-0000-000000000002');
select test.ok(accept_invite(lower(substr(:'code', 1, 4) || '-' || substr(:'code', 5))) = :'a_id', 'driver joins (code case and dash ignored)');
select test.ok((select role from company_members where user_id = auth.uid()) = 'driver', 'joined as driver');
select test.ok((select count(*) from invoices) = 1, 'driver sees company invoices');
select test.ok((select count(*) from company_members) = 2, 'driver sees the team');
select test.ok((select count(*) from company_invites) = 0, 'driver cannot read invite codes');
select test.throws($$select accept_invite('ABCDEFGH')$$, 'bereits', 'cannot join a second company');
select test.throws($$select create_invite()$$, 'forbidden', 'driver cannot create invites');

-- driver can work: customers, invoices, mark paid
insert into customers(company_id, name) values (:'a_id', 'Fahrgast Müller');
select id as inv2 from issue_invoice(jsonb_build_object('company_id', :'a_id', 'kind', 'invoice', 'issue_date', '2026-11-02',
  'payment_method', 'cash', 'trip', '{}'::jsonb, 'items', '[]'::jsonb, 'totals', '{"gross": 1200}'::jsonb)) \gset
select test.ok((select number from invoices where id = :'inv2') = 'RE-2026-0002', 'driver issues invoice with next number');
update invoices set paid = true where id = :'inv2';
select test.ok((select paid from invoices where id = :'inv2'), 'driver can mark paid');

-- driver cannot change company settings, cancel invoices, or see the bank connection
update companies set iban = 'DE00HACK' where id = :'a_id';
select test.ok((select iban from companies where id = :'a_id') = 'DE89370400440532013000', 'driver cannot change company data');
select test.throws(format($$select issue_invoice(jsonb_build_object('company_id', %L, 'kind', 'storno', 'storno_of', %L,
  'issue_date', '2026-11-02', 'payment_method', 'cash', 'trip', '{}'::jsonb, 'items', '[]'::jsonb, 'totals', '{"gross": -2350}'::jsonb))$$, :'a_id', :'inv1'),
  'Inhaber', 'driver cannot cancel invoices');
delete from company_members where user_id = 'a0000000-0000-0000-0000-000000000001';
select test.ok((select count(*) from company_members) = 2, 'driver cannot remove the owner');

-- ── used code cannot be reused ──
select test.login('b0000000-0000-0000-0000-000000000001');
select test.throws(format($$select accept_invite(%L)$$, :'code'), 'ungültig', 'used invite code cannot be reused');

-- ── tenant B ──
insert into companies(name, invoice_prefix, tax_number) values ('Taxi B', 'TB', '9/9/9');
select id as b_id from companies \gset
select test.login('d0000000-0000-0000-0000-000000000001');
select admin_set_approved(:'b_id', true);
select test.login('b0000000-0000-0000-0000-000000000001');
select test.ok((select count(*) from companies) = 1, 'tenant B sees only its own company');
select test.ok((select count(*) from invoices) = 0, 'tenant B sees no invoices of A');
select test.ok((select count(*) from customers) = 0, 'tenant B sees no customers of A');
select test.ok((select count(*) from company_members) = 1, 'tenant B sees only its own team');
select test.throws(format($$select issue_invoice(jsonb_build_object('company_id', %L, 'kind', 'invoice', 'issue_date', '2026-11-02',
  'payment_method', 'cash', 'trip', '{}'::jsonb, 'items', '[]'::jsonb, 'totals', '{"gross": 1}'::jsonb))$$, :'a_id'), 'forbidden', 'tenant B cannot issue invoices for A');
update invoices set paid = false where company_id = :'a_id';
select test.throws(format($$insert into customers(company_id, name) values (%L, 'Spion')$$, :'a_id'), 'row-level security', 'tenant B cannot insert customers into A');
select test.throws(format($$insert into storage.objects(bucket_id, name) values ('archive', %L)$$, :'a_id' || '/RE-2026-0001.pdf'), 'row-level security', 'tenant B cannot write into A''s archive');

-- ── owner A: storno, remove driver ──
select test.login('a0000000-0000-0000-0000-000000000001');
select test.ok((select paid from invoices where id = :'inv2'), 'tenant B could not change A''s invoices');
select number as storno_no from issue_invoice(jsonb_build_object('company_id', :'a_id', 'kind', 'storno', 'storno_of', :'inv1', 'storno_of_number', 'RE-2026-0001',
  'issue_date', '2026-11-02', 'payment_method', 'transfer', 'trip', '{}'::jsonb, 'items', '[]'::jsonb, 'totals', '{"gross": -2350}'::jsonb)) \gset
select test.ok((select status from invoices where id = :'inv1') = 'cancelled', 'owner can cancel (storno ' || :'storno_no' || ')');
select test.throws($$update invoices set status = 'issued' where status = 'cancelled'$$, 'reaktiviert', 'cancelled invoice stays cancelled');
insert into storage.objects(bucket_id, name) values ('archive', :'a_id' || '/RE-2026-0001.pdf');
select test.ok((select count(*) from storage.objects) = 1, 'owner can archive into own folder');
delete from company_members where user_id = 'a0000000-0000-0000-0000-000000000002';
select test.ok((select count(*) from company_members) = 1, 'owner can remove the driver');
select test.login('a0000000-0000-0000-0000-000000000002');
select test.ok((select count(*) from invoices) = 0, 'removed driver loses access');

-- ── operator rejects a pending registration, cannot delete working companies ──
select test.login('c0000000-0000-0000-0000-000000000001');
insert into companies(name, tax_number) values ('Fake Taxi', '0/0/0');
select id as c_id from companies \gset
select test.login('d0000000-0000-0000-0000-000000000001');
select admin_reject(:'c_id');
select test.ok((select count(*) from admin_companies() where id = :'c_id') = 0, 'operator rejects a pending registration');
select test.throws(format($$select admin_reject(%L)$$, :'a_id'), 'Nur nicht freigeschaltete', 'approved companies cannot be rejected');
select admin_set_approved(:'b_id', false);
select test.login('b0000000-0000-0000-0000-000000000001');
select test.ok((select count(*) from customers) = 0 and (select count(*) from companies) = 1, 'blocked company keeps only its own company row');
select test.throws(format($$insert into customers(company_id, name) values (%L, 'x')$$, :'b_id'), 'row-level security', 'blocked company cannot work');

-- ── anonymous: only the public pay page ──
reset role;
set role anon;
select test.login(null);
select test.ok((select count(*) from invoices) = 0, 'anon sees no invoices');
reset role;
select payment_token as tok from invoices where id = :'inv2' \gset
set role anon;
select test.ok((public_invoice(:'tok')->>'number') = 'RE-2026-0002', 'pay page works with the secret token');
select test.ok((public_invoice(:'tok')->>'account_holder') = 'Ahmed Sumbul GbR', 'pay page shows the account holder name');
select test.ok(public_invoice('short') is null, 'pay page needs the full token');
reset role;
-- ── Konto löschen ──
reset role;
select count(*) as a_invoices from invoices where company_id = :'a_id' \gset
select count(*) as a2_created from invoices where created_by = 'a0000000-0000-0000-0000-000000000002' \gset
set role authenticated;
-- a driver deletes their login: invoices they wrote stay with the company
select test.login('a0000000-0000-0000-0000-000000000002');
select test.ok(request_account_deletion() is null, 'driver: nothing to prepare');
select delete_my_account();
reset role;
select test.ok(:'a2_created'::int > 0, 'driver had written invoices');
select test.ok(not exists (select 1 from auth.users where id = 'a0000000-0000-0000-0000-000000000002'), 'driver login is deleted');
select test.ok((select count(*) from invoices where company_id = :'a_id') = :'a_invoices'::int, 'driver''s invoices stay with the company');
set role authenticated;
-- owner: protections before the deletion is started
select test.login('a0000000-0000-0000-0000-000000000001');
delete from invoices;
select test.ok((select count(*) from invoices) = :'a_invoices'::int, 'owner still cannot delete invoices directly');
delete from storage.objects;
select test.ok((select count(*) from storage.objects) = 1, 'archive cannot be deleted before "Konto löschen"');
select test.throws($$update companies set deletion_requested_at = now()$$, 'Konto löschen', 'deletion flag only through request_account_deletion');
select test.throws($$select delete_my_account()$$, 'zuerst', 'owner must start the deletion first');
select test.ok(request_account_deletion() = :'a_id', 'owner starts the deletion');
reset role;
select test.throws(format($$delete from invoices where company_id = %L$$, :'a_id'), 'GoBD', 'invoices stay undeletable outside delete_my_account()');
set role authenticated;
-- another company cannot touch A's files even now
select test.login('b0000000-0000-0000-0000-000000000001');
delete from storage.objects;
reset role;
select test.ok((select count(*) from storage.objects) = 1, 'tenant B cannot delete A''s archive');
set role authenticated;
select test.login('a0000000-0000-0000-0000-000000000001');
delete from storage.objects where bucket_id = 'archive' and name like :'a_id' || '/%';
select test.ok((select count(*) from storage.objects) = 0, 'owner removes the archived files');
select delete_my_account();
reset role;
select test.ok(not exists (select 1 from companies where id = :'a_id'), 'company A is deleted');
select test.ok((select count(*) from invoices where company_id = :'a_id') = 0, 'invoices of A are deleted');
select test.ok((select count(*) from customers where company_id = :'a_id') = 0, 'customers of A are deleted');
select test.ok(not exists (select 1 from auth.users where id = 'a0000000-0000-0000-0000-000000000001'), 'owner login is deleted');
select test.ok(exists (select 1 from companies where id = :'b_id'), 'company B is untouched');
-- ── approval by e-mail (stand-ins for Supabase Vault + pg_net) ──
reset role;
create schema if not exists vault;
create table if not exists vault.decrypted_secrets(name text, decrypted_secret text);
insert into vault.decrypted_secrets values ('brevo_api_key', 'test-key');
create schema if not exists net;
create table if not exists net.sent(n serial, url text, body jsonb, headers jsonb);
create or replace function net.http_post(url text, body jsonb default '{}', params jsonb default '{}', headers jsonb default '{}', timeout_milliseconds int default 5000)
  returns bigint language sql as $$ insert into net.sent(url, body, headers) values (url, body, headers) returning 1::bigint $$;
insert into auth.users values ('e0000000-0000-0000-0000-000000000001', 'new1@test'), ('e0000000-0000-0000-0000-000000000002', 'new2@test'),
  ('e0000000-0000-0000-0000-000000000003', 'new3@test') on conflict do nothing;
set role authenticated;
select test.login('e0000000-0000-0000-0000-000000000001');
insert into companies(name, tax_number) values ('Taxi Ohne Absender', '1/1/1');
reset role;
select test.ok((select count(*) from net.sent) = 0, 'no e-mail before a sender is set up');
insert into platform_settings(key, value) values ('notify_sender', 'noreply@meinerechnungs.de');
set role authenticated;
select test.login('e0000000-0000-0000-0000-000000000002');
insert into companies(name, owner_name, city, tax_number) values ('Taxi <b>Neu</b> & Co', 'Max', 'Heilbronn', '2/2/2');
select test.ok((select count(*) from platform_settings) = 0 and (select count(*) from approval_tokens) = 0, 'settings and links are not readable through the API');
reset role;
select test.ok((select count(*) from net.sent) = 1, 'new registration sends one e-mail');
select test.ok((select url from net.sent) = 'https://api.brevo.com/v3/smtp/email', 'e-mail goes through Brevo');
select test.ok((select body->'to' from net.sent) = '[{"email": "operator@test"}]'::jsonb, 'without notify_to the e-mail goes to the operators');
select test.ok((select headers->>'api-key' from net.sent) = 'test-key', 'API key comes from Vault');
select test.ok((select body->>'htmlContent' from net.sent) like '%Taxi &lt;b&gt;Neu&lt;/b&gt; &amp; Co%', 'company data is HTML-escaped');
select test.ok((select body->>'subject' from net.sent) = 'Neue Registrierung: Taxi <b>Neu</b> & Co', 'subject names the company');
select substring(body->>'htmlContent' from 'freischalten\?t=([0-9a-f]+)') as tok from net.sent \gset
select test.ok(length(:'tok') = 48 and (select body->>'htmlContent' from net.sent) like '%new2@test%', 'e-mail shows the login and a 48-character one-time link');
select test.ok((select count(*) from approval_tokens where token_hash = :'tok') = 0, 'only the hash of the link is stored');
-- the operator opens the link without logging in
set role anon;
select test.login(null);
select test.ok((approval_info(:'tok')->>'name') = 'Taxi <b>Neu</b> & Co' and (approval_info(:'tok')->>'login') = 'new2@test', 'link shows the company without login');
select test.ok(approval_info(repeat('0', 48)) is null, 'wrong link shows nothing');
select test.throws($$select approve_with_token(repeat('0', 48), true)$$, 'ungültig', 'wrong link cannot approve');
select test.ok(approve_with_token(:'tok', true) = 'approved', 'link approves the company');
select test.throws(format($$select approve_with_token(%L, true)$$, :'tok'), 'schon benutzt', 'link works only once');
reset role;
select test.ok((select approved_at is not null from companies where name = 'Taxi <b>Neu</b> & Co'), 'company is approved');
select test.ok((select body->'to' from net.sent order by n desc limit 1) = '[{"email": "new2@test"}]'::jsonb
  and (select body->>'subject' from net.sent order by n desc limit 1) like '%freigeschaltet%', 'company gets the approval e-mail');
-- notify_to sends to the chosen address instead; rejecting by link deletes the registration
insert into platform_settings(key, value) values ('notify_to', 'aventra@test, second@test');
set role authenticated;
select test.login('e0000000-0000-0000-0000-000000000003');
insert into companies(name, tax_number) values ('Taxi Spam', '3/3/3');
reset role;
select test.ok((select body->'to' from net.sent order by n desc limit 1) = '[{"email": "aventra@test"}, {"email": "second@test"}]'::jsonb, 'notify_to decides who gets the e-mail');
select substring(body->>'htmlContent' from 'freischalten\?t=([0-9a-f]+)') as tok2 from net.sent order by n desc limit 1 \gset
set role authenticated;
select test.login('a0000000-0000-0000-0000-000000000002');
select test.ok(approve_with_token(:'tok2', false) = 'rejected', 'link rejects a registration (even with another login open)');
reset role;
select test.ok(not exists (select 1 from companies where name = 'Taxi Spam') and (select count(*) from approval_tokens where company_id not in (select id from companies)) = 0, 'rejected registration and its link are gone');
select test.login('d0000000-0000-0000-0000-000000000001');
select count(*) as before_upd from net.sent \gset
update companies set phone = '0711' where name = 'Taxi Ohne Absender';
select test.ok((select count(*) from net.sent) = :'before_upd'::int, 'no e-mail for other updates');
reset role;
create or replace function net.http_get(url text, params jsonb default '{}', headers jsonb default '{}', timeout_milliseconds int default 5000)
  returns bigint language sql as $$ insert into net.sent(url, body, headers) values (url, null, headers) returning 1::bigint $$;
select test.ok(brevo_keepalive(), 'weekly keep-alive uses the Brevo key');
select test.ok((select url from net.sent order by n desc limit 1) like 'https://api.brevo.com/v3/smtp/statistics/%'
  and (select headers->>'api-key' from net.sent order by n desc limit 1) = 'test-key', 'keep-alive only reads statistics');
set role authenticated;
select test.throws($$select brevo_keepalive()$$, 'permission denied', 'keep-alive cannot be called through the API');
reset role;
select test.ok(true, 'ALL DATABASE TESTS PASSED');
