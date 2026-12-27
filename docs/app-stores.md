# Taxi Rechnung in Google Play and the Apple App Store

The store apps are built with **Capacitor** from the same code as the website (`npm run build:native`).
The app files live **inside** the apps, so a change on the website does **not** reach the store apps by itself:
after a change, run the two GitHub workflows again and upload the new versions (see "Updates" at the end).

The website https://meinerechnungs.de must still stay online: customers open the payment links and
QR codes there, and both stores link to the privacy policy and the account-deletion page.

| | Android (Google Play) | iPhone (App Store) |
|---|---|---|
| Account | Play Console **organization** account of Ahmed & Sumbul GbR (transferred from the personal account, see A7) | Apple Developer Program (99 EUR / year) |
| Built by | GitHub Actions → "Android app (Google Play)" | GitHub Actions → "iPhone app (App Store)" (Mac in the cloud) |
| App ID | `de.meinerechnungs.app` (never change) | `de.meinerechnungs.app` (never change) |
| Before going public | Google review (the 12-tester rule is only for new personal accounts) | Review only (TestFlight optional) |

Store graphics and screenshots: `docs/play-store/`.

**Secrets:** keys, certificates and passwords only go into **GitHub → Settings → Secrets and variables → Actions**
and your password manager. Never into the repository, a chat or an e-mail.

---

# Part A – Android (Google Play)

## A1 – Upload key (once, about 5 minutes, in WSL / Ubuntu)

```bash
sudo apt install -y openjdk-21-jdk-headless
cd ~
keytool -genkeypair -v -keystore taxirechnung-upload.keystore -alias taxirechnung \
  -keyalg RSA -keysize 2048 -validity 10000
```

keytool asks for a password (type it, it stays invisible) and your name. Use `Ansar Ahmad`,
organization `Aventra Solutions`, country `DE`. Press Enter when it asks for a separate key password,
so key and keystore share one password.

Save `taxirechnung-upload.keystore` and the password in two safe places (USB stick + password manager / Google Drive).
Without it you cannot publish updates until Google support resets the key.

Copy the file as text for GitHub:

```bash
base64 -w0 ~/taxirechnung-upload.keystore | clip.exe
```

## A2 – GitHub secrets (once)

GitHub → repository → **Settings → Secrets and variables → Actions → New repository secret**:

| Name | Value |
|---|---|
| `ANDROID_KEYSTORE_BASE64` | paste (Ctrl+V) from A1 |
| `ANDROID_KEYSTORE_PASSWORD` | your keystore password |
| `ANDROID_KEY_ALIAS` | `taxirechnung` |
| `ANDROID_KEY_PASSWORD` | the same password |

## A3 – Build the app

GitHub → **Actions → Android app (Google Play) → Run workflow** → version `1.0.0` → **Run**.
After about 5 minutes, open the finished run and download the artifact (a ZIP with the `.aab` inside).

## A4 – Create the app in Play Console

**Create app** → App name `Taxi Rechnung`, language **German – de-DE**, **App**, **Free**, then tick the declarations.

### Store listing (Grow users → Store presence → Main store listing)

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
> Anbieter: Ahmed & Sumbul GbR, Altbach – Impressum und Datenschutz in der App.

**Graphics:** upload from `docs/play-store/`
- App icon: `app_icon_512.png`
- Feature graphic: `feature_graphic_1024x500.png`
- Phone screenshots: the five `screenshot_*.png` files (new design, 27.12.2026)

**Category:** Business · **Email:** `aventrasolutions2@gmail.com` · **Website:** https://meinerechnungs.de

### App content (Policy → App content)

| Section | Answer |
|---|---|
| Privacy policy | `https://meinerechnungs.de/#/legal/datenschutz` |
| Ads | No ads |
| App access | "All or some functionality is restricted" → add a **test login** (see below) |
| Content rating | Category "Utility, productivity, communication or other" → answer **No** to everything → PEGI 3 |
| Target audience | **18 and over** only |
| News app | No |
| Data safety | see table below (account creation: username and password) |
| Government app | No |
| Financial features | None of the listed features (the app writes invoices; it does not move money, give loans or trade) |
| Health | No |
| Advertising ID | No |

