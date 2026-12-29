# The iOS and Android apps

> This replaces the earlier note about a React Native / Expo app in a
> `yaticorp-lms-mobile` folder; that folder is not part of this repository.
> The apps described here are built from the two web apps themselves.

The LMS ships as one native app, built with
[Capacitor](https://capacitorjs.com): the student site is the app, and the
admin site travels inside the same bundle under `/admin/`, reached from the
"Admin sign in" link on the app's sign-in screen (and back again from the
admin's). The same React code as the websites, in a native shell with a real
store listing and native access to the microphone, camera, files and the
system browser. A change to either website is a change to the app, taken
across with one command.

| App | Built from | Bundle / package id | Native projects |
|---|---|---|---|
| Yaticorp LMS | `yaticorp-lms-student` (+ `yaticorp-lms-admin` under `/admin/`) | Android `com.yaticorp.x3`, iOS `com.yaticorp.lms` | `yaticorp-lms-student/ios/`, `yaticorp-lms-student/android/` |

The server does not become an app. The app calls the public API over HTTPS,
exactly as the websites do.

## 1. One-time setup on a Mac

Install, in this order:

1. **Xcode** from the Mac App Store (iOS). Open it once and accept the
   licence, then in a terminal: `sudo xcode-select -s /Applications/Xcode.app`.
2. **Android Studio** from developer.android.com (Android). On first launch
   let its setup wizard install the Android SDK, platform tools and an
   emulator image. It bundles the Java runtime the builds need.
3. In each app folder: `npm install`.

CocoaPods is not needed: the iOS projects use Swift Package Manager.

## 2. Point the apps at the live backend

A phone cannot reach `localhost`. Each app reads its API base from
`.env.mobile` when built for the app:

```
yaticorp-lms-student/.env.mobile   VITE_API_URL=https://api.learn.yaticorp.in/api
yaticorp-lms-admin/.env.mobile     VITE_API_URL=https://api.learn.yaticorp.in/api
                                   VITE_STUDENT_URL=https://learn.yaticorp.com
```

Those are the live hosts (the same API the websites use). `.env.mobile` is
git-ignored, like every `.env` file, so on a fresh checkout copy the
committed `.env.mobile.example` from each folder to `.env.mobile` and put
these values in before the first build. Inside the app the admin's links to
the student side go to the bundle's own root, not to `VITE_STUDENT_URL`
(`src/utils/studentUrl.js`); the variable only serves pictures that were
saved as website links. The API already allows the app origins (`capacitor://localhost` on
iOS, `https://localhost` on Android) in its CORS rule, so nothing changes on
the server per app.

## 2a. Testing against the API on your own Mac

For a quick test on a phone on the same Wi-Fi, `.env.mobile` can point at
the API running on your Mac, for example `http://192.168.0.193:5000/api`.
That is plain http, which Android blocks from the app's https pages unless
two settings in `capacitor.config.json` allow it:

```
"server":  { "androidScheme": "https", "cleartext": true },
"android": { "allowMixedContent": true }
```

Without the second, the app reports "could not reach the server" although
the API is up. Remove both for store builds, which talk https.

## 3. Build the web app and hand it to the native projects

In `yaticorp-lms-student`:

```
npm run cap:sync
```

This builds the student site, then the admin site into `dist/admin/`, each
with its own `.env.mobile`, and copies the whole bundle into both native
projects. Run it after every change you want in the app.

## 4. Run on a simulator or a phone

```
npm run cap:ios        # opens the project in Xcode
npm run cap:android    # opens the project in Android Studio
```

Xcode: pick a simulator or your plugged-in iPhone at the top and press Run.
The first run on a real iPhone needs a signing team: Xcode → the `App`
target → Signing & Capabilities → Team. Android Studio: pick an emulator or
your plugged-in phone (with USB debugging on) and press Run.

## 5. Icons and splash screens

The icons and splash screens were generated from the mascot and the
wordmark with `@capacitor/assets`. To change them, replace the files in
`resources/` (`icon.png` 1024×1024, `icon-foreground.png`,
`icon-background.png`, `splash.png` 2732×2732, `splash-dark.png`) and run:

```
npm run cap:assets
```

## 6. Publishing

Both stores get the same web bundle. Build it first, after every change:

```
cd yaticorp-lms-student && npm run cap:sync
```

`capacitor.config.json` must have no `server.cleartext` and no
`android.allowMixedContent` (those are for Wi-Fi tests, §2a): the store
builds talk to the API over https only.

### Google Play

A signed release is built on this Mac without Android Studio (JDK 21 is found
with `java_home`, the SDK is Android Studio's at `~/Library/Android/sdk`; Gradle
is pinned to 8.14.3 in
`android/gradle/wrapper/gradle-wrapper.properties` — the Android plugin 8.13
does not run on Gradle 9):

```
cd yaticorp-lms-student/android
export JAVA_HOME=$(/usr/libexec/java_home -v 21) ANDROID_HOME=~/Library/Android/sdk
./gradlew bundleRelease     # app/build/outputs/bundle/release/app-release.aab  → upload to Play
./gradlew assembleRelease   # app/build/outputs/apk/release/app-release.apk     → install by hand
```

**Signing.** `android/keystore.properties` (git-ignored; see
`keystore.properties.example`) names the upload keystore and its passwords.
The keystore is outside the repository at `~/yaticorp-keys/yaticorp-upload.jks`
(alias `yaticorp-upload`), with a copy of `keystore.properties` beside it.
**Back both up** — a password manager plus an offline copy. Every update
must be signed with this key; Play App Signing can reset a lost upload key
only through a support request. Without the properties file a release
build is unsigned and Play refuses it.

**Each release:** bump `versionCode` (+1 on every upload, Play rejects a
repeat) and `versionName` in `android/app/build.gradle`.

**Play Console, first time** (one-off developer registration, then):

1. Create app → YATICORPX3, Education, free.
2. Store listing: title, short and full description from
   `docs/STORE_LISTING.md`; app icon `store/play/icon-512.png`; feature
   graphic `store/play/feature-graphic-1024x500.png`; at least two phone
   screenshots (take them on a phone running the release APK: PNG or JPG,
   9:16, between 320 and 3840 px on each side); tablet screenshots are
   optional.
3. App content: privacy policy `https://learn.yaticorp.com/privacy`; the
   data-safety form, ads (none), content rating questionnaire, target
   audience and the permissions declaration — answers in
   `docs/STORE_LISTING.md`.
4. Release → Testing → Internal testing → upload the `.aab`, add testers'
   Google accounts, install from the test link. A personal developer
   account must run a closed test (12 testers, 14 days) before it can
   apply for production access; an organisation account goes straight to
   Production.

### Apple App Store

Needs a Mac with **Xcode** (this Mac has only the command-line tools, so
the iOS project is prepared here and archived elsewhere) and an Apple
Developer Program membership.

1. `cd yaticorp-lms-student && npm run cap:sync && npm run cap:ios`.
2. In Xcode: the `App` target → Signing & Capabilities → your Team (Xcode
   makes the provisioning profile; bundle id `com.yaticorp.lms`). General →
   Version `1.0`, Build `1` (raise both for each release).
3. Pick "Any iOS Device (arm64)" → Product → Archive → Distribute App →
   App Store Connect → Upload.
4. App Store Connect: create the app with the same bundle id; listing text
   from `docs/STORE_LISTING.md`; screenshots for 6.7" and 6.5" iPhones and
   for the 12.9" iPad (the app runs on iPad — `TARGETED_DEVICE_FAMILY` is
   `1,2`; set it to `1` in Xcode to ship iPhone-only and skip the iPad
   shots); privacy policy URL; the App Privacy questionnaire; a demo
   card number for the reviewer in Review Notes. Export compliance is
   already answered in `Info.plist` (`ITSAppUsesNonExemptEncryption`
   = false). The microphone, speech recognition, camera and photo
   reasons are in `Info.plist` too.
