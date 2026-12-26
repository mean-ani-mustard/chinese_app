// Which Firebase project accounts use. `npm run dev` always uses the local emulators, so testing never
// touches real accounts; the built site uses the project in .env.production. Its values aren't secret:
// every visitor's browser gets them, and firestore.rules is what protects the data.
import type { FirebaseOptions } from 'firebase/app'

export const usesEmulators: boolean = import.meta.env.DEV

// A "demo-" project exists only in the emulators, so nothing is sent to Google.
const EMULATOR_CONFIG: FirebaseOptions = {
  apiKey: 'demo-api-key',
  authDomain: 'demo-dushu.firebaseapp.com',
  projectId: 'demo-dushu',
}

const siteConfig: FirebaseOptions = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
  appId: import.meta.env.VITE_FIREBASE_APP_ID,
}

export const firebaseConfig = usesEmulators ? EMULATOR_CONFIG : siteConfig

// A site built without a project still works, just without accounts.
export const accountsAvailable = Boolean(firebaseConfig.apiKey && firebaseConfig.authDomain && firebaseConfig.projectId)