**Test login for Google's reviewers:** register a spare e-mail address (for example a new Gmail address) in the app
with the company name "Google Play Review (Test)" and approve it with the link in the registration e-mail
(aventrasolutions2@gmail.com). Enter that e-mail and password under "App access" with the note
"Company is already approved. Create an invoice with the + button." Never use a real company's login.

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

## A5 – Closed test: 12 testers for 14 days (only personal accounts – not needed after the transfer, A7)

1. **Test and release → Testing → Closed testing → Create track.**
2. Under **Testers**, add a list of at least **12 Gmail addresses** (each tester needs an Android phone).
3. **Create new release** → upload the `.aab` from A3 → release name `1.0.0` → **Save → Review → Start rollout**.
4. Copy the **opt-in link** and send it to all testers. Each tester opens it, taps **Become a tester** and installs the app from Play.
5. Testers must stay in the test for **14 days in a row** and open the app regularly.
6. Ship at least one small update during the test (run A3 again, upload the new `.aab`) and note what changed.

## A6 – Production

After 14 days: **Dashboard → Apply for production**. Answer the questions about the test honestly.
Google usually decides within about 7 days. Then create a production release with the newest `.aab`.

## A7 – Transfer to the organization account of the GbR

Step by step in the Pünktly repository: `docs/STORE.md` section 7. Short: new account verified → both registration transaction IDs →
transfer request from the personal account → accept in the new one → upload the newest `.aab` + pictures → production release.

---

# Part B – iPhone (Apple App Store)

## B1 – Apple Developer Program (once, 1–2 days)

https://developer.apple.com/programs/enroll → enroll as an **individual** with your Apple ID
(2-step verification must be on). Fee: 99 EUR per year. Wait for the confirmation e-mail.

Your **Team ID** (10 characters) is under developer.apple.com → **Account → Membership details**.

## B2 – App ID (once)

developer.apple.com → **Certificates, IDs & Profiles → Identifiers → +** → **App IDs → App** →
Description `Taxi Rechnung`, Bundle ID **Explicit** `de.meinerechnungs.app` → no extra capabilities → **Register**.

## B3 – Distribution certificate (once, in WSL / Ubuntu)

```bash
mkdir -p ~/ios-signing && cd ~/ios-signing
openssl genrsa -out dist.key 2048
openssl req -new -key dist.key -out dist.csr -subj "/CN=Ansar Ahmad/C=DE"
explorer.exe .
```

developer.apple.com → **Certificates → +** → **Apple Distribution** → upload `dist.csr` → download `distribution.cer`
into the same folder (the Explorer window). Then:

```bash
cd ~/ios-signing
openssl x509 -in distribution.cer -inform DER -out dist.pem -outform PEM
openssl pkcs12 -export -legacy -inkey dist.key -in dist.pem -out dist.p12
base64 -w0 dist.p12 | clip.exe
```

The last-but-one command asks for an export password: choose one and keep it. The base64 text is now in the clipboard.

## B4 – Provisioning profile (once a year)

developer.apple.com → **Profiles → +** → **App Store Connect** → App ID `de.meinerechnungs.app` →
the certificate from B3 → name `Taxi Rechnung App Store` → **Generate → Download**. Then in WSL:

```bash
base64 -w0 /mnt/c/Users/admin/Downloads/Taxi_Rechnung_App_Store.mobileprovision | clip.exe
```

## B5 – App Store Connect API key (once)

appstoreconnect.apple.com → **Users and Access → Integrations → App Store Connect API → Team Keys → +** →
name `GitHub`, access **App Manager** → **Generate**. Note the **Key ID** and the **Issuer ID** (top of the page),
and **download the .p8 file** (only possible once).

## B6 – GitHub secrets (once)

