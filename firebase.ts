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
import { doc, getDocFromServer, getFirestore } from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';

const DETACHED_DATABASE_ID = 'ai-studio-hotel-cc1b9b71-d2fd-41a2-b93f-c949d7170c8f';

export const isFirebaseConfigured = Boolean(
  firebaseConfig?.projectId &&
    firebaseConfig.projectId !== 'remixed-project-id' &&
    firebaseConfig?.apiKey &&
    firebaseConfig?.firestoreDatabaseId &&
    firebaseConfig.firestoreDatabaseId !== DETACHED_DATABASE_ID
);

const app = isFirebaseConfigured ? initializeApp(firebaseConfig) : null;
export const db = (
  app ? getFirestore(app, firebaseConfig.firestoreDatabaseId) : null
) as ReturnType<typeof getFirestore>;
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

async function testConnection() {
  if (!isFirebaseConfigured) return;
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}

testConnection();

let authInitialized = false;
let authInitPromise: Promise<User | null> | null = null;
export function waitForAuthReady(): Promise<User | null> {
  if (!isFirebaseConfigured || !auth) return Promise.resolve(null);
  if (authInitialized) return Promise.resolve(auth.currentUser);
  if (auth.currentUser) {
    authInitialized = true;
    return Promise.resolve(auth.currentUser);
  }
  if (!authInitPromise) {
    authInitPromise = new Promise<User | null>((resolve) => {
      const timer = setTimeout(() => {
        authInitialized = true;
        resolve(auth.currentUser);
      }, 2500);
      const unsub = onAuthStateChanged(auth, (user) => {
        clearTimeout(timer);
        unsub();
        authInitialized = true;
        resolve(user);
      });
    });
  }
  return authInitPromise;
}

export async function signInWithGoogle(): Promise<User> {
  if (!isFirebaseConfigured || !auth) {
    throw new Error('قاعدة بيانات Firebase غير مربوطة بعد.');
  }
  const result = await signInWithPopup(auth, googleAuthProvider);
  return result.user;
}

export async function signOutGoogle(): Promise<void> {
  if (!isFirebaseConfigured || !auth) return;
  await signOut(auth);
}
