import type { StorageService } from '../types/index';
import { createIndexedDBStorageService } from './storage';
import { createLocalStorageService, isIndexedDBAvailable } from './localStorageFallback';

/**
 * Creates the appropriate StorageService based on browser capabilities.
 * Checks IndexedDB availability first; falls back to localStorage if unavailable.
 *
 * Returns an object with the storage service and whether it's using the fallback.
 */
export async function createStorageService(): Promise<{
  storage: StorageService;
  isFallback: boolean;
}> {
  const idbAvailable = await isIndexedDBAvailable();

  if (idbAvailable) {
    const storage = createIndexedDBStorageService();
    const available = await storage.isAvailable();
    if (available) {
      return { storage, isFallback: false };
    }
  }

  return { storage: createLocalStorageService(), isFallback: true };
}
