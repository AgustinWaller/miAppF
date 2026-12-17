import Constants from "expo-constants";
import { getApps, initializeApp } from "firebase/app";
import { initializeAppCheck, ReCaptchaEnterpriseProvider } from "firebase/app-check";
import { getAuth } from "firebase/auth";
import { getFirestore } from "firebase/firestore";
import { getStorage } from "firebase/storage";

const extraFirebase = Constants?.expoConfig?.extra?.firebase ?? {};

const firebaseConfig = {
  apiKey: process.env.EXPO_PUBLIC_FIREBASE_API_KEY || extraFirebase.apiKey,
  authDomain: process.env.EXPO_PUBLIC_FIREBASE_AUTH_DOMAIN || extraFirebase.authDomain,
  projectId: process.env.EXPO_PUBLIC_FIREBASE_PROJECT_ID || extraFirebase.projectId,
  storageBucket: process.env.EXPO_PUBLIC_FIREBASE_STORAGE_BUCKET || extraFirebase.storageBucket,
  messagingSenderId:
    process.env.EXPO_PUBLIC_FIREBASE_MESSAGING_SENDER_ID || extraFirebase.messagingSenderId,
  appId: process.env.EXPO_PUBLIC_FIREBASE_APP_ID || extraFirebase.appId,
};

if (!firebaseConfig.projectId) {
  console.warn("[firebase] Falta la configuración EXPO_PUBLIC_FIREBASE_* para la versión web.");
}

const app = getApps().length ? getApps()[0] : initializeApp(firebaseConfig);

const siteKey = process.env.EXPO_PUBLIC_APP_CHECK_SITE_KEY;
if (siteKey && typeof window !== "undefined") {
  initializeAppCheck(app, {provider:new ReCaptchaEnterpriseProvider(siteKey),isTokenAutoRefreshEnabled:true});
}

export const db = getFirestore(app);
export const auth = getAuth(app);
export const storage = getStorage(app);
