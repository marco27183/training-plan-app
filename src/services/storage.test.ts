import { describe, it, expect, beforeEach } from 'vitest';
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
          createTestSession({ id: 'session-2', type: 'long_run', title: 'Long Run', scheduledDate: '2026-05-17', durationMinutes: 90 }),
        ],
      },
    ],
    createdAt: '2026-05-01T00:00:00.000Z',
    lastModifiedAt: '2026-05-01T00:00:00.000Z',
    version: 1,
    ...overrides,
  };
}

describe('IndexedDB Storage Service', () => {
  let storage: ReturnType<typeof createIndexedDBStorageService>;

  beforeEach(() => {
    storage = createIndexedDBStorageService();
  });

  describe('isAvailable', () => {
    it('should return true when IndexedDB is available', async () => {
      const available = await storage.isAvailable();
      expect(available).toBe(true);
    });
  });

  describe('getStorageType', () => {
    it('should return indexeddb', () => {
      expect(storage.getStorageType()).toBe('indexeddb');
    });
  });

  describe('getPlan', () => {
    it('should return null when no plan exists', async () => {
      const plan = await storage.getPlan();
      expect(plan).toBeNull();
    });

    it('should return the saved plan', async () => {
      const testPlan = createTestPlan();
      await storage.savePlan(testPlan);
      const loaded = await storage.getPlan();
      expect(loaded).toEqual(testPlan);
    });
  });

  describe('savePlan', () => {
    it('should persist a plan and its sessions', async () => {
      const testPlan = createTestPlan();
      await storage.savePlan(testPlan);
      const loaded = await storage.getPlan();
      expect(loaded).not.toBeNull();
      expect(loaded!.id).toBe('plan-1');
      expect(loaded!.weeks[0].sessions).toHaveLength(2);
    });

    it('should overwrite an existing plan with the same id', async () => {
      const testPlan = createTestPlan();
      await storage.savePlan(testPlan);

      const updatedPlan = createTestPlan({ lastModifiedAt: '2026-06-01T00:00:00.000Z' });
      await storage.savePlan(updatedPlan);

      const loaded = await storage.getPlan();
      expect(loaded!.lastModifiedAt).toBe('2026-06-01T00:00:00.000Z');
    });
  });

  describe('updateSession', () => {
    it('should update a session completion state in both stores', async () => {
      const testPlan = createTestPlan();
      await storage.savePlan(testPlan);

      await storage.updateSession('session-1', { isCompleted: true });

      const loaded = await storage.getPlan();
      const session = loaded!.weeks[0].sessions.find((s) => s.id === 'session-1');
      expect(session!.isCompleted).toBe(true);
    });

    it('should update session title', async () => {
      const testPlan = createTestPlan();
      await storage.savePlan(testPlan);

      await storage.updateSession('session-2', { title: 'Updated Long Run' });

      const loaded = await storage.getPlan();
      const session = loaded!.weeks[0].sessions.find((s) => s.id === 'session-2');
      expect(session!.title).toBe('Updated Long Run');
    });

    it('should not modify other sessions', async () => {
      const testPlan = createTestPlan();
      await storage.savePlan(testPlan);

      await storage.updateSession('session-1', { isCompleted: true });

      const loaded = await storage.getPlan();
      const otherSession = loaded!.weeks[0].sessions.find((s) => s.id === 'session-2');
      expect(otherSession!.isCompleted).toBe(false);
    });
  });

  describe('moveSession', () => {
    it('should update the scheduledDate of a session', async () => {
      const testPlan = createTestPlan();
      await storage.savePlan(testPlan);

      await storage.moveSession('session-1', '2026-05-14');

      const loaded = await storage.getPlan();
      const session = loaded!.weeks[0].sessions.find((s) => s.id === 'session-1');
      expect(session!.scheduledDate).toBe('2026-05-14');
    });

    it('should not modify other session properties', async () => {
      const testPlan = createTestPlan();
      await storage.savePlan(testPlan);

      await storage.moveSession('session-1', '2026-05-14');

      const loaded = await storage.getPlan();
      const session = loaded!.weeks[0].sessions.find((s) => s.id === 'session-1');
      expect(session!.originalDate).toBe('2026-05-12');
      expect(session!.type).toBe('easy_run');
      expect(session!.isCompleted).toBe(false);
    });
  });
});
