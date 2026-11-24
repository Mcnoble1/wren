/** Reads Firebase web config from Vite env. Returns null => demo mode. */
export interface FirebaseEnv {
  apiKey: string;
  authDomain?: string;
  projectId: string;
  storageBucket?: string;
  messagingSenderId?: string;
  appId: string;
  recaptchaSiteKey?: string;
  appCheckDebug: boolean;
  cloudModel?: string;
  imageModel?: string;
}

export function readFirebaseEnv(env: Record<string, string | boolean | undefined> = import.meta.env): FirebaseEnv | null {
  const s = (k: string) => {
    const v = env[k];
    return typeof v === 'string' && v.trim() ? v.trim() : undefined;
  };
  const apiKey = s('VITE_FIREBASE_API_KEY');
  const projectId = s('VITE_FIREBASE_PROJECT_ID');
  const appId = s('VITE_FIREBASE_APP_ID');
  if (!apiKey || !projectId || !appId) return null;
  return {
    apiKey,
    projectId,
    appId,
    authDomain: s('VITE_FIREBASE_AUTH_DOMAIN'),
    storageBucket: s('VITE_FIREBASE_STORAGE_BUCKET'),
    messagingSenderId: s('VITE_FIREBASE_MESSAGING_SENDER_ID'),
    recaptchaSiteKey: s('VITE_RECAPTCHA_ENTERPRISE_SITE_KEY'),
    appCheckDebug: s('VITE_APPCHECK_DEBUG') === 'true',
    cloudModel: s('VITE_CLOUD_MODEL'),
    imageModel: s('VITE_IMAGE_MODEL'),
  };
}
