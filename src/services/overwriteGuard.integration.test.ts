import { describe, it, expect } from 'vitest';
import { applyOverwriteGuard } from './overwriteGuard';
import { parseGarminCsv } from './garminCsvParser';
import { createIndexedDBStorageService } from './storage';
import { planReducer } from '../context/PlanContext';
import type { ActivityData, PlanState, Session } from '../types';

// Helper to create a minimal activity
function makeActivity(overrides: Partial<ActivityData> & { sessionId: string }): ActivityData {
  return {
    id: overrides.id ?? `id-${overrides.sessionId}`,
    sessionId: overrides.sessionId,
    recordedDate: overrides.recordedDate ?? '2026-01-15',
    actualDistanceKm: overrides.actualDistanceKm ?? 10,
    actualDurationMinutes: overrides.actualDurationMinutes ?? 55,
    averagePaceSecondsPerKm: overrides.averagePaceSecondsPerKm ?? 330,
    source: overrides.source ?? 'manual',
    ...overrides,
  };
}

// Helper to create a minimal session
function makeSession(overrides: Partial<Session> & { id: string; scheduledDate: string }): Session {
  return {
    type: 'easy_run',
    title: 'Easy Run',
    durationMinutes: 60,
    isCompleted: false,
    originalDate: overrides.scheduledDate,
    weekNumber: 1,
    trainingBlock: 'base',
    ...overrides,
  };
}

// Minimal initial state for the reducer
const initialState: PlanState = {
  plans: [],
  plan: null,
  currentWeekNumber: 1,
  currentMonth: { year: 2026, month: 0 },
  viewMode: 'week',
  selectedDay: null,
  storageType: 'indexeddb',
  storageError: null,
  storageWarning: null,
  isLoading: false,
  activities: [],
  surveys: [],
  weeklyNotes: [],
  healthEntries: [],
  adjustments: [],
  undoStack: { entries: [], maxSize: 10 },
  injuryMode: { isActive: false },
  weightTrackingEnabled: false,
};