5. Submit for review. The vendored speech plugin is a Swift package
   (`native-plugins/speech-recognition/Package.swift`), so iOS has the same
   native voice and microphone as Android; `cap sync` lists it in
   `ios/App/CapApp-SPM/Package.swift`.

### Both stores: account deletion

Both stores require that anyone who can create an account in the app can
also delete it from inside the app (Apple guideline 5.1.1(v); Google Play's
account-deletion policy also wants a web page for it). The app has both:
"Delete my account" in the profile menu opens `/delete-account`
(`src/pages/legal/DeleteAccount.jsx`), which asks for the password and the
word DELETE, then calls `DELETE /api/user/me` (`src/routes/userRoutes.js`,
`src/services/accountDeletion.js`; test: `tests/users/deleteAccount.test.js`).
Signed out, the same page says how to delete and gives the privacy email.

- Web address for Play's "Delete account URL" field:
  `https://learn.yaticorp.com/delete-account` (one address for students and
  influencers: see below)
- **Before submitting, the live API and the live student site must carry
  this feature** — the app calls the live API, so a store build fails to
  delete until it does. Check with
  `curl -X DELETE https://api.learn.yaticorp.in/api/user/me`: `401` means it
  is live, `404 Cannot DELETE` means the server is still on an older build.
  The same check for influencers:
  `curl -X DELETE https://api.learn.yaticorp.in/api/influencer/me`.

