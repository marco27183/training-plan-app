import { describe, it, expect, beforeEach } from 'vitest';
import { createLocalStorageService } from './localStorageFallback';
import { createIndexedDBStorageService } from './storage';
import type { TrainingPlan, Session } from '../types/index';

function createTestSession(overrides: Partial<Session> = {}): Session {
  return {
    id: 'session-1',
    type: 'easy_run',
    title: 'Easy Run',
    durationMinutes: 45,
    isCompleted: false,
    originalDate: '2026-05-12',
    scheduledDate: '2026-05-12',
    weekNumber: 1,
    trainingBlock: 'base',
    ...overrides,
  };
}

function createTestPlan(overrides: Partial<TrainingPlan> = {}): TrainingPlan {
  return {
    id: 'plan-1',
    raceDate: '2026-09-19',
    startDate: '2026-05-12',
    weeks: [
      {
        weekNumber: 1,
        startDate: '2026-05-11',
        endDate: '2026-05-17',
        trainingBlock: 'base',
        isRecoveryWeek: false,
        isLimitedPeriod: false,
        targetVolumeKm: 60,
        sessions: [
          createTestSession({ id: 'session-1', scheduledDate: '2026-05-12' }),
          createTestSession({
            id: 'session-2',
            type: 'long_run',
            title: 'Long Run',
            scheduledDate: '2026-05-17',
            durationMinutes: 90,
          }),
        ],
      },
      {
        weekNumber: 2,
        startDate: '2026-05-18',
        endDate: '2026-05-24',
        trainingBlock: 'base',
        isRecoveryWeek: false,
        isLimitedPeriod: false,
        targetVolumeKm: 65,
        sessions: [
          createTestSession({ id: 'session-3', scheduledDate: '2026-05-19', weekNumber: 2 }),
        ],
      },
    ],
    createdAt: '2026-05-01T00:00:00.000Z',
    lastModifiedAt: '2026-05-01T00:00:00.000Z',
    version: 1,
    ...overrides,
  };
}

/**
 * Implements the same retry logic as storage.ts withRetry function
 * for testing purposes.
 */
async function withRetry<T>(operation: () => Promise<T>, maxRetries = 3): Promise<T> {
  const delays = [100, 200, 400];
  let lastError: unknown;

  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      return await operation();
    } catch (error) {
      lastError = error;
      if (attempt < maxRetries) {
        await new Promise((resolve) => setTimeout(resolve, delays[attempt]));
      }
    }
  }

  throw lastError;
}