describe('OverwriteGuard Integration: Garmin Import Flow', () => {
  describe('parse CSV → apply guard → verify protected activities preserved', () => {
    const sessions: Session[] = [
      makeSession({ id: 'session-1', scheduledDate: '2026-05-17' }),
      makeSession({ id: 'session-2', scheduledDate: '2026-05-18' }),
      makeSession({ id: 'session-3', scheduledDate: '2026-05-19' }),
    ];

    const garminCsv = [
      'Activity Type,Date,Favorite,Title,Distance,Calories,Time,Avg HR,Max HR,Aerobic TE,Avg Run Cadence,Max Run Cadence,Avg Pace,Best Pace,Total Ascent,Total Descent,Avg Stride Length',
      'Running,2026-05-17 19:00:22,false,Evening Run,10.5,650,00:55:30,145,165,3.5,172,185,5:17,4:30,120,115,1.12',
      'Running,2026-05-18 07:30:00,false,Morning Run,8.2,480,00:44:15,140,158,3.2,170,180,5:24,4:45,85,80,1.10',
      'Running,2026-05-19 18:00:00,false,Tempo Run,12.0,720,01:02:00,155,175,4.0,175,190,5:10,4:20,150,145,1.15',
    ].join('\n');

    it('protects manualOnly activities from being overwritten by Garmin import', () => {
      // Step 1: Existing activities - session-1 and session-3 are protected
      const existingActivities: ActivityData[] = [
        makeActivity({
          sessionId: 'session-1',
          manualOnly: true,
          source: 'manual',
          recordedDate: '2026-05-17',
        }),
        makeActivity({
          sessionId: 'session-2',
          manualOnly: false,
          source: 'manual',
          recordedDate: '2026-05-18',
        }),
        makeActivity({
          sessionId: 'session-3',
          manualOnly: true,
          source: 'manual',
          recordedDate: '2026-05-19',
        }),
      ];

      // Step 2: Parse the Garmin CSV
      const parsedActivities = parseGarminCsv(garminCsv, sessions, existingActivities);
      expect(parsedActivities.length).toBe(3);

      // Step 3: Apply the overwrite guard
      const result = applyOverwriteGuard(parsedActivities, existingActivities);

      // Step 4: Verify protected activities are excluded
      expect(result.skippedCount).toBe(2);
      expect(result.skippedSessionIds).toContain('session-1');
      expect(result.skippedSessionIds).toContain('session-3');

      // Only session-2 (unprotected) should be in activitiesToSave
      expect(result.activitiesToSave.length).toBe(1);
      expect(result.activitiesToSave[0].sessionId).toBe('session-2');
    });

    it('allows all Garmin activities when no existing activities are protected', () => {
      const existingActivities: ActivityData[] = [
        makeActivity({
          sessionId: 'session-1',
          manualOnly: false,
          source: 'manual',
          recordedDate: '2026-05-17',
        }),
        makeActivity({
          sessionId: 'session-2',
          source: 'manual',
          recordedDate: '2026-05-18',
        }),
      ];

      const parsedActivities = parseGarminCsv(garminCsv, sessions, existingActivities);
      const result = applyOverwriteGuard(parsedActivities, existingActivities);

      expect(result.skippedCount).toBe(0);
      expect(result.activitiesToSave.length).toBe(parsedActivities.length);
    });

    it('allows new Garmin activities with no matching existing entry', () => {
      // No existing activities at all
      const parsedActivities = parseGarminCsv(garminCsv, sessions, []);
      const result = applyOverwriteGuard(parsedActivities, []);

      expect(result.skippedCount).toBe(0);
      expect(result.activitiesToSave.length).toBe(parsedActivities.length);
    });

    it('preserves original manual activity data when protected', () => {
      const manualActivity = makeActivity({
        sessionId: 'session-1',
        manualOnly: true,
        source: 'manual',
        recordedDate: '2026-05-17',
        actualDistanceKm: 9.5,
        actualDurationMinutes: 50,
        temperature: 22,
        notes: 'Felt great today',
      });

      const existingActivities = [manualActivity];
      const parsedActivities = parseGarminCsv(garminCsv, sessions, existingActivities);
      const result = applyOverwriteGuard(parsedActivities, existingActivities);

      // The protected activity should not appear in activitiesToSave
      expect(result.activitiesToSave.find((a) => a.sessionId === 'session-1')).toBeUndefined();
      expect(result.skippedSessionIds).toContain('session-1');

      // The original manual activity data remains unchanged (it was never modified)
      expect(manualActivity.actualDistanceKm).toBe(9.5);
      expect(manualActivity.temperature).toBe(22);
      expect(manualActivity.notes).toBe('Felt great today');
    });
  });

  describe('manualOnly flag persistence through IndexedDB save/load cycle', () => {
    // fake-indexeddb/auto is loaded in test setup, providing a global IndexedDB implementation.
    // We use a single storage instance and unique IDs per test to avoid conflicts.
    const storage = createIndexedDBStorageService();

    it('persists manualOnly=true through save and load', async () => {
      const activity = makeActivity({
        id: 'persist-test-1',
        sessionId: 'session-persist-1',
        manualOnly: true,
        source: 'manual',
      });

      await storage.saveActivity(activity);
      const loaded = await storage.getActivityForSession('session-persist-1');

      expect(loaded).not.toBeNull();
      expect(loaded!.manualOnly).toBe(true);
      expect(loaded!.sessionId).toBe('session-persist-1');
      expect(loaded!.source).toBe('manual');
    });

    it('persists manualOnly=false through save and load', async () => {
      const activity = makeActivity({
        id: 'persist-test-2',
        sessionId: 'session-persist-2',
        manualOnly: false,
        source: 'manual',
      });

      await storage.saveActivity(activity);
      const loaded = await storage.getActivityForSession('session-persist-2');

      expect(loaded).not.toBeNull();
      expect(loaded!.manualOnly).toBe(false);
    });

    it('persists activity without manualOnly field (undefined)', async () => {
      const activity = makeActivity({
        id: 'persist-test-3',
        sessionId: 'session-persist-3',
        source: 'garmin_csv',
      });
      // Ensure manualOnly is not set
      delete (activity as Record<string, unknown>).manualOnly;

      await storage.saveActivity(activity);
      const loaded = await storage.getActivityForSession('session-persist-3');

      expect(loaded).not.toBeNull();
      expect(loaded!.manualOnly).toBeUndefined();
    });

    it('preserves manualOnly flag when activity is updated', async () => {
      const activity = makeActivity({
        id: 'persist-test-4',
        sessionId: 'session-persist-4',
        manualOnly: true,
        source: 'manual',
        actualDistanceKm: 10,
      });

      // Save initial
      await storage.saveActivity(activity);

      // Update with new distance but keep manualOnly
      const updated = { ...activity, actualDistanceKm: 12 };
      await storage.saveActivity(updated);

      const loaded = await storage.getActivityForSession('session-persist-4');
      expect(loaded).not.toBeNull();
      expect(loaded!.manualOnly).toBe(true);
      expect(loaded!.actualDistanceKm).toBe(12);
    });

    it('persists temperature and interval fields alongside manualOnly', async () => {
      const activity = makeActivity({
        id: 'persist-test-5',
        sessionId: 'session-persist-5',
        manualOnly: true,
        source: 'manual',
        temperature: 18.5,
        workPaceSecondsPerKm: 270,
        restPaceSecondsPerKm: 360,
        repetitions: 6,
      });

      await storage.saveActivity(activity);
      const loaded = await storage.getActivityForSession('session-persist-5');

      expect(loaded).not.toBeNull();
      expect(loaded!.manualOnly).toBe(true);
      expect(loaded!.temperature).toBe(18.5);
      expect(loaded!.workPaceSecondsPerKm).toBe(270);
      expect(loaded!.restPaceSecondsPerKm).toBe(360);
      expect(loaded!.repetitions).toBe(6);
    });

    it('full cycle: save activity, load all, apply guard on re-import', async () => {
      // Save a protected activity
      const protectedActivity = makeActivity({
        id: 'cycle-test-1',
        sessionId: 'session-cycle-1',
        manualOnly: true,
        source: 'manual',
        recordedDate: '2026-06-01',
        actualDistanceKm: 8,
      });

      const unprotectedActivity = makeActivity({
        id: 'cycle-test-2',
        sessionId: 'session-cycle-2',
        manualOnly: false,
        source: 'manual',
        recordedDate: '2026-06-02',
      });

      await storage.saveActivity(protectedActivity);
      await storage.saveActivity(unprotectedActivity);

      // Load activities for these specific sessions
      const loadedProtected = await storage.getActivityForSession('session-cycle-1');
      const loadedUnprotected = await storage.getActivityForSession('session-cycle-2');
      expect(loadedProtected).not.toBeNull();
      expect(loadedUnprotected).not.toBeNull();

      const existingActivities = [loadedProtected!, loadedUnprotected!];

      // Simulate a new Garmin import with activities matching both sessions
      const newParsedActivities: ActivityData[] = [
        makeActivity({
          id: 'garmin-1',
          sessionId: 'session-cycle-1',
          source: 'garmin_csv',
          actualDistanceKm: 8.5,
        }),
        makeActivity({
          id: 'garmin-2',
          sessionId: 'session-cycle-2',
          source: 'garmin_csv',
          actualDistanceKm: 11,
        }),
      ];

      // Apply guard using loaded activities
      const result = applyOverwriteGuard(newParsedActivities, existingActivities);

      // Protected activity should be skipped
      expect(result.skippedCount).toBe(1);
      expect(result.skippedSessionIds).toContain('session-cycle-1');

      // Unprotected activity should be overwritten
      expect(result.activitiesToSave.length).toBe(1);
      expect(result.activitiesToSave[0].sessionId).toBe('session-cycle-2');
    });
  });

  describe('manualOnly flag persistence through reducer', () => {
    it('SAVE_ACTIVITY preserves manualOnly=true in state', () => {
      const activity = makeActivity({
        sessionId: 'reducer-test-1',
        manualOnly: true,
        source: 'manual',
      });

      const newState = planReducer(initialState, {
        type: 'SAVE_ACTIVITY',
        activity,
      });

      expect(newState.activities.length).toBe(1);
      expect(newState.activities[0].manualOnly).toBe(true);
      expect(newState.activities[0].sessionId).toBe('reducer-test-1');
    });

    it('SAVE_ACTIVITY replaces existing activity for same sessionId', () => {
      // First save
      const original = makeActivity({
        sessionId: 'reducer-test-2',
        manualOnly: true,
        source: 'manual',
        actualDistanceKm: 10,
      });

      let state = planReducer(initialState, {
        type: 'SAVE_ACTIVITY',
        activity: original,
      });

      // Second save with same sessionId (simulating overwrite)
      const updated = makeActivity({
        id: 'new-id',
        sessionId: 'reducer-test-2',
        manualOnly: false,
        source: 'garmin_csv',
        actualDistanceKm: 10.5,
      });

      state = planReducer(state, {
        type: 'SAVE_ACTIVITY',
        activity: updated,
      });

      // Should only have one activity for this sessionId
      expect(state.activities.length).toBe(1);
      expect(state.activities[0].manualOnly).toBe(false);
      expect(state.activities[0].actualDistanceKm).toBe(10.5);
    });

    it('guard prevents overwrite before dispatch, preserving protected activity in state', () => {
      // Simulate the full flow: existing state with protected activity
      const protectedActivity = makeActivity({
        sessionId: 'guard-flow-1',
        manualOnly: true,
        source: 'manual',
        actualDistanceKm: 9,
      });

      const stateWithProtected = planReducer(initialState, {
        type: 'SAVE_ACTIVITY',
        activity: protectedActivity,
      });

      // Simulate parsed Garmin activities
      const garminActivity = makeActivity({
        id: 'garmin-new',
        sessionId: 'guard-flow-1',
        source: 'garmin_csv',
        actualDistanceKm: 9.5,
      });

      // Apply guard before dispatching
      const result = applyOverwriteGuard([garminActivity], stateWithProtected.activities);

      // Guard should skip the protected activity
      expect(result.skippedCount).toBe(1);
      expect(result.activitiesToSave.length).toBe(0);

      // State remains unchanged (no dispatch for skipped activities)
      expect(stateWithProtected.activities[0].manualOnly).toBe(true);
      expect(stateWithProtected.activities[0].actualDistanceKm).toBe(9);
    });
  });
});
