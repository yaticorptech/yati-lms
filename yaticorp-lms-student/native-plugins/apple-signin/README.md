# @yaticorp/apple-signin

Sign in with Apple for the YATICORPX3 iPhone and iPad app: Apple's own sheet, through
`ASAuthorizationAppleIDProvider`. **iOS only** and native code only; there is nothing to build.

- `ios/Sources/AppleSignInPlugin/AppleSignInPlugin.swift` — the Capacitor plugin: `authorize({ nonce })`
  → `{ identityToken, authorizationCode, user, email, name }`.
- `Package.swift` — the Swift package `cap sync` lists in `ios/App/CapApp-SPM/Package.swift`.

The app registers it in `src/native/appleSignIn.js` and uses it from `src/influencer/appleSignIn.js`
(Continue with Apple, on the influencer sign-in page). The server checks the identity token in
`yaticorp-lms-server/src/influencers/apple.js`.

The app target must have the **Sign in with Apple** capability: `ios/App/App/App.entitlements`, and the
App ID `com.yaticorp.x3` with Sign in with Apple turned on in the Apple Developer account (Xcode does this
by itself with automatic signing and a paid team).