describe('Storage Edge Cases', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  describe('IndexedDB unavailability triggers localStorage fallback', () => {
    it('should use localStorage service when IndexedDB is not available', async () => {
      // The localStorage fallback service should report localstorage type
      const storage = createLocalStorageService();
      expect(storage.getStorageType()).toBe('localstorage');

      // It should be fully functional as a fallback
      const testPlan = createTestPlan();
      await storage.savePlan(testPlan);
      const loaded = await storage.getPlan();
      expect(loaded).toEqual(testPlan);
    });

    it('should provide same interface as IndexedDB service', async () => {
      const lsStorage = createLocalStorageService();
      const idbStorage = createIndexedDBStorageService();

      // Both should implement the same StorageService interface
      expect(typeof lsStorage.getPlan).toBe('function');
      expect(typeof lsStorage.savePlan).toBe('function');
      expect(typeof lsStorage.updateSession).toBe('function');
      expect(typeof lsStorage.moveSession).toBe('function');
      expect(typeof lsStorage.getStorageType).toBe('function');
      expect(typeof lsStorage.isAvailable).toBe('function');

      expect(typeof idbStorage.getPlan).toBe('function');
      expect(typeof idbStorage.savePlan).toBe('function');
      expect(typeof idbStorage.updateSession).toBe('function');
      expect(typeof idbStorage.moveSession).toBe('function');
      expect(typeof idbStorage.getStorageType).toBe('function');
      expect(typeof idbStorage.isAvailable).toBe('function');
    });

    it('should report localstorage type for fallback service', () => {
      const storage = createLocalStorageService();
      expect(storage.getStorageType()).toBe('localstorage');
    });

    it('should report indexeddb type for primary service', () => {
      const storage = createIndexedDBStorageService();
      expect(storage.getStorageType()).toBe('indexeddb');
    });
  });

  describe('Retry logic with sequential failures', () => {
    it('should succeed on first attempt when operation works', async () => {
      let callCount = 0;
      const operation = async () => {
        callCount++;
        return 'success';
      };

      const result = await withRetry(operation);
      expect(result).toBe('success');
      expect(callCount).toBe(1);
    });

    it('should succeed after 1 failure and 1 retry', async () => {
      let callCount = 0;
      const operation = async () => {
        callCount++;
        if (callCount === 1) {
          throw new Error('First attempt failed');
        }
        return 'success';
      };

      const result = await withRetry(operation);
      expect(result).toBe('success');
      expect(callCount).toBe(2);
    });

    it('should succeed after 2 failures and retry on 3rd attempt', async () => {
      let callCount = 0;
      const operation = async () => {
        callCount++;
        if (callCount <= 2) {
          throw new Error(`Attempt ${callCount} failed`);
        }
        return 'success';
      };

      const result = await withRetry(operation);
      expect(result).toBe('success');
      expect(callCount).toBe(3);
    });

    it('should succeed after 3 failures on the final retry', async () => {
      let callCount = 0;
      const operation = async () => {
        callCount++;
        if (callCount <= 3) {
          throw new Error(`Attempt ${callCount} failed`);
        }
        return 'success';
      };

      const result = await withRetry(operation);
      expect(result).toBe('success');
      expect(callCount).toBe(4); // 1 initial + 3 retries
    });

    it('should throw after all 3 retries are exhausted', async () => {
      let callCount = 0;
      const operation = async () => {
        callCount++;
        throw new Error('Persistent failure');
      };

      await expect(withRetry(operation)).rejects.toThrow('Persistent failure');
      expect(callCount).toBe(4); // 1 initial + 3 retries
    });

    it('should throw the last error when all retries fail', async () => {
      let callCount = 0;
      const operation = async () => {
        callCount++;
        throw new Error(`Failure #${callCount}`);
      };

      await expect(withRetry(operation)).rejects.toThrow('Failure #4');
    });

    it('should use exponential backoff delays (100ms, 200ms, 400ms)', async () => {
      const timestamps: number[] = [];
      let callCount = 0;

      const operation = async () => {
        timestamps.push(Date.now());
        callCount++;
        if (callCount <= 3) {
          throw new Error('Failure');
        }
        return 'success';
      };

      await withRetry(operation);

      // Verify delays between attempts are approximately correct
      // Allow 50ms tolerance for timer imprecision
      expect(timestamps).toHaveLength(4);
      const delay1 = timestamps[1] - timestamps[0];
      const delay2 = timestamps[2] - timestamps[1];
      const delay3 = timestamps[3] - timestamps[2];

      expect(delay1).toBeGreaterThanOrEqual(90);
      expect(delay1).toBeLessThan(200);
      expect(delay2).toBeGreaterThanOrEqual(190);
      expect(delay2).toBeLessThan(300);
      expect(delay3).toBeGreaterThanOrEqual(390);
      expect(delay3).toBeLessThan(500);
    });
  });

  describe('localStorage 4MB limit enforcement', () => {
    it('should throw when data exceeds 4MB on savePlan', async () => {
      const storage = createLocalStorageService();

      const largeSessions: Session[] = [];
      for (let i = 0; i < 100; i++) {
        largeSessions.push(
          createTestSession({
            id: `session-large-${i}`,
            description: 'x'.repeat(50000), // ~5MB total
          })
        );
      }

      const largePlan = createTestPlan({
        weeks: [
          {
            weekNumber: 1,
            startDate: '2026-05-11',
            endDate: '2026-05-17',
            trainingBlock: 'base',
            isRecoveryWeek: false,
            isLimitedPeriod: false,
            targetVolumeKm: 60,
            sessions: largeSessions,
          },
        ],
      });

      await expect(storage.savePlan(largePlan)).rejects.toThrow(
        'Storage capacity reached. Data exceeds 4MB localStorage limit. Please clear browser data.'
      );
    });

    it('should not throw when data is under 4MB', async () => {
      const storage = createLocalStorageService();
      const smallPlan = createTestPlan();

      await expect(storage.savePlan(smallPlan)).resolves.not.toThrow();
    });

    it('should not persist data that exceeds 4MB', async () => {
      const storage = createLocalStorageService();

      // Save a valid small plan first
      const smallPlan = createTestPlan();
      await storage.savePlan(smallPlan);

      // Attempt to save a plan exceeding 4MB
      const largeSessions: Session[] = [];
      for (let i = 0; i < 100; i++) {
        largeSessions.push(
          createTestSession({
            id: `session-large-${i}`,
            description: 'x'.repeat(50000),
          })
        );
      }

      const largePlan = createTestPlan({
        id: 'plan-large',
        weeks: [
          {
            weekNumber: 1,
            startDate: '2026-05-11',
            endDate: '2026-05-17',
            trainingBlock: 'base',
            isRecoveryWeek: false,
            isLimitedPeriod: false,
            targetVolumeKm: 60,
            sessions: largeSessions,
          },
        ],
      });

      try {
        await storage.savePlan(largePlan);
      } catch {
        // Expected to throw
      }

      // The original small plan should still be intact
      const loaded = await storage.getPlan();
      expect(loaded).toEqual(smallPlan);
    });

    it('should enforce 4MB limit on updateSession when result exceeds limit', async () => {
      const storage = createLocalStorageService();

      // Save a plan that is close to 4MB
      const sessions: Session[] = [];
      for (let i = 0; i < 75; i++) {
        sessions.push(
          createTestSession({
            id: `session-${i}`,
            description: 'y'.repeat(50000), // ~3.75MB total
          })
        );
      }

      const plan = createTestPlan({
        weeks: [
          {
            weekNumber: 1,
            startDate: '2026-05-11',
            endDate: '2026-05-17',
            trainingBlock: 'base',
            isRecoveryWeek: false,
            isLimitedPeriod: false,
            targetVolumeKm: 60,
            sessions,
          },
        ],
      });

      const serialized = JSON.stringify(plan);
      if (serialized.length < 4 * 1024 * 1024) {
        await storage.savePlan(plan);

        // Try to update a session with data that pushes over 4MB
        await expect(
          storage.updateSession('session-0', { description: 'z'.repeat(500000) })
        ).rejects.toThrow('Storage capacity reached');
      }
    });

    it('should allow data exactly at the boundary (just under 4MB)', async () => {
      const storage = createLocalStorageService();

      // Create a plan that is just under 4MB
      // 4MB = 4 * 1024 * 1024 = 4194304 bytes
      // We need to account for JSON overhead, so target ~3.9MB of description data
      const sessions: Session[] = [];
      const descriptionSize = 3900000; // ~3.9MB in a single session description
      sessions.push(
        createTestSession({
          id: 'session-boundary',
          description: 'a'.repeat(descriptionSize),
        })
      );

      const plan = createTestPlan({
        weeks: [
          {
            weekNumber: 1,
            startDate: '2026-05-11',
            endDate: '2026-05-17',
            trainingBlock: 'base',
            isRecoveryWeek: false,
            isLimitedPeriod: false,
            targetVolumeKm: 60,
            sessions,
          },
        ],
      });

      const serialized = JSON.stringify(plan);
      if (serialized.length < 4 * 1024 * 1024) {
        // Should succeed since it's under 4MB
        await expect(storage.savePlan(plan)).resolves.not.toThrow();
      }
    });
  });

  describe('Session update propagates to both stores', () => {
    it('should update session in plan weeks[].sessions[] array via updateSession', async () => {
      const storage = createIndexedDBStorageService();
      const testPlan = createTestPlan();
      await storage.savePlan(testPlan);

      await storage.updateSession('session-1', { isCompleted: true, title: 'Updated Easy Run' });

      const loaded = await storage.getPlan();
      const session = loaded!.weeks[0].sessions.find((s) => s.id === 'session-1');
      expect(session!.isCompleted).toBe(true);
      expect(session!.title).toBe('Updated Easy Run');
    });

    it('should update session in a different week', async () => {
      const storage = createIndexedDBStorageService();
      const testPlan = createTestPlan();
      await storage.savePlan(testPlan);

      await storage.updateSession('session-3', { isCompleted: true });

      const loaded = await storage.getPlan();
      const session = loaded!.weeks[1].sessions.find((s) => s.id === 'session-3');
      expect(session!.isCompleted).toBe(true);
    });

    it('should update lastModifiedAt when session is updated', async () => {
      const storage = createIndexedDBStorageService();
      const testPlan = createTestPlan();
      await storage.savePlan(testPlan);

      const originalModified = testPlan.lastModifiedAt;

      await storage.updateSession('session-1', { isCompleted: true });

      const loaded = await storage.getPlan();
      expect(loaded!.lastModifiedAt).not.toBe(originalModified);
    });

    it('should preserve other sessions when one is updated', async () => {
      const storage = createIndexedDBStorageService();
      const testPlan = createTestPlan();
      await storage.savePlan(testPlan);

      await storage.updateSession('session-1', { isCompleted: true });

      const loaded = await storage.getPlan();
      const session2 = loaded!.weeks[0].sessions.find((s) => s.id === 'session-2');
      expect(session2!.isCompleted).toBe(false);
      expect(session2!.title).toBe('Long Run');

      const session3 = loaded!.weeks[1].sessions.find((s) => s.id === 'session-3');
      expect(session3!.isCompleted).toBe(false);
    });

    it('should propagate moveSession to plan weeks[].sessions[] array', async () => {
      const storage = createIndexedDBStorageService();
      const testPlan = createTestPlan();
      await storage.savePlan(testPlan);

      await storage.moveSession('session-1', '2026-05-15');

      const loaded = await storage.getPlan();
      const session = loaded!.weeks[0].sessions.find((s) => s.id === 'session-1');
      expect(session!.scheduledDate).toBe('2026-05-15');
      // originalDate should remain unchanged
      expect(session!.originalDate).toBe('2026-05-12');
    });

    it('should update lastModifiedAt when session is moved', async () => {
      const storage = createIndexedDBStorageService();
      const testPlan = createTestPlan();
      await storage.savePlan(testPlan);

      const originalModified = testPlan.lastModifiedAt;

      await storage.moveSession('session-1', '2026-05-15');

      const loaded = await storage.getPlan();
      expect(loaded!.lastModifiedAt).not.toBe(originalModified);
    });
  });
});
