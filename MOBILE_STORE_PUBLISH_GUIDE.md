# Vardaan Health — Play Store & App Store Publishing Guide

This repository is packaged for **both** native app stores (**Google Play Store** & **Apple App Store**) via **Capacitor** and as an installable **Progressive Web App (PWA)** / **Trusted Web Activity (TWA)**.

- **App Name:** Vardaan Health (Short Name: `Vardaan`)
- **Bundle / Package ID:** `com.vardaanhealthservice.app`
- **Production Domain:** `https://vardaanhealthservice.com`
- **Privacy Policy URL (required by both stores):** `https://vardaanhealthservice.com/privacy`
- **Support Email / Phone:** `vardaanhealthcare4@gmail.com` · `+91 98613 12048`

---

## 1. Before You Build Store Binaries (Important Backend Step)

Your Vardaan Health web app calls Express backend routes (`/api/auth/*`, `/api/maps/*`, `/api/whatsapp/*`).
When publishing the native Android/iOS wrapper, deploy your Node/Express app to your HTTPS domain (`https://vardaanhealthservice.com`) and set `server.url` in `capacitor.config.ts`:

```ts
server: {
  url: 'https://vardaanhealthservice.com',
  cleartext: false,
  androidScheme: 'https',
}
```

Then run:

```bash
npm run mobile:sync
```

This builds `dist/` and syncs assets + configuration into both `/android` and `/ios`.

---

## 2. Publish to Google Play Store (Android `.aab`)

### Option A — Native Capacitor Android Project (`/android`) [Recommended]

1. Install **Android Studio** (Jellyfish or newer) with Android SDK 34/35.
2. Open the pre-configured Android project:
   ```bash
   npm run mobile:sync
   npm run mobile:android
   ```
3. In Android Studio:
   - Go to **Build → Generate Signed App Bundle / APK…**
   - Select **Android App Bundle (.aab)** (required by Google Play Store).
   - Create/select your upload keystore (`.jks`) and keep the keystore + passwords backed up safely.
   - Choose the `release` build variant to generate `android/app/release/app-release.aab`.
4. Upload `app-release.aab` in **Google Play Console → Testing / Production → Create new release**.
5. Copy your **App signing key certificate SHA-256 fingerprint** from Play Console (**Setup → App signing**) and replace `REPLACE_WITH_GOOGLE_PLAY_APP_SIGNING_SHA256_FINGERPRINT` in `public/.well-known/assetlinks.json`, then redeploy your server.
6. Complete Play Console **Data Safety** & **Health Apps Declaration** using your Privacy Policy URL: `https://vardaanhealthservice.com/privacy`.

### Option B — Lightweight Play Store TWA (Bubblewrap)

Because this app ships a complete Web App Manifest (`/manifest.webmanifest`), Service Worker, maskable 512×512 PNG icon, and `/.well-known/assetlinks.json`:

```bash
npx @bubblewrap/cli init --manifest https://vardaanhealthservice.com/manifest.webmanifest
npx @bubblewrap/cli build
```

Upload the generated `.aab` to Google Play Console.

---

## 3. Publish to Apple App Store (iOS `.ipa`)

1. On a Mac with **Xcode 15+** and an active **Apple Developer Program** account:
   ```bash
   npm run mobile:sync
   npm run mobile:ios
   ```
2. In Xcode:
   - Select the **App** target → **Signing & Capabilities**.
   - Choose your **Apple Developer Team** and confirm **Bundle Identifier** is `com.vardaanhealthservice.app`.
   - Confirm the official Vardaan Health Care 1024×1024 app icon is loaded in `Assets.xcassets → AppIcon` (also stored at `public/app-store-icon-1024x1024.png`).
   - Confirm `Info.plist` purpose strings (`NSLocationWhenInUseUsageDescription`, `NSCameraUsageDescription`, `NSPhotoLibraryUsageDescription`) and `LSApplicationQueriesSchemes` (`upi`, `phonepe`, `tez`, `paytmmp`, `whatsapp`).
3. Select **Any iOS Device (arm64)** → **Product → Archive**.
4. In Xcode Organizer, click **Distribute App → App Store Connect → Upload**.
5. Replace `REPLACE_WITH_APPLE_TEAM_ID` in `public/.well-known/apple-app-site-association` with your 10-character Apple Team ID and redeploy.
6. In **App Store Connect**, attach the uploaded build, set Privacy Policy URL to `https://vardaanhealthservice.com/privacy`, provide a test customer mobile + strong password in **App Review Information**, and submit for review.

---

## 4. Pre-Included Store Assets & Permissions

| Asset / File | Purpose |
|---|---|
| `public/app-store-icon-1024x1024.png` | 1024×1024 opaque PNG for Apple App Store Connect |
| `public/pwa-512x512.png` | 512×512 hi-res PNG for Google Play Store listing & PWA |
| `public/pwa-maskable-512x512.png` | Safe-zone padded PNG for Android adaptive icons |
| `public/apple-touch-icon.png` | 180×180 PNG for iOS Home Screen |
| `public/.well-known/assetlinks.json` | Google Play TWA / Android App Links verification |
| `public/.well-known/apple-app-site-association` | Apple Universal Links verification |
| `android/app/src/main/AndroidManifest.xml` | Location, Camera, Internet & UPI/WhatsApp `<queries>` |
| `ios/App/App/Info.plist` | Location/Camera/Photo privacy strings & UPI/WhatsApp URL schemes |
