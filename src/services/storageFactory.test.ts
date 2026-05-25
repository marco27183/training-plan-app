import { describe, it, expect, vi, beforeEach } from 'vitest';

vi.mock('./localStorageFallback', async (importOriginal) => {
  const actual = await importOriginal<typeof import('./localStorageFallback')>();
  return {
    ...actual,
    isIndexedDBAvailable: vi.fn().mockResolvedValue(false),
  };
});

import { createStorageService } from './storageFactory';

describe('Storage Factory - IndexedDB unavailability fallback', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('should fall back to localStorage when IndexedDB is unavailable', async () => {
    const { storage, isFallback } = await createStorageService();

    expect(isFallback).toBe(true);
    expect(storage.getStorageType()).toBe('localstorage');
  });

  it('should provide a functional localStorage service as fallback', async () => {
    const { storage } = await createStorageService();

    // Verify the fallback service works correctly
    const plan = await storage.getPlan();
    expect(plan).toBeNull();

    expect(await storage.isAvailable()).toBe(true);
  });
});
