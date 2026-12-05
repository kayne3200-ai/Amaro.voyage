import { initializeApp } from 'firebase/app';
import { getAuth, GoogleAuthProvider } from 'firebase/auth';
import {
  doc,
  getDocFromServer,
  getFirestore,
  initializeFirestore,
  type Firestore,
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';

const app = initializeApp(firebaseConfig);

let dbInstance: Firestore;
try {
  dbInstance =
    typeof window !== 'undefined'
      ? initializeFirestore(
          app,
          { experimentalForceLongPolling: true },
          firebaseConfig.firestoreDatabaseId
        )
      : getFirestore(app, firebaseConfig.firestoreDatabaseId);
} catch {
  dbInstance = getFirestore(app, firebaseConfig.firestoreDatabaseId);
}

export const db = dbInstance;
export const auth = getAuth(app);
export const googleProvider = new GoogleAuthProvider();

export const FIREBASE_CLOUD_META = {
  projectId: firebaseConfig.projectId,
  firestoreDatabaseId: firebaseConfig.firestoreDatabaseId,
  authDomain: firebaseConfig.authDomain,
};

export function isTransientFirestoreOfflineError(error: unknown): boolean {
  const code =
    typeof error === 'object' && error !== null && 'code' in error
      ? String((error as { code?: unknown }).code || '')
      : '';
  const msg = error instanceof Error ? error.message : String(error || '');
  const lower = msg.toLowerCase();
  return (
    code === 'unavailable' ||
    lower.includes('the client is offline') ||
    lower.includes('could not reach cloud firestore backend') ||
    lower.includes('failed to get document because the client is offline')
  );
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

export function reportFirestoreListenerError(
  error: unknown,
  operationType: OperationType,
  path: string | null,
  forceErrorLog = false
): FirestoreErrorInfo {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  if (!forceErrorLog && isTransientFirestoreOfflineError(error)) {
    console.warn('Firestore offline/retryable listener notice: ', JSON.stringify(errInfo));
  } else {
    console.error('Firestore Error: ', JSON.stringify(errInfo));
  }
  return errInfo;
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo = reportFirestoreListenerError(error, operationType, path, true);
  throw new Error(JSON.stringify(errInfo));
}

export async function verifyFirestoreConnectivity(): Promise<{
  reachable: boolean;
  checkedAt: string;
  error?: string;
}> {
  const delaysMs = [0, 700, 1600];
  let lastErrorMsg = '';
  for (let i = 0; i < delaysMs.length; i += 1) {
    if (delaysMs[i] > 0) {
      await new Promise((resolve) => setTimeout(resolve, delaysMs[i]));
    }
    try {
      await getDocFromServer(doc(db, 'test', 'connection'));
      return {
        reachable: true,
        checkedAt: new Date().toISOString(),
      };
    } catch (error) {
      lastErrorMsg = error instanceof Error ? error.message : String(error);
      const isOnline = typeof navigator === 'undefined' || navigator.onLine !== false;
      if (!isOnline || !isTransientFirestoreOfflineError(error)) {
        break;
      }
    }
  }
  const isOnline = typeof navigator === 'undefined' || navigator.onLine !== false;
  if (isOnline && lastErrorMsg.includes('the client is offline')) {
    console.error('Please check your Firebase configuration.');
  }
  return {
    reachable: false,
    checkedAt: new Date().toISOString(),
    error: lastErrorMsg,
  };
}
