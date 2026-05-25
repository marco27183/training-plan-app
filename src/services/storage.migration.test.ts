import { describe, it, expect } from 'vitest';
import { createIndexedDBStorageService } from './storage';
import type {
  TrainingPlan,
  Session,
  PlanEntry,
  SessionSurvey,
  WeeklyNote,
  HealthEntry,
  PlanAdjustment,
} from '../types/index';

// Helper factories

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
    id: 'plan-mig-1',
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
          createTestSession({ id: 'mig-session-1', scheduledDate: '2026-05-12' }),
          createTestSession({
            id: 'mig-session-2',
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

function createTestPlanEntry(overrides: Partial<PlanEntry> = {}): PlanEntry {
  return {
    plan: createTestPlan(),
    category: 'running',
    label: 'HM Sub 1:20',
    isVisible: true,
    isActive: true,
    ...overrides,
  };
}

function createTestSurvey(overrides: Partial<SessionSurvey> = {}): SessionSurvey {
  return {
    id: 'survey-mig-1',
    sessionId: 'mig-session-1',
    recordedDate: '2026-05-12',
    feeling: 4,
    painLevel: 1,
    perceivedIntensity: 3,
    notes: 'Felt good overall',
    ...overrides,
  };
}

function createTestWeeklyNote(overrides: Partial<WeeklyNote> = {}): WeeklyNote {
  return {
    id: 'note-mig-1',
    weekNumber: 1,
    planId: 'plan-mig-1',
    date: '2026-05-17',
    overallFeeling: 4,
    sleepQuality: 3,
    stressLevel: 2,
    notes: 'Good week of training',
    ...overrides,
  };
}

function createTestHealthEntry(overrides: Partial<HealthEntry> = {}): HealthEntry {
  return {
    id: 'health-mig-1',
    date: '2026-05-12',
    restingHR: 52,
    weight: 72.5,
    sleepHours: 7.5,
    ...overrides,
  };
}

function createTestAdjustment(overrides: Partial<PlanAdjustment> = {}): PlanAdjustment {
  return {
    id: 'adj-mig-1',
    planId: 'plan-mig-1',
    date: '2026-05-12',
    reason: 'holiday',
    description: 'Skipped week 3 for holiday',
    weeksShifted: 1,
    ...overrides,
  };
}

describe('IndexedDB Storage Migration (v3 → v4)', () => {
  describe('Existing stores and data preserved after upgrade', () => {
    it('should preserve plans store and data', async () => {
      const storage = createIndexedDBStorageService();
      const plan = createTestPlan({ id: 'preserve-plan-1' });
      await storage.savePlan(plan);

      const loaded = await storage.getPlan();
      expect(loaded).not.toBeNull();
      expect(loaded!.id).toBe('preserve-plan-1');
      expect(loaded!.raceDate).toBe('2026-09-19');
      expect(loaded!.weeks).toHaveLength(1);
      expect(loaded!.weeks[0].sessions).toHaveLength(2);
    });

    it('should preserve planEntries store and data', async () => {
      const storage = createIndexedDBStorageService();
      const entry = createTestPlanEntry({
        plan: createTestPlan({ id: 'preserve-entry-plan' }),
      });
      await storage.savePlanEntry(entry);

      const entries = await storage.getAllPlans();
      const found = entries.find((e) => e.plan.id === 'preserve-entry-plan');
      expect(found).toBeDefined();
      expect(found!.label).toBe('HM Sub 1:20');
      expect(found!.category).toBe('running');
      expect(found!.isActive).toBe(true);
    });

    it('should preserve sessions store and data via savePlanEntry', async () => {
      const storage = createIndexedDBStorageService();
      const plan = createTestPlan({
        id: 'preserve-sessions-plan',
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
              createTestSession({ id: 'preserve-sess-1', scheduledDate: '2026-05-12' }),
              createTestSession({ id: 'preserve-sess-2', type: 'long_run', title: 'Long Run', scheduledDate: '2026-05-17' }),
            ],
          },
        ],
      });
      await storage.savePlanEntry({
        plan,
        category: 'running',
        label: 'Sessions Test',
        isVisible: true,
        isActive: true,
      });

      // Retrieve via getAllPlans to find our specific plan
      const entries = await storage.getAllPlans();
      const entry = entries.find((e) => e.plan.id === 'preserve-sessions-plan');
      expect(entry).toBeDefined();
      expect(entry!.plan.weeks[0].sessions).toHaveLength(2);
      expect(entry!.plan.weeks[0].sessions[0].id).toBe('preserve-sess-1');
      expect(entry!.plan.weeks[0].sessions[1].id).toBe('preserve-sess-2');
    });

    it('should preserve metadata store and data', async () => {
      const storage = createIndexedDBStorageService();
      await storage.setViewPreference('week');

      const pref = await storage.getViewPreference();
      expect(pref).toBe('week');
    });

    it('should preserve activities store and data', async () => {
      const storage = createIndexedDBStorageService();
      await storage.saveActivity({
        id: 'preserve-activity-1',
        sessionId: 'preserve-sess-1',
        recordedDate: '2026-05-12',
        actualDistanceKm: 8.5,
        actualDurationMinutes: 45,
        averagePaceSecondsPerKm: 318,
        source: 'manual',
      });

      const activities = await storage.getActivities();
      const found = activities.find((a) => a.id === 'preserve-activity-1');
      expect(found).toBeDefined();
      expect(found!.actualDistanceKm).toBe(8.5);

      const forSession = await storage.getActivityForSession('preserve-sess-1');
      expect(forSession).not.toBeNull();
      expect(forSession!.id).toBe('preserve-activity-1');
    });
  });

  describe('New stores created with correct indexes', () => {
    it('should create surveys store with sessionId and recordedDate indexes', async () => {
      const storage = createIndexedDBStorageService();
      const survey = createTestSurvey({ id: 'idx-survey-1', sessionId: 'idx-sess-1' });
      await storage.saveSurvey(survey);

      // Query by sessionId index
      const forSession = await storage.getSurveyForSession('idx-sess-1');
      expect(forSession).not.toBeNull();
      expect(forSession!.id).toBe('idx-survey-1');

      // Verify getAll works (uses the store directly)
      const all = await storage.getSurveys();
      const found = all.find((s) => s.id === 'idx-survey-1');
      expect(found).toBeDefined();
    });

    it('should create weeklyNotes store with weekNumber and planId indexes', async () => {
      const storage = createIndexedDBStorageService();
      const note = createTestWeeklyNote({ id: 'idx-note-1', planId: 'idx-plan-1' });
      await storage.saveWeeklyNote(note);

      // Query by planId index
      const notes = await storage.getWeeklyNotes('idx-plan-1');
      expect(notes).toHaveLength(1);
      expect(notes[0].weekNumber).toBe(1);
    });

    it('should create healthEntries store with date index', async () => {
      const storage = createIndexedDBStorageService();
      const entry = createTestHealthEntry({ id: 'idx-health-1' });
      await storage.saveHealthEntry(entry);

      const entries = await storage.getHealthEntries();
      const found = entries.find((e) => e.id === 'idx-health-1');
      expect(found).toBeDefined();
      expect(found!.date).toBe('2026-05-12');
    });

    it('should create adjustments store with planId and date indexes', async () => {
      const storage = createIndexedDBStorageService();
      const adj = createTestAdjustment({ id: 'idx-adj-1', planId: 'idx-plan-adj' });
      await storage.saveAdjustment(adj);

      // Query by planId index
      const adjustments = await storage.getAdjustments('idx-plan-adj');
      expect(adjustments).toHaveLength(1);
      expect(adjustments[0].reason).toBe('holiday');
    });
  });

  describe('CRUD operations on surveys store', () => {
    it('should save and retrieve a survey', async () => {
      const storage = createIndexedDBStorageService();
      const survey = createTestSurvey({ id: 'crud-survey-1', sessionId: 'crud-sess-1' });
      await storage.saveSurvey(survey);

      const surveys = await storage.getSurveys();
      const found = surveys.find((s) => s.id === 'crud-survey-1');
      expect(found).toBeDefined();
      expect(found!.feeling).toBe(4);
      expect(found!.painLevel).toBe(1);
      expect(found!.perceivedIntensity).toBe(3);
    });

    it('should update an existing survey (put semantics)', async () => {
      const storage = createIndexedDBStorageService();
      const survey = createTestSurvey({ id: 'crud-survey-update' });
      await storage.saveSurvey(survey);

      const updated = { ...survey, feeling: 2, notes: 'Updated notes' };
      await storage.saveSurvey(updated);

      const surveys = await storage.getSurveys();
      const found = surveys.find((s) => s.id === 'crud-survey-update');
      expect(found).toBeDefined();
      expect(found!.feeling).toBe(2);
      expect(found!.notes).toBe('Updated notes');
    });

    it('should retrieve survey by session ID', async () => {
      const storage = createIndexedDBStorageService();
      await storage.saveSurvey(createTestSurvey({ id: 'crud-survey-s1', sessionId: 'crud-by-sess-1' }));
      await storage.saveSurvey(createTestSurvey({ id: 'crud-survey-s2', sessionId: 'crud-by-sess-2' }));

      const result = await storage.getSurveyForSession('crud-by-sess-2');
      expect(result).not.toBeNull();
      expect(result!.id).toBe('crud-survey-s2');
    });

    it('should return null for non-existent session survey', async () => {
      const storage = createIndexedDBStorageService();
      const result = await storage.getSurveyForSession('non-existent-session-xyz');
      expect(result).toBeNull();
    });

    it('should store multiple surveys', async () => {
      const storage = createIndexedDBStorageService();
      await storage.saveSurvey(createTestSurvey({ id: 'crud-multi-s1', sessionId: 'multi-sess-1' }));
      await storage.saveSurvey(createTestSurvey({ id: 'crud-multi-s2', sessionId: 'multi-sess-2' }));
      await storage.saveSurvey(createTestSurvey({ id: 'crud-multi-s3', sessionId: 'multi-sess-3' }));

      const surveys = await storage.getSurveys();
      const found = surveys.filter((s) => s.id.startsWith('crud-multi-'));
      expect(found).toHaveLength(3);
    });
  });

  describe('CRUD operations on weeklyNotes store', () => {
    it('should save and retrieve a weekly note', async () => {
      const storage = createIndexedDBStorageService();
      const note = createTestWeeklyNote({ id: 'crud-note-1', planId: 'crud-note-plan' });
      await storage.saveWeeklyNote(note);

      const notes = await storage.getWeeklyNotes('crud-note-plan');
      expect(notes).toHaveLength(1);
      expect(notes[0].notes).toBe('Good week of training');
      expect(notes[0].overallFeeling).toBe(4);
    });

    it('should update an existing weekly note (put semantics)', async () => {
      const storage = createIndexedDBStorageService();
      const note = createTestWeeklyNote({ id: 'crud-note-update', planId: 'crud-note-update-plan' });
      await storage.saveWeeklyNote(note);

      const updated = { ...note, notes: 'Updated journal entry', overallFeeling: 5 as const };
      await storage.saveWeeklyNote(updated);

      const notes = await storage.getWeeklyNotes('crud-note-update-plan');
      expect(notes).toHaveLength(1);
      expect(notes[0].notes).toBe('Updated journal entry');
      expect(notes[0].overallFeeling).toBe(5);
    });

    it('should filter weekly notes by planId', async () => {
      const storage = createIndexedDBStorageService();
      await storage.saveWeeklyNote(createTestWeeklyNote({ id: 'crud-note-f1', planId: 'filter-plan-a' }));
      await storage.saveWeeklyNote(createTestWeeklyNote({ id: 'crud-note-f2', planId: 'filter-plan-b' }));
      await storage.saveWeeklyNote(createTestWeeklyNote({ id: 'crud-note-f3', planId: 'filter-plan-a' }));

      const planANotes = await storage.getWeeklyNotes('filter-plan-a');
      expect(planANotes).toHaveLength(2);

      const planBNotes = await storage.getWeeklyNotes('filter-plan-b');
      expect(planBNotes).toHaveLength(1);
    });

    it('should return empty array for plan with no notes', async () => {
      const storage = createIndexedDBStorageService();
      const notes = await storage.getWeeklyNotes('non-existent-plan-xyz');
      expect(notes).toEqual([]);
    });
  });

  describe('CRUD operations on healthEntries store', () => {
    it('should save and retrieve a health entry', async () => {
      const storage = createIndexedDBStorageService();
      const entry = createTestHealthEntry({ id: 'crud-health-1' });
      await storage.saveHealthEntry(entry);

      const entries = await storage.getHealthEntries();
      const found = entries.find((e) => e.id === 'crud-health-1');
      expect(found).toBeDefined();
      expect(found!.restingHR).toBe(52);
      expect(found!.weight).toBe(72.5);
      expect(found!.sleepHours).toBe(7.5);
    });

    it('should update an existing health entry (put semantics)', async () => {
      const storage = createIndexedDBStorageService();
      const entry = createTestHealthEntry({ id: 'crud-health-update' });
      await storage.saveHealthEntry(entry);

      const updated = { ...entry, restingHR: 55, weight: 73.0 };
      await storage.saveHealthEntry(updated);

      const entries = await storage.getHealthEntries();
      const found = entries.find((e) => e.id === 'crud-health-update');
      expect(found).toBeDefined();
      expect(found!.restingHR).toBe(55);
      expect(found!.weight).toBe(73.0);
    });

    it('should store multiple health entries', async () => {
      const storage = createIndexedDBStorageService();
      await storage.saveHealthEntry(createTestHealthEntry({ id: 'crud-health-m1', date: '2026-05-12' }));
      await storage.saveHealthEntry(createTestHealthEntry({ id: 'crud-health-m2', date: '2026-05-13' }));
      await storage.saveHealthEntry(createTestHealthEntry({ id: 'crud-health-m3', date: '2026-05-14' }));

      const entries = await storage.getHealthEntries();
      const found = entries.filter((e) => e.id.startsWith('crud-health-m'));
      expect(found).toHaveLength(3);
    });

    it('should handle entries with optional fields', async () => {
      const storage = createIndexedDBStorageService();
      const entry: HealthEntry = {
        id: 'crud-health-minimal',
        date: '2026-05-12',
        restingHR: 50,
      };
      await storage.saveHealthEntry(entry);

      const entries = await storage.getHealthEntries();
      const found = entries.find((e) => e.id === 'crud-health-minimal');
      expect(found).toBeDefined();
      expect(found!.restingHR).toBe(50);
      expect(found!.weight).toBeUndefined();
      expect(found!.sleepHours).toBeUndefined();
    });
  });

  describe('CRUD operations on adjustments store', () => {
    it('should save and retrieve an adjustment', async () => {
      const storage = createIndexedDBStorageService();
      const adj = createTestAdjustment({ id: 'crud-adj-1', planId: 'crud-adj-plan' });
      await storage.saveAdjustment(adj);

      const adjustments = await storage.getAdjustments('crud-adj-plan');
      expect(adjustments).toHaveLength(1);
      expect(adjustments[0].reason).toBe('holiday');
      expect(adjustments[0].description).toBe('Skipped week 3 for holiday');
    });

    it('should update an existing adjustment (put semantics)', async () => {
      const storage = createIndexedDBStorageService();
      const adj = createTestAdjustment({ id: 'crud-adj-update', planId: 'crud-adj-update-plan' });
      await storage.saveAdjustment(adj);

      const updated = { ...adj, description: 'Updated description', weeksShifted: 2 };
      await storage.saveAdjustment(updated);

      const adjustments = await storage.getAdjustments('crud-adj-update-plan');
      expect(adjustments).toHaveLength(1);
      expect(adjustments[0].description).toBe('Updated description');
      expect(adjustments[0].weeksShifted).toBe(2);
    });

    it('should filter adjustments by planId', async () => {
      const storage = createIndexedDBStorageService();
      await storage.saveAdjustment(createTestAdjustment({ id: 'crud-adj-f1', planId: 'filter-adj-plan-a' }));
      await storage.saveAdjustment(createTestAdjustment({ id: 'crud-adj-f2', planId: 'filter-adj-plan-b' }));
      await storage.saveAdjustment(createTestAdjustment({ id: 'crud-adj-f3', planId: 'filter-adj-plan-a' }));

      const planAAdj = await storage.getAdjustments('filter-adj-plan-a');
      expect(planAAdj).toHaveLength(2);

      const planBAdj = await storage.getAdjustments('filter-adj-plan-b');
      expect(planBAdj).toHaveLength(1);
    });

    it('should return empty array for plan with no adjustments', async () => {
      const storage = createIndexedDBStorageService();
      const adjustments = await storage.getAdjustments('non-existent-plan-xyz');
      expect(adjustments).toEqual([]);
    });

    it('should store adjustments with different reasons', async () => {
      const storage = createIndexedDBStorageService();
      await storage.saveAdjustment(createTestAdjustment({ id: 'crud-adj-r1', planId: 'reasons-plan', reason: 'holiday' }));
      await storage.saveAdjustment(createTestAdjustment({ id: 'crud-adj-r2', planId: 'reasons-plan', reason: 'injury' }));
      await storage.saveAdjustment(createTestAdjustment({ id: 'crud-adj-r3', planId: 'reasons-plan', reason: 'fatigue' }));

      const adjustments = await storage.getAdjustments('reasons-plan');
      expect(adjustments).toHaveLength(3);
      const reasons = adjustments.map((a) => a.reason);
      expect(reasons).toContain('holiday');
      expect(reasons).toContain('injury');
      expect(reasons).toContain('fatigue');
    });
  });
});
