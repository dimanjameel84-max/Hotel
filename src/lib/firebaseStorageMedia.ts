import { getApp, getApps } from 'firebase/app';
import { getDownloadURL, getStorage, ref, uploadString, type FirebaseStorage } from 'firebase/storage';
import { isFirebaseConfigured } from './firebase';

let storageInstance: FirebaseStorage | null = null;
let storageUnavailableForSession = false;

const STORAGE_MIME_EXT: Record<string, string> = {
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/jpg': 'jpg',
  'image/webp': 'webp',
  'image/gif': 'gif',
};

function getStorageSafe(): FirebaseStorage | null {
  if (!isFirebaseConfigured || storageUnavailableForSession) return null;
  if (storageInstance) return storageInstance;
  try {
    if (!getApps().length) return null;
    const app = getApp();
    if (!app.options.storageBucket) return null;
    storageInstance = getStorage(app);
    return storageInstance;
  } catch {
    storageUnavailableForSession = true;
    return null;
  }
}

export function isRemoteHttpUrl(value: string): boolean {
  const s = String(value || '').trim();
  return s.startsWith('https://') || s.startsWith('http://');
}

export function isStorageUnavailable(): boolean {
  return storageUnavailableForSession;
}

/**
 * Attempts to upload a validated image data URL to Firebase Storage.
 * Returns the HTTPS download URL on success, or null if Storage is not
 * enabled/reachable so callers can gracefully fall back to Firestore media docs.
 */
export async function tryUploadDataUrlToStorage(params: {
  hotelId: string;
  mediaId: string;
  scope: 'public' | 'private';
  dataUrl: string;
}): Promise<string | null> {
  const storage = getStorageSafe();
  if (!storage) return null;

  const match = params.dataUrl.match(/^data:(image\/(?:png|jpeg|jpg|webp|gif));base64,/i);
  if (!match) return null;

  const mime = match[1].toLowerCase();
  const ext = STORAGE_MIME_EXT[mime] || 'jpg';
  const objectPath = `hotels/${params.hotelId}/media/${params.scope}/${params.mediaId}.${ext}`;
  const storageRef = ref(storage, objectPath);

  try {
    await uploadString(storageRef, params.dataUrl, 'data_url', {
      contentType: mime,
      cacheControl: params.scope === 'public' ? 'public, max-age=31536000, immutable' : 'private, max-age=3600',
    });
    const downloadUrl = await getDownloadURL(storageRef);
    return downloadUrl ? downloadUrl.slice(0, 800) : null;
  } catch (err) {
    const code = String((err as { code?: string })?.code || '');
    const msg = String(err instanceof Error ? err.message : err || '').toLowerCase();
    // Avoid retrying on every image if bucket/rules are not configured yet
    if (
      code === 'storage/unauthorized' ||
      code === 'storage/bucket-not-found' ||
      code === 'storage/project-not-found' ||
      msg.includes('storage') ||
      msg.includes('cors') ||
      msg.includes('404')
    ) {
      storageUnavailableForSession = true;
      console.info(
        'Firebase Storage is not ready for direct uploads yet; falling back to Firestore hotel_media.',
        code || msg
      );
    }
    return null;
  }
}
