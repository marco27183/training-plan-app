import { describe, it, expect, beforeEach, vi } from 'vitest';
import { createLocalStorageService, isIndexedDBAvailable } from './localStorageFallback';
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
    ],
    createdAt: '2026-05-01T00:00:00.000Z',
    lastModifiedAt: '2026-05-01T00:00:00.000Z',
    version: 1,
    ...overrides,
  };
}

describe('localStorage Fallback Storage Service', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  describe('isAvailable', () => {
    it('should return true when localStorage is accessible', async () => {
      const storage = createLocalStorageService();
      const available = await storage.isAvailable();
      expect(available).toBe(true);
    });
  });

  describe('getStorageType', () => {
    it('should return localstorage', () => {
      const storage = createLocalStorageService();
      expect(storage.getStorageType()).toBe('localstorage');
    });
  });

  describe('getPlan', () => {
    it('should return null when no plan exists', async () => {
      const storage = createLocalStorageService();
      const plan = await storage.getPlan();
      expect(plan).toBeNull();
    });

    it('should return the saved plan', async () => {
      const storage = createLocalStorageService();
      const testPlan = createTestPlan();
      await storage.savePlan(testPlan);
      const loaded = await storage.getPlan();
      expect(loaded).toEqual(testPlan);
    });
  });

  describe('savePlan', () => {
    it('should persist a plan to localStorage', async () => {
      const storage = createLocalStorageService();
      const testPlan = createTestPlan();
      await storage.savePlan(testPlan);

      const raw = localStorage.getItem('training-plan-data');
      expect(raw).not.toBeNull();
      expect(JSON.parse(raw!)).toEqual(testPlan);
    });

    it('should overwrite an existing plan', async () => {
      const storage = createLocalStorageService();
      const testPlan = createTestPlan();
      await storage.savePlan(testPlan);

      const updatedPlan = createTestPlan({ lastModifiedAt: '2026-06-01T00:00:00.000Z' });
      await storage.savePlan(updatedPlan);

      const loaded = await storage.getPlan();
      expect(loaded!.lastModifiedAt).toBe('2026-06-01T00:00:00.000Z');
    });

    it('should throw an error when data exceeds 4MB', async () => {
      const storage = createLocalStorageService();
      // Create a plan with a very large description to exceed 4MB
      const largeSessions: Session[] = [];
      for (let i = 0; i < 100; i++) {
        largeSessions.push(
          createTestSession({
            id: `session-${i}`,
            description: 'x'.repeat(50000), // 50KB per session * 100 = 5MB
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
        'Storage capacity reached'
      );
    });
  });

  describe('updateSession', () => {
    it('should update a session completion state', async () => {
      const storage = createLocalStorageService();
      const testPlan = createTestPlan();
      await storage.savePlan(testPlan);

      await storage.updateSession('session-1', { isCompleted: true });

      const loaded = await storage.getPlan();
      const session = loaded!.weeks[0].sessions.find((s) => s.id === 'session-1');
      expect(session!.isCompleted).toBe(true);
    });

    it('should update session title', async () => {
      const storage = createLocalStorageService();
      const testPlan = createTestPlan();
      await storage.savePlan(testPlan);

      await storage.updateSession('session-2', { title: 'Updated Long Run' });

      const loaded = await storage.getPlan();
      const session = loaded!.weeks[0].sessions.find((s) => s.id === 'session-2');
      expect(session!.title).toBe('Updated Long Run');
    });

    it('should not modify other sessions', async () => {
      const storage = createLocalStorageService();
      const testPlan = createTestPlan();
      await storage.savePlan(testPlan);

      await storage.updateSession('session-1', { isCompleted: true });

      const loaded = await storage.getPlan();
      const otherSession = loaded!.weeks[0].sessions.find((s) => s.id === 'session-2');
      expect(otherSession!.isCompleted).toBe(false);
    });

    it('should do nothing if no plan exists', async () => {
      const storage = createLocalStorageService();
      await storage.updateSession('session-1', { isCompleted: true });
      const plan = await storage.getPlan();
      expect(plan).toBeNull();
    });
  });

  describe('moveSession', () => {
    it('should update the scheduledDate of a session', async () => {
      const storage = createLocalStorageService();
      const testPlan = createTestPlan();
      await storage.savePlan(testPlan);

      await storage.moveSession('session-1', '2026-05-14');

      const loaded = await storage.getPlan();
      const session = loaded!.weeks[0].sessions.find((s) => s.id === 'session-1');
      expect(session!.scheduledDate).toBe('2026-05-14');
    });

    it('should not modify other session properties', async () => {
      const storage = createLocalStorageService();
      const testPlan = createTestPlan();
      await storage.savePlan(testPlan);

      await storage.moveSession('session-1', '2026-05-14');

      const loaded = await storage.getPlan();
      const session = loaded!.weeks[0].sessions.find((s) => s.id === 'session-1');
      expect(session!.originalDate).toBe('2026-05-12');
      expect(session!.type).toBe('easy_run');
      expect(session!.isCompleted).toBe(false);
    });

    it('should do nothing if no plan exists', async () => {
      const storage = createLocalStorageService();
      await storage.moveSession('session-1', '2026-05-14');
      const plan = await storage.getPlan();
      expect(plan).toBeNull();
    });
  });
});

describe('isIndexedDBAvailable', () => {
  it('should return true when IndexedDB is available (fake-indexeddb in test env)', async () => {
    const available = await isIndexedDBAvailable();
    expect(available).toBe(true);
  });
});