**Influencers** create their account in the app too (`/influencer/login`,
with Google or Apple), so they have the same. **Delete my account** is at the
foot of every screen of the creator portal and under Sign out in its menu
(`src/influencer/InfluencerPortal.jsx`). It opens `/influencer/delete-account`
(`src/influencer/InfluencerDeleteAccount.jsx`): what will be removed and kept
for this account, then the password, then `DELETE /api/influencer/me`
(`yaticorp-lms-server/src/influencers/index.js`, `deletion.js`; test:
`tests/influencers/deleteAccount.test.js`). `/delete-account` sends a
signed-in influencer there, and signed out it tells creators how.

- **Password, or a sign-in a moment ago.** Influencers have no "forgot
  password" (the sign-in page tells them to continue with Google or Apple), so
  a session signed in within the last 10 minutes is not asked for one. The
  page's "Forgot it?" link signs them out, and the next sign-in comes straight
  back to it.
- **Removed:** the account (name, email, phone, password, Google and Apple
  logins, profile, UPI or bank details), the channel logo, their rows in the
  activity log, and every quote that never came to a payment — waiting for a
  reply, sent back, declined or in progress — with its script and signature.
  A campaign in progress is cancelled by this; the page says so first.
- **Kept:** quotes at `paid` and `payment_pending` (a verified video still
  owed for), as signed: the letterhead, the signature and the payment. They
  are the records of money paid or owed, which accounting and tax rules
  require. A quote still owed also takes a copy of the payout details
  (`payout.to`), since the account they lived on is gone; Admin → Influencers
  → Quotes shows it under "Pay to" so the payment can still be made. The
  privacy page already says payout records are kept.
