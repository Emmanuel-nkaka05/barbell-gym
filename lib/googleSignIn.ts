import { NativeModules, TurboModuleRegistry } from 'react-native';
import { GoogleAuthProvider, reauthenticateWithCredential, signInWithCredential } from 'firebase/auth';
import { auth } from './firebase';
import { googleWebClientId } from './firebaseConfig';

/**
 * True only when the native Google sign-in code is inside this app (a development build made after
 * the package was installed). In Expo Go, or in an older build, it is missing.
 *
 * This check has to come BEFORE the require() below. Loading the package without its native code
 * does not throw an error we can catch: React Native reports it as a fatal red screen instead.
 */
const hasNativeModule = () => {
  try {
    return !!(TurboModuleRegistry.get('RNGoogleSignin') ?? (NativeModules as any).RNGoogleSignin);
  } catch {
    return false;
  }
};

function loadModule(): any | null {
  if (!hasNativeModule()) return null;
  try {
    return require('@react-native-google-signin/google-signin');
  } catch {
    return null;
  }
}

const hasClientId = () => !!googleWebClientId && !googleWebClientId.startsWith('YOUR_');

/** True only in a development build with a Web client ID filled in. */
export const googleAvailable = () => hasClientId() && loadModule() !== null;

/** Returns true when signed in, false if the person closed the Google account picker. */
export async function signInWithGoogle(): Promise<boolean> {
  const mod = loadModule();
  if (!mod || !hasClientId()) {
    throw new Error('Google sign-in needs the development build and a Web client ID in lib/firebaseConfig.ts.');
  }
  const { GoogleSignin, statusCodes } = mod;

  GoogleSignin.configure({ webClientId: googleWebClientId });
  await GoogleSignin.hasPlayServices({ showPlayServicesUpdateDialog: true });

  let res: any;
  try {
    res = await GoogleSignin.signIn();
  } catch (e: any) {
    if (e?.code === statusCodes?.SIGN_IN_CANCELLED) return false;
    throw e;
  }
  if (res?.type === 'cancelled') return false;

  // Newer versions return { data: { idToken } }, older ones return { idToken }
  const idToken = res?.data?.idToken ?? res?.idToken;
  if (!idToken) throw new Error('Google did not return a sign-in token. Please try again.');

  await signInWithCredential(auth, GoogleAuthProvider.credential(idToken));
  return true;
}

/** Signs out of Google too, so the account picker shows again next time. */
export async function googleSignOut() {
  try {
    await loadModule()?.GoogleSignin?.signOut?.();
  } catch {}
}

/** Asks the person to confirm with Google again (Firebase requires a recent sign-in to delete an account). */
export async function reauthWithGoogle(): Promise<void> {
  const mod = loadModule();
  if (!mod || !hasClientId()) throw new Error('Google sign-in needs the development build and a Web client ID.');
  const { GoogleSignin, statusCodes } = mod;
  GoogleSignin.configure({ webClientId: googleWebClientId });
  await GoogleSignin.hasPlayServices({ showPlayServicesUpdateDialog: true });

  let res: any;
  try {
    res = await GoogleSignin.signIn();
  } catch (e: any) {
    if (e?.code === statusCodes?.SIGN_IN_CANCELLED) throw new Error('Cancelled. Your account was not deleted.');
    throw e;
  }
  if (res?.type === 'cancelled') throw new Error('Cancelled. Your account was not deleted.');
  const idToken = res?.data?.idToken ?? res?.idToken;
  if (!idToken) throw new Error('Google did not return a sign-in token. Please try again.');
  const user = auth.currentUser;
  if (!user) throw new Error('Sign in first.');
  await reauthenticateWithCredential(user, GoogleAuthProvider.credential(idToken));
}
