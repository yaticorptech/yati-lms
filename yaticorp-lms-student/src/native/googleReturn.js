/**
 * The app's "Continue with Google" round trip (2026-12-10).
 *
 * Google refuses to sign in inside an app's web view, so the app opens Google in the
 * system browser, Google redirects to RETURN_PAGE on the website, and that page hands
 * the result back to the app through its own URL scheme (APP_RETURN_URL).
 *
 * RETURN_PAGE must be listed under "Authorized redirect URIs" of the Google OAuth
 * client the server hands out (INFLUENCER_GOOGLE_CLIENT_ID, or GOOGLE_CLIENT_ID).
 * The scheme must match custom_url_scheme in android/…/strings.xml and
 * CFBundleURLSchemes in ios/App/App/Info.plist.
 */
export const APP_SCHEME = 'com.yaticorp.x3';
export const APP_RETURN_URL = `${APP_SCHEME}://google`;
export const RETURN_PAGE = 'https://learn.yaticorp.com/app-google';