- **Sign in with Apple accounts:** Apple expects the app to revoke the
  person's tokens when the account is deleted, which removes the app from
  their Apple ID. That needs a key from the Apple Developer account
  (Certificates, IDs & Profiles → Keys → new key with *Sign in with Apple*,
  primary App ID `com.yaticorp.x3`), set on the server as `APPLE_TEAM_ID`,
  `APPLE_KEY_ID` and `APPLE_PRIVATE_KEY` (the `.p8` file's contents; line
  breaks may be written as `\n`). With the three set, each Apple sign-in
  swaps Apple's one-time code for a refresh token kept sealed on the account,
  and deletion revokes it (`src/influencers/apple.js`). **Until they are set
  nothing is revoked**: the account is still deleted, and the last screen
  tells the person how to remove the app from their Apple ID themselves. An
  account whose last Apple sign-in was before the key was set has no token to
  revoke either, and gets the same instruction. The iOS app must be a build
  that includes this change (the plugin now passes Apple's code along).

### App Store: Sign in with Apple

Apple guideline 4.8: an app that offers Google sign-in must offer Sign in with
Apple too. Influencers are the only ones with Google sign-in, so their page
(`/influencer/login`) shows **Continue with Apple** on Apple devices
(`src/influencer/AppleButton.jsx`, `appleSignIn.js`). The server checks
Apple's identity token in `yaticorp-lms-server/src/influencers/apple.js`
(test: `tests/influencers/apple.test.js`).

- **In the iOS app** it is Apple's own sheet, from the local plugin
  `native-plugins/apple-signin`. It needs the *Sign in with Apple* capability:
  `ios/App/App/App.entitlements` is already wired in, and with automatic
  signing Xcode turns the capability on for the App ID `com.yaticorp.x3`.
  The server accepts tokens for `APPLE_BUNDLE_ID` (default `com.yaticorp.x3`);
  nothing else to configure.
- **On the website** (browsers on a Mac, iPhone or iPad) it is Apple's pop-up,
  and it stays hidden until the server has `APPLE_SERVICE_ID`. To turn it on:
  in the Apple Developer account create a *Services ID*, enable Sign in with
  Apple on it with the domain `learn.yaticorp.com` and the return URL
  `https://learn.yaticorp.com/influencer/login`, then set `APPLE_SERVICE_ID`
  to that identifier on the server.
- An Apple ID with a hidden email gets an `@privaterelay.appleid.com` address.
  Mail to it only arrives once the sending address is registered under
  *Sign in with Apple for Email Communication* in the developer account.
- An account made with Google opens with Apple too (and the other way round)
  when both have the same verified email.

## What behaves differently inside the app

- **Downloads** (certificates, the ATS resume, the Learning Bio PDF, badge
  images, the admin's CSV and Excel exports) open the system share sheet,
  where the file can be saved to Files, Drive, mail or AirDrop. A web view
  cannot download on its own.
- **Links to the outside web** (Apply, scholarship portals, previews) open
  in the system browser sheet and return to the app when closed.
- **Connecting Google Calendar** opens Google's sign-in in the system
  browser, because Google refuses to sign in inside an app's web view. The
  connection is saved on the server and the card refreshes when the student
  returns to the app. There is no Google *login* for the LMS itself, so no
  OAuth client ids are needed for the apps.
- **Mock interview speech**: web views have neither the browser's voice nor
  its speech recognition, so in the app the phone's own text-to-speech reads
  the questions and the phone's own recognition hears the answers (two
  Capacitor community plugins). Android asks for the microphone the first
  time; the typed-answer path remains for phones without a recognition
  service.
- **The recogniser plugin is vendored** in `yaticorp-lms-student/native-plugins/speech-recognition`
  (package.json points at it with `file:`), with small changes to its Android
  code: an error after listening starts is reported to the page as a
  `listeningState` event carrying `error` and the numeric `code`, where the
  published plugin drops it; the error codes Android 13 added have names; and
  each start forgets the last transcript, so a repeated answer is not dropped
  as a duplicate. Commit that folder with the app. If speaking or listening
  fails in the app, the interview screen says why in its amber note, and the
  voice log under the mic button (share it with the button there) shows every
  step with its timing and the recogniser's error code.
- **Profile pictures**: a preset avatar is saved as a link to the website's
  address; the app shows it from its own bundle, where the same files are.
- **The screen**: the web view sits between the status bar and the
  navigation bar (`android.insetsHandling: "native"`), with the header's
  navy behind both, so nothing sits under the system bars.
- **Android's back button** goes back through the app's own screens and
  leaves the app from the first one.
- **The Career Path mascot and the lesson-page mascot** work as on the
  website; on phones the mascot keeps to its corner.

## Updating the app after a website change

```
npm run cap:sync
```

then build and upload a new version from Xcode and Android Studio. The
native projects rarely change; the web bundle inside them does.
