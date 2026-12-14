# Taxi Rechnung in Google Play

The Android app is a small wrapper (Trusted Web Activity) around https://meinerechnungs.de.
It always shows the live website, so **every website update is also an app update**. You only
upload a new app file to Google when the wrapper itself changes (icon, name, Android version).

Store graphics and screenshots are in `docs/play-store/`.

---

## Step 1 – Developer account (once, about 1–3 days)

1. Open https://play.google.com/console/signup with the Google account you want to use.
2. Choose **"Yourself"** (personal account).
3. Pay the one-time fee of **25 USD**.
4. Verify your identity (ID card or passport) and your phone number.
5. Google also asks you to confirm that you have an Android phone. Install the **Google Play Console** app on your phone and sign in.
6. Under "Trader status" (EU), choose **"Not a trader"**, because the app is free.

Wait until Google confirms the account by email.

## Step 2 – Make the app file (.aab) with PWABuilder (10 minutes)

1. Open https://www.pwabuilder.com, enter `https://meinerechnungs.de` and click **Start**.
2. Click **Package for stores**, then under **Android** click **Generate Package**.
3. Fill in:

   | Field | Value |
   |---|---|
   | Package ID | `de.meinerechnungs.app` (**can never be changed later**) |
   | App name | `Taxi Rechnung` |
   | Launcher name | `Taxi Rechnung` |
   | App version | `1.0.0` |
   | App version code | `1` (next upload: 2, 3, …) |
   | Host / Start URL | `meinerechnungs.de` / `/` |
   | Theme / background colour | `#111111` |
   | Signing key | **Create new** |

4. Click **Download**. You get a ZIP containing these files:
   - `*.aab` – the file you upload to Google
   - `signing.keystore` and `signing-key-info.txt` – **your key and its passwords**
   - `assetlinks.json`

5. **Save `signing.keystore` and `signing-key-info.txt` somewhere safe** (USB stick and your password manager).
   You need them for every future app update. Never send them to anyone or put them on GitHub.

## Step 3 – Create the app in Play Console

**Create app** → App name `Taxi Rechnung`, language **German – de-DE**, **App**, **Free**, then tick the declarations.

### Store listing (Grow → Store presence → Main store listing)

**App name:** Taxi Rechnung

**Short description** (max 80 characters):
> Rechnungen für Taxiunternehmen: in Sekunden erstellt, GoBD-konform, vom Handy.

**Full description:**
> Taxi Rechnung ist die Rechnungs-App für Taxi- und Mietwagenunternehmen in Deutschland.
>
> • Rechnung in Sekunden: Kunde wählen, Strecke und Preis eingeben, fertig
> • 7 % oder 19 % Umsatzsteuer automatisch nach Strecke (bis 50 km 7 %)
> • Sammelrechnung: mehrere Fahrten eines Kunden auf einer Rechnung
> • PDF per WhatsApp, E-Mail oder Drucker teilen
> • E-Rechnung (XRechnung) für Geschäftskunden
> • Fortlaufende Rechnungsnummern, Storno statt Löschen (GoBD)
> • Bezahlt/offen auf einen Blick, Zahlungserinnerungen
> • QR-Code für die Überweisung direkt auf das Firmenkonto
> • Fahrer-Zugänge per Einladungscode
> • Datensicherung als ZIP, CSV für den Steuerberater
>
> Die App ist kostenlos und enthält keine Werbung und kein Tracking.
> Neue Unternehmen werden nach der Registrierung vom Betreiber freigeschaltet.
>
> Anbieter: Ahmed & Sumbul GbR, Esslingen am Neckar – Impressum und Datenschutz in der App.

**Graphics:** upload from `docs/play-store/`
- App icon: `app_icon_512.png`
- Feature graphic: `feature_graphic_1024x500.png`
- Phone screenshots: the five `screenshot_*.png` files

