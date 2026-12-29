# Mint Daily Budget — Startup & Testing Guide

This guide explains how this app is developed, run, verified, and shipped on the user's real Android device.

---

## 1. Current Runtime Setup

- **Target Device:** Physical Android phone (no local Android Studio / Java / Android SDK installed on this Mac).
- **Installed App Type:** **Expo Development Build** (`--profile development` APK built via EAS Cloud Build) installed directly on the user's Android phone.
  - Because `modules/mint-notification-listener/` contains a native Kotlin `NotificationListenerService` for Venmo & Amex auto-capture, live OS notification listening runs in the **Expo Development Build** (and standalone `--profile preview` APKs), not Expo Go.
  - The JS bridge (`modules/mint-notification-listener/index.ts`) uses `requireOptionalNativeModule`, so the app still degrades gracefully in Expo Go if needed.

---

## 2. Day-to-Day Development Loop (JS / TS / UI / SQLite Changes)

Most changes (screens, components, themes, SQLite migrations, parsers, budget math, `react-native-reanimated` / `react-native-gesture-handler` gestures) are **pure JavaScript/TypeScript** and **do not require rebuilding the APK**.

1. Start the Expo dev server from the repo root:
   ```bash
   npx expo start --dev-client
   ```
   *(If the phone and Mac cannot reach each other over local Wi-Fi, use `npx expo start --dev-client --tunnel`, or plug in via USB and run `adb reverse tcp:8081 tcp:8081`.)*
2. Open **Mint Daily Budget** on the Android phone and connect to the dev server (or press `r` in the terminal to reload).
3. **Database Inspection (optional):** Press `Shift+M` in the Expo CLI terminal → **Open expo-sqlite** to inspect live tables in `mint-daily-budget.db`.

---

## 3. Verification Gate (Run Before Declaring Any Task Done)

Always run all three checks locally from the repo root:

```bash
npx tsc --noEmit
npx eslint .
npm test
```

- `npm test` runs Node's built-in test runner (`node --import ./tests/register-ts.mjs --test tests/*.test.mjs`) directly against TypeScript modules in `src/utils/` (budget math, date utilities, CSV parser/exporter, Venmo/Amex notification parser).
- To also verify the full Android Metro bundle compiles with zero missing imports (works offline/sandboxed):
  ```bash
  EXPO_NO_TELEMETRY=1 HOME=/tmp/expo-home npx expo export --platform android --output-dir /tmp/mint-budget-check && rm -rf /tmp/mint-budget-check
  ```

---

## 4. When & How to Rebuild the Android APK (EAS Cloud Build)

Only rebuild the APK when modifying native Kotlin code in `modules/mint-notification-listener/`, changing `app.json` native config/plugins, or adding a new native library not already compiled into the Development Build.

- **Development Build (hot reload + native modules):**
  ```bash
  npx eas-cli@latest build -p android --profile development
  ```
- **Standalone Daily-Driver APK (Release Hermes AOT, no laptop/Metro required, no debug permissions):**
  ```bash
  npx eas-cli@latest build -p android --profile preview
  ```
- **Google Play Store App Bundle (`.aab`):**
  ```bash
  npx eas-cli@latest build -p android --profile production
  ```

### Android Sideload & Notification Access Notes
- If tapping **Install** on Chrome's downloaded `.apk` toast does nothing, open the `.apk` from Android's **Files → Downloads** app (or install over USB with `adb install ~/Downloads/application-*.apk`).
- On Android 13+, sideloaded APKs require unlocking **Restricted settings** once before Android allows enabling Notification Access:
  1. Android **Settings → Apps → Mint Daily Budget → ⋮ (top-right) → Allow restricted settings**
  2. Then in **Mint Daily Budget → Settings → Venmo & Amex Auto-Capture → Enable Access**, toggle **Mint Daily Budget Auto-Capture** ON.
- Debug/Development builds prompt for local network / nearby devices discovery (`expo-dev-launcher` mDNS + React Native `ACCESS_LOCAL_NETWORK`); this lives strictly in `src/debug/AndroidManifest.xml` and is stripped from `--profile preview` and `--profile production` builds.

---

## 5. Data Privacy & Git Hygiene

- **Never commit** personal financial exports (`.csv`) or local SQLite databases (`.db`, `.db-shm`, `.db-wal`). These patterns are blocked in `.gitignore`.
- **SQLite Migrations:** Never delete or reset the user's database when adding columns/tables. Increment `CURRENT_SCHEMA_VERSION` in `src/db/migrations.ts` and add an additive `if (row.user_version < N)` block inside `db.withTransactionAsync(...)` so existing data upgrades in place.