| Name | Value |
|---|---|
| `APPLE_TEAM_ID` | Team ID from B1 |
| `IOS_DIST_P12_BASE64` | clipboard from B3 |
| `IOS_DIST_P12_PASSWORD` | export password from B3 |
| `IOS_PROFILE_BASE64` | clipboard from B4 |
| `ASC_KEY_ID` | Key ID from B5 |
| `ASC_ISSUER_ID` | Issuer ID from B5 |
| `ASC_KEY_P8` | open the .p8 file in Notepad and paste the whole text |

Afterwards delete `~/ios-signing` and the downloaded files, or move them to your USB stick.

## B7 – Create the app in App Store Connect

appstoreconnect.apple.com → **Apps → + → New App** → platform **iOS**, name `Taxi Rechnung`,
primary language **German**, bundle ID `de.meinerechnungs.app`, SKU `taxirechnung`, full access.

## B8 – Build and upload

GitHub → **Actions → iPhone app (App Store) → Run workflow** → version `1.0.0`.
After about 15 minutes the build appears in App Store Connect under **TestFlight** (processing takes another 10–30 minutes).

## B9 – Store page and review

**Seller name:** with an individual Apple account, the App Store shows your **legal name (Ansar Ahmad)** as the seller.
A brand name like "Aventra Solutions" is only possible with an organization account (registered company + D-U-N-S number).

**EU trader status** (App Store Connect → Business → or the prompt on first login): **not a trader** (free app, no ads, no purchases).

**App Information**
- Name: `Taxi Rechnung`
- Subtitle (30): `Rechnungen für Taxiunternehmen`
- Category: **Business**, secondary **Productivity**
- Content rights: no third-party content
- Age rating: answer **None / No** to every question → **4+**

**Pricing and Availability:** Free, Germany (or all countries).

**App Privacy** – privacy policy URL `https://meinerechnungs.de/#/legal/datenschutz`.
Data is collected, all **linked to the user**, **not used for tracking**, purpose **App Functionality**:
- Contact Info: **Name**, **Email Address**, **Phone Number**, **Physical Address**
- Financial Info: **Other Financial Info** (bank details, invoices)

Everything else (location, contacts, identifiers, usage data, diagnostics): **not collected**.

**Version 1.0.0**
- Screenshots: 6.9" iPhone (1320 × 2868) – the five files in `docs/app-store/`.
- Promotional text (170):
  > Taxi-Rechnung in Sekunden erstellen und per WhatsApp oder E-Mail senden – 7 % oder 19 % USt automatisch, Sammelrechnung und QR-Code für die Überweisung.
- Description:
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
- Keywords (100): `Quittung,Mietwagen,Beleg,GoBD,XRechnung,E-Rechnung,Fahrt,Umsatzsteuer,Fahrer,Fahrgast,Krankenfahrt`
- Support URL: `https://meinerechnungs.de/#/legal/impressum` · Marketing URL: `https://meinerechnungs.de`
- Copyright: `2026 Ansar Ahmad`
- Build: choose the build from B8 (it appears after processing).

**App Review Information**
- Sign-in required: **yes** → the approved test login (same as for Google; never a real company's login).
- Contact: your name, phone, `aventrasolutions2@gmail.com` (only Apple sees it).
- Notes:
  > Invoicing app for taxi companies in Germany (German UI). New companies must be approved by the operator; the demo login above belongs to an approved test company, so all features are available. To try it: tap "+", choose a customer, enter a trip and price, tap "Rechnung erstellen", then "Teilen / Senden" to share the PDF. Account deletion: "Firma" tab → "Konto" → "Konto löschen". The app has no in-app purchases, ads or tracking.

Then **Add for Review → Submit to App Review**. Apple usually answers within 1–2 days.

**If Apple rejects under 4.2 (minimum functionality):** reply in App Review that the app creates legally compliant invoices
(sequential numbering, VAT, XRechnung), works with the native share sheet and file export, and that companies use it daily; send Claude the message.

---

# Updates

1. Change the code, upload the website to GoDaddy as usual.
2. Store apps: run **Android app** and **iPhone app** in GitHub Actions with a higher version (e.g. `1.0.1`).
3. Play Console: new release with the new `.aab`. App Store Connect: new version, choose the new build, submit.

The build numbers count up by themselves (GitHub run number), so Google and Apple always accept the upload.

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
