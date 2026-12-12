# Dimts

Dimts (ድምጽ, "voice") is a calling app for Ethiopian languages. Two people talk, both approve the recording after the call, and approved recordings become speech data that can be licensed to AI companies. Speakers share what a buyer pays, 50/50, and cash out to telebirr.

This repository is the **test build**. The server runs on a laptop. Phones connect to it over the same Wi-Fi (no internet needed), or from anywhere over the internet through a free Cloudflare tunnel, without a public IP address (see [Test over the internet](#test-over-the-internet-no-public-ip)).

```
 Phone A ──Wi-Fi──┐                     ┌── Admin console (laptop browser)
                  ├── Dimts server ─────┤
 Phone B ──Wi-Fi──┘   (laptop, :8080)   └── data/  recordings, database
 Phone A ◄────── call audio, phone to phone over Wi-Fi (WebRTC) ──────► Phone B
```

| Folder | What it is |
| --- | --- |
| `server/` | Node.js server: accounts, consent records, call matching and signaling, uploads, quality check, dataset, buyer licensing, wallet, telebirr payouts, admin console |
| `app/` | Android app (Capacitor). The screens are in `app/www/`, the Android project in `app/android/` |
| `.github/workflows/android-apk.yml` | Builds the installable APK on every push to `main` |

## How a call works

1. A speaker taps **Find someone to talk to** (or calls a friend by username). The server matches two people who chose the same language, preferring people who share topics, have complementary styles (a storyteller with a listener) and have not talked in the last day. Both see each other's "about me" and shared topics, then accept.
2. The phones connect to each other directly. **Each phone records only its own speaker.** The call screen shows story prompts from the shared topics (in Amharic too for Amharic calls), with **Next idea** to move on.
3. When the call ends, both see **Approve this call for licensing?** Each decision is saved as a consent record (time, form version, screen version, device).
4. If either speaker declines, the recording is deleted from both phones and never sent.
5. If both approve, each phone uploads its own track to the server. Until then the recording stays on the phone.
6. The server checks the call: length, loudness, how much of each track is speech. Each track is converted to 16 kHz mono WAV, the delivery format buyers expect.
7. Accepted calls wait for a buyer. In the admin console you license a batch to a buyer (a test action). Both speakers are paid 50/50 of the per-hour rate.
8. Speakers cash out to telebirr from the Wallet tab (minimum ETB 200).

## Speaker profile and consent

Sign-up has three steps:

1. **About you:** name, username, telebirr number, PIN, language, dialect, region, age range, gender.
2. **Your stories:** a short "about me", personality (outgoing, reserved, in between), conversation style (storyteller, good listener, asks questions, makes people laugh) and 2 to 8 topics, from family and childhood to coffee and neighbours. These drive matching and the prompts during calls. The topics also label each call in the dataset. "About me" is shown only to matched speakers and is never sent to buyers.
3. **Consent:** the speaker reads the form in English, Amharic, Afaan Oromo, Tigrinya or Somali and ticks five boxes. The language they read it in is saved with their account and with every consent record.

The translations in `app/www/consent.js` are drafts. Have each one checked by a native-speaking translator, and the form by a lawyer, before real use. Story prompts are in `server/src/topics.js`.

## Run a test

### 1. Start the server on the laptop

Needs [Node.js 22.13 or newer](https://nodejs.org). ffmpeg is optional but recommended: with it, the quality check analyses the audio and makes the WAV files.

```bash
cd server
npm install
npm start
```

It prints the address to type into the phones, for example:

```
Dimts server on port 8080
  Phones: enter one of these addresses in the app → 192.168.1.20:8080
  Admin console: http://localhost:8080/admin  (PIN 1234, change with ADMIN_PIN)
```

**Windows:** when the firewall asks, allow Node.js on **private networks**, or the phones cannot connect. The server also runs a small audio relay on UDP port 3478 (see below), which this same permission covers.
Use a Wi-Fi network without "client isolation" (guest networks often block phones from reaching each other). A home router or a phone hotspot that the laptop and both phones join works well.

**Ubuntu/Linux:** if the firewall is on (`sudo ufw status` says `active`), open the server and relay ports:

```bash
sudo ufw allow 8080/tcp
sudo ufw allow 3478/udp
sudo ufw allow 49152:65535/udp
```

**How call audio travels.** Phones first try to send audio straight to each other (WebRTC), using the laptop's TURN relay on UDP 3478 if needed. Many routers block phone-to-phone traffic ("client isolation"), and some block UDP to the laptop too. So if there is no direct connection after 6 seconds, both phones automatically send the audio **through the server**, over the same connection the app already uses (about 128 kbit/s each way). This works on any network where the app can reach the server, including through a Cloudflare tunnel. The call screen shows the route: `host` (direct), `relay` (laptop TURN) or `through the server`. **Profile → Always send call audio through the server** skips the 6-second wait.

Each phone records its own microphone, whichever route the audio takes. With the loudspeaker on, some of the other person's voice can leak into the recording; the earpiece or headphones give cleaner tracks.

### 2. Install the app on two Android phones

Download the APK from this repository's **Releases** page (or from the latest run under **Actions → Build Android APK → Artifacts**), copy it to each phone and open it. Allow "Install unknown apps" when asked. Android 8.0 or newer.

### 3. Test

1. Open Dimts on each phone and enter the server address.
2. Create an account on each phone (use different phone numbers), and accept the consent form.
3. Put the phones in separate rooms. On both, choose the same language and tap **Find someone to talk to**, then **Accept**.
4. Talk for at least the minimum length (1 minute in this test build), then **End call**.
5. Approve on both phones. Watch the call appear in the admin console with both recordings; you can play them there.
6. In the admin console, **License a batch** for that language. Both phones show the payment.
7. On a phone, open **Wallet** and send the money to telebirr (simulated unless you configure the real gateway).
8. Try a call where one person declines: it is deleted on both sides.

Recordings are saved in `server/data/recordings/<call id>/`, and the database in `server/data/dimts.db`.

## Test over the internet (no public IP)

You need two things: a way for phones to reach the laptop's server, and a relay for call audio between phones on different networks.

### 1. Reach the server: Cloudflare Tunnel (free, no account needed for a test)

Install `cloudflared` on the laptop ([downloads](https://developers.cloudflare.com/cloudflare-one/networks/connectors/cloudflare-tunnel/downloads/); on Windows `winget install --id Cloudflare.cloudflared`). With the server running, open a second terminal:

```bash
cloudflared tunnel --url http://localhost:8080
```

It prints an address like `https://three-random-words.trycloudflare.com`. Type that full address into the app's server screen on each phone. Phones can now be on any Wi-Fi or on mobile data.

- The quick-tunnel address changes every time you restart `cloudflared`. For a fixed address, create a named tunnel with a free Cloudflare account and your own domain.
- The admin console is reachable through the tunnel too, so **set your own `ADMIN_PIN`**.

### 2. Relay call audio: TURN (optional)

Without anything else, calls over the internet fall back to sending audio through the server via the tunnel, which works but adds a little delay. A TURN relay lets phones exchange audio over a faster path.

On the same Wi-Fi, phones talk directly. On different networks they first try to connect directly using STUN, which is on by default. Mobile networks often block that, so add a TURN relay. The server hands out relay credentials for each call; nothing changes in the app.

**Cloudflare Realtime TURN** (recommended). In the Cloudflare dashboard, go to Realtime → TURN and create a TURN key. Then start the server with:

```bash
CF_TURN_KEY_ID=...  CF_TURN_API_TOKEN=...  npm start
```

Cloudflare's current pricing gives the first 1,000 GB a month free, then $0.05 per GB. A relayed voice call uses very roughly 20–40 MB an hour.

**Any other TURN server** (your own coturn, Metered, etc.):

```bash
TURN_URLS=turn:turn.example.com:3478,turns:turn.example.com:5349 TURN_USERNAME=... TURN_CREDENTIAL=... npm start
```

When the server starts it prints `call relay: cloudflare-turn`, `turn` or `stun-only`.

## Settings

Set these as environment variables before `npm start`.

| Variable | Default | Meaning |
| --- | --- | --- |
| `PORT` | `8080` | Server port |
| `ADMIN_PIN` | `1234` | PIN for the admin console. Change it. |
| `MIN_CALL_SEC` | `60` | Minimum paid call length. Use `600` (10 minutes) for the real rule. |
| `MAX_CALL_SEC` | `7200` | Calls end automatically after this |
| `MIN_WITHDRAW_ETB` | `200` | Minimum telebirr cash-out |
| `DATA_DIR` | `server/data` | Where recordings and the database are kept |
| `TELEBIRR_MODE` | `simulator` | `simulator` or `telebirr` |
| `CF_TURN_KEY_ID`, `CF_TURN_API_TOKEN` | none | Cloudflare TURN relay for calls over the internet |
| `TURN_URLS`, `TURN_USERNAME`, `TURN_CREDENTIAL` | none | Any other TURN relay |
| `STUN_URLS` | Cloudflare and Google STUN | Comma-separated STUN servers |
| `LAN_TURN` | on | Set to `0` to turn off the relay on the laptop |
| `LAN_TURN_PORT` | `3478` | UDP port of the laptop relay |
| `LAN_TURN_ADDRESS` | detected | Address phones use for the laptop relay, if detection picks the wrong one |

Per-language pay rates (ETB per accepted hour, both speakers together) are in `server/src/config.js`.

## telebirr

Speakers are paid with a **business-to-customer transfer** from the Dimts merchant account to their telebirr number.

- **`simulator` (default):** a withdrawal completes after a moment with a `SIM…` reference. Use this for local tests.
- **`telebirr`:** `server/src/telebirr.js` gets a fabric token and sends an RSA-signed request, following the pattern in telebirr's public mini app documentation. The B2C transfer endpoint and its field names are **not** in the public documentation. Before going live, get Ethio telecom's B2C documentation and credentials, then confirm the endpoint and `biz_content` fields in `payout()`.

```
TELEBIRR_MODE=telebirr
TELEBIRR_BASE_URL=          # gateway URL from Ethio telecom
TELEBIRR_FABRIC_APP_ID=
TELEBIRR_APP_SECRET=
TELEBIRR_MERCHANT_APP_ID=
TELEBIRR_SHORT_CODE=
TELEBIRR_PRIVATE_KEY_PATH=  # your RSA private key (PEM), public key registered with telebirr
TELEBIRR_PUBLIC_KEY_PATH=   # telebirr's public key, to verify notifications
TELEBIRR_PAYOUT_PATH=       # B2C endpoint path
TELEBIRR_NOTIFY_URL=        # https://<your server>/api/telebirr/notify
TELEBIRR_SIGN_PADDING=pss   # or pkcs1, whichever Ethio telecom's sample code uses
```

If a transfer fails, the amount goes back to the speaker's wallet automatically.

## Build the APK yourself

GitHub Actions builds it on every push to `main`. To build on your own computer you need Node.js 24, JDK 21 and the Android SDK (Android Studio installs it):

```bash
cd app
npm install
npx cap sync android
cd android && ./gradlew assembleDebug
# → app/android/app/build/outputs/apk/debug/app-debug.apk
```

You can also try the app in a desktop browser while the server runs: open `http://localhost:8080/app/`.

## Troubleshooting calls

Each phone sends a connection report during and after every call. Open the call in the admin console and expand **Connection report**, or read the `[diag]` lines in the server window.

| Report shows | Meaning | Fix |
| --- | --- | --- |
| `connected · host` and bytes received | Direct Wi-Fi link works | — |
| `connected · relay` and bytes received | Audio goes through the laptop relay | — |
| `failed`, candidates `host,srflx`, `0 relay servers` | Phones cannot reach each other and no relay was offered | Update the server; make sure `call relay:` at start-up says `laptop relay` |
| `failed` with relay servers offered | The relay port is blocked | Nothing to do: the call switches to audio through the server. To use the relay, open UDP 3478 and 49152–65535 on the laptop |
| `server-audio` with bytes received | Audio went through the server | — |
| `connected` but `received 0 KB` | Audio is not being sent | Check the microphone permission on the sending phone |

## Tests

```bash
cd server && npm test
```

Runs two simulated phones through registration (with profile, topics and consent language), topic-based matching, a call, both approving, upload, quality check, a declined call, a too-short call, licensing, 50/50 payment and a telebirr withdrawal.

## Not in this test build yet

- **Personal data removal** (beeping out names and numbers) needs Amharic and Oromo speech recognition. It is marked for manual review in the quality check.
- **Internet calls need a TURN relay** (see above); without one, calls between different networks often fail to connect.
- **The consent form and its translations are drafts** until a native-speaking translator and a lawyer in Ethiopia have reviewed them. The app's own screens are in English for now.
- **The APK is a debug build**, signed with a debug key. A Play Store release needs a release signing key.
- The admin console's **License a batch** is a stand-in for a real buyer order.