**Category:** Business · **Email:** the operator email from the imprint · **Website:** https://meinerechnungs.de

### App content (Policy → App content)

| Section | Answer |
|---|---|
| Privacy policy | `https://meinerechnungs.de/#/legal/datenschutz` |
| Ads | No ads |
| App access | "All or some functionality is restricted" → add a **test login** (see below) |
| Content rating | Category "Utility, productivity, communication or other" → answer **No** to everything → PEGI 3 |
| Target audience | **18 and over** only |
| News app | No |
| Data safety | see table below |
| Government app | No |
| Financial features | None of the listed features (the app writes invoices; it does not move money, give loans or trade) |
| Health | No |
| Advertising ID | No |

**Test login for Google's reviewers:** create the account yourself in the app with a spare email address
(for example a new Gmail address). Use the company name "Google Play Review (Test)" and approve it in
**Firma → Freischaltung**. Enter that email and password under "App access". Never use your brother's real login.

### Data safety

| Question | Answer |
|---|---|
| Does your app collect or share user data? | **Yes** |
| Is all data encrypted in transit? | **Yes** |
| Can users request that their data is deleted? | **Yes** – Delete-account URL: `https://meinerechnungs.de/#/legal/konto-loeschen` |
| Shared with third parties? | **No** (Supabase and GoDaddy only process the data for us) |

Data that is **collected** (all: required, not optional, purpose **App functionality** + **Account management**, not processed ephemerally):

- Personal info: **Name**, **Email address**, **Address**, **Phone number**
- Financial info: **Other financial info** (bank details and invoices)

Do **not** tick location, photos, contacts, device IDs, app activity or diagnostics: the app collects none of them.

## Step 4 – Closed test: 12 testers for 14 days (required for new personal accounts)

1. **Test and release → Testing → Closed testing → Create track.**
2. Under **Testers**, add a list of at least **12 Gmail addresses**. For example: your brother, the drivers, friends and family. Each tester needs an Android phone.
3. **Create new release** → upload the `.aab` → release name `1.0.0` → **Save → Review → Start rollout**.
4. Copy the **opt-in link** and send it to all testers. Each tester must open the link, tap **Become a tester** and install the app from Play.
5. The testers must stay in the test for **14 days in a row**. Ask them to open the app regularly, and send feedback through the Play Store.
6. Ship at least one small update during the test, and write down what changed. Google asks about this later.

## Step 5 – Remove the browser bar (Digital Asset Links)

Google re-signs the app. As long as the website doesn't know Google's key, the app shows a small address bar at the top.

1. Play Console → **Test and release → App integrity → App signing**.
2. Copy both **SHA-256 certificate fingerprints**: the "App signing key" and the "Upload key".
3. Send both fingerprints to Claude. They are public, so this is safe. Claude adds them to `public/.well-known/assetlinks.json`, and they go live with the next website upload.

Check: https://meinerechnungs.de/.well-known/assetlinks.json must show the fingerprints.
After that, uninstall and reinstall the app on the phone, and the bar is gone.

## Step 6 – Production

After 14 days: **Dashboard → Apply for production**. Answer the questions about the test honestly (who tested, what feedback came in, what changed).
Google usually decides within about 7 days. After approval, create a production release with the same `.aab` (or a newer one).

---

## Account deletion by email (operator)

The deletion page also lets people request deletion by email. To do it by hand:

1. Supabase → **Storage → archive**: delete the folder named after the company ID (if there is one).
2. Supabase → **SQL Editor** (replace the email):

```sql
begin;
select set_config('app.account_deletion', 'on', true);
delete from invoices  where company_id in (select c.id from companies c join auth.users u on u.id = c.owner_id where u.email = 'kunde@example.com');
delete from companies where owner_id in (select id from auth.users where email = 'kunde@example.com');
delete from auth.users where email = 'kunde@example.com';
commit;
```

3. Confirm the deletion to the customer by email.
