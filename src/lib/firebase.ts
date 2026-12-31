import { initializeApp } from 'firebase/app';
import {
  browserLocalPersistence,
  getAuth,
  GoogleAuthProvider,
  onAuthStateChanged,
  setPersistence,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import {
  doc,
  getDocFromServer,
  getFirestore,
  initializeFirestore,
  persistentLocalCache,
  persistentMultipleTabManager,
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';

export const isFirebaseConfigured = Boolean(
  firebaseConfig?.projectId &&
    firebaseConfig.projectId !== 'remixed-project-id' &&
    firebaseConfig?.apiKey &&
    firebaseConfig?.firestoreDatabaseId
);

const app = isFirebaseConfigured ? initializeApp(firebaseConfig) : null;

function createFirestoreInstance() {
  if (!app) return null as unknown as ReturnType<typeof getFirestore>;
  try {
    return initializeFirestore(
      app,
      {
        localCache: persistentLocalCache({
          tabManager: persistentMultipleTabManager(),
        }),
      },
      firebaseConfig.firestoreDatabaseId
    );
  } catch {
    return getFirestore(app, firebaseConfig.firestoreDatabaseId);
  }
}

export const db = createFirestoreInstance();
export const auth = (app ? getAuth(app) : null) as ReturnType<typeof getAuth>;
export const firebaseProjectMeta = {
  projectId: isFirebaseConfigured ? firebaseConfig.projectId || '' : '',
  databaseId: isFirebaseConfigured ? firebaseConfig.firestoreDatabaseId || '(default)' : '',
};

export const googleAuthProvider = new GoogleAuthProvider();
googleAuthProvider.setCustomParameters({ prompt: 'select_account' });

if (auth) {
  setPersistence(auth, browserLocalPersistence).catch(() => undefined);
}

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth?.currentUser?.uid,
      email: auth?.currentUser?.email,
      emailVerified: auth?.currentUser?.emailVerified,
      isAnonymous: auth?.currentUser?.isAnonymous,
      tenantId: auth?.currentUser?.tenantId,
      providerInfo:
        auth?.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

export async function probeServerReachability(hotelId?: string, timeoutMs = 4500): Promise<boolean> {
  if (!isFirebaseConfigured || !db) return false;
  if (typeof navigator !== 'undefined' && !navigator.onLine) return false;

  const targetRef = hotelId
    ? doc(db, 'hotels', hotelId, 'config', 'public')
    : doc(db, 'test', 'connection');

  let timeoutId: ReturnType<typeof setTimeout> | undefined;
  try {
    await Promise.race([
      getDocFromServer(targetRef),
      new Promise<never>((_, reject) => {
        timeoutId = setTimeout(() => reject(new Error('reachability timeout')), timeoutMs);
      }),
    ]);
    return true;
  } catch (err) {
    const msg = String(err instanceof Error ? err.message : err || '').toLowerCase();
    // A permission-denied response proves the server IS reachable!
    if (msg.includes('permission-denied') || msg.includes('permission_denied')) {
      return true;
    }
    return false;
  } finally {
    if (timeoutId !== undefined) clearTimeout(timeoutId);
  }
}

async function testConnection() {
  if (!isFirebaseConfigured) return;
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.warn('Firestore operating in offline-first mode.');
    }
  }
}

testConnection();

let authInitialized = false;
let authInitPromise: Promise<User | null> | null = null;
let authStateListenerActive = false;

export function isAuthReadyConfirmed(): boolean {
  return authInitialized;
}

export function waitForAuthReady(): Promise<User | null> {
  if (!isFirebaseConfigured || !auth) return Promise.resolve(null);
  if (authInitialized) return Promise.resolve(auth.currentUser);
  if (auth.currentUser) {
    authInitialized = true;
    return Promise.resolve(auth.currentUser);
  }
  if (!authInitPromise) {
    authInitPromise = new Promise<User | null>((resolve) => {
      let settled = false;
      const timer = setTimeout(() => {
        if (settled) return;
        settled = true;
        // Do NOT lock authInitialized=true on a slow hydration timeout so a
        // subsequent check can still pick up the persisted Firebase Auth user.
        if (auth.currentUser) {
          authInitialized = true;
        } else {
          authInitPromise = null;
        }
        resolve(auth.currentUser);
      }, 2500);
      if (!authStateListenerActive) {
        authStateListenerActive = true;
        const unsub = onAuthStateChanged(auth, (user) => {
          clearTimeout(timer);
          unsub();
          authStateListenerActive = false;
          authInitialized = true;
          if (!settled) {
            settled = true;
            resolve(user);
          }
        });
      }
    });
  }
  return authInitPromise;
}

export async function signInWithGoogle(): Promise<User> {
  if (!isFirebaseConfigured || !auth) {
    throw new Error('قاعدة البيانات السحابية غير مربوطة بعد.');
  }
  const result = await signInWithPopup(auth, googleAuthProvider);
  return result.user;
}

export async function signOutGoogle(): Promise<void> {
  if (!isFirebaseConfigured || !auth) return;
  await signOut(auth);
}
