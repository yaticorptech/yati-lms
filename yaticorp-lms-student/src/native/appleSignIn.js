/**
 * Apple's own sign-in sheet in the iPhone and iPad app (2026-12-29): the local plugin in
 * native-plugins/apple-signin. iOS only: there is nothing behind it on Android or the web, so ask
 * hasAppleSheet() first.
 *
 *   AppleSignIn.authorize({ nonce }) → { identityToken, authorizationCode, user, email, name }
 */
import { Capacitor, registerPlugin } from '@capacitor/core';

export const AppleSignIn = registerPlugin('AppleSignIn');
export const hasAppleSheet = () => Capacitor.getPlatform() === 'ios';
