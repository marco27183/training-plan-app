import { describe, it, expect } from 'vitest';
import { planReducer } from './PlanContext';
import type {
  PlanState,
  PlanAction,
  TrainingPlan,
  PlanEntry,
  SessionSurvey,
  HealthEntry,
  WeeklyNote,
  UndoEntry,
} from '../types/index';

/**
 * Unit tests for new reducer actions added by the training-lifecycle-management spec.
 * Validates: Requirements 1.1, 11.2, 8.3, 13.4
 */

// === Test Fixtures ===

function createMockPlan(): TrainingPlan {
  return {
    id: 'plan-1',
    raceDate: '2026-09-19',
    startDate: '2026-05-12',
    weeks: [
      {
        weekNumber: 1,
        startDate: '2026-05-12',
        endDate: '2026-05-18',
        trainingBlock: 'base',
        isRecoveryWeek: false,
        isLimitedPeriod: false,
        targetVolumeKm: 40,
        sessions: [
          {
            id: 'session-1',
            type: 'easy_run',
            title: 'Easy Run',
            durationMinutes: 45,
            isCompleted: false,
            originalDate: '2026-05-12',
            scheduledDate: '2026-05-12',
            weekNumber: 1,
            trainingBlock: 'base',
          },
          {
            id: 'session-2',
            type: 'interval',
            title: 'Intervals',
            durationMinutes: 50,
            isCompleted: false,
            originalDate: '2026-05-14',
            scheduledDate: '2026-05-14',
            weekNumber: 1,
            trainingBlock: 'base',
          },
        ],
      },
      {
        weekNumber: 2,
        startDate: '2026-05-19',
        endDate: '2026-05-25',
        trainingBlock: 'base',
        isRecoveryWeek: false,
        isLimitedPeriod: false,
        targetVolumeKm: 45,
        sessions: [
          {
            id: 'session-3',
            type: 'long_run',
            title: 'Long Run',
            durationMinutes: 90,
            isCompleted: false,
            originalDate: '2026-05-19',
            scheduledDate: '2026-05-19',
            weekNumber: 2,
            trainingBlock: 'base',
          },
        ],
      },
    ],
    createdAt: '2026-05-01T00:00:00.000Z',
    lastModifiedAt: '2026-05-01T00:00:00.000Z',
    version: 1,
  };
}

function createBaseState(): PlanState {
  const plan = createMockPlan();
  const entry: PlanEntry = {
    plan,
    category: 'running',
    label: 'Running Plan',
    isVisible: true,
    isActive: true,
  };
  return {
    plans: [entry],
    plan,
    currentWeekNumber: 1,
    currentMonth: { year: 2026, month: 4 },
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
}

// === Tests ===

describe('planReducer - SKIP_WEEK', () => {
  it('marks all sessions in the skipped week as completed and adds an adjustment', () => {
    const state = createBaseState();
    const action: PlanAction = {
      type: 'SKIP_WEEK',
      weekNumber: 1,
      reason: 'holiday',
      shiftRemaining: false,
    };

    const newState = planReducer(state, action);

    // All sessions in week 1 should be marked as completed (skipped)
    const week1 = newState.plan!.weeks.find((w) => w.weekNumber === 1)!;
    expect(week1.sessions.every((s) => s.isCompleted)).toBe(true);

    // An adjustment should be added
    expect(newState.adjustments).toHaveLength(1);
    expect(newState.adjustments[0].reason).toBe('holiday');
    expect(newState.adjustments[0].skippedWeeks).toContain(1);
  });

  it('returns state unchanged when no active plan exists', () => {
    const state: PlanState = {
      ...createBaseState(),
      plans: [],
      plan: null,
    };
    const action: PlanAction = {
      type: 'SKIP_WEEK',
      weekNumber: 1,
      reason: 'holiday',
      shiftRemaining: false,
    };

    const newState = planReducer(state, action);
    expect(newState).toEqual(state);
  });
});

describe('planReducer - UNDO', () => {
  it('pops the top entry from the undo stack', () => {
    const undoEntry: UndoEntry = {
      id: 'undo-1',
      actionType: 'TOGGLE_COMPLETION',
      timestamp: '2026-05-12T10:00:00.000Z',
      inverseAction: { type: 'TOGGLE_COMPLETION', sessionId: 'session-1' },
      description: 'Undo toggle completion',
    };

    const state: PlanState = {
      ...createBaseState(),
      undoStack: {
        entries: [undoEntry],
        maxSize: 10,
      },
    };

    const action: PlanAction = { type: 'UNDO' };
    const newState = planReducer(state, action);

    // The undo stack should be empty after popping
    expect(newState.undoStack.entries).toHaveLength(0);
  });

  it('returns state unchanged when undo stack is empty', () => {
    const state = createBaseState();
    const action: PlanAction = { type: 'UNDO' };

    const newState = planReducer(state, action);
    expect(newState).toEqual(state);
  });

  it('pops only the most recent entry when multiple entries exist', () => {
    const entry1: UndoEntry = {
      id: 'undo-1',
      actionType: 'TOGGLE_COMPLETION',
      timestamp: '2026-05-12T10:00:00.000Z',
      inverseAction: { type: 'TOGGLE_COMPLETION', sessionId: 'session-1' },
      description: 'Undo toggle 1',
    };
    const entry2: UndoEntry = {
      id: 'undo-2',
      actionType: 'DELETE_SESSION',
      timestamp: '2026-05-12T11:00:00.000Z',
      inverseAction: { type: 'ADD_SESSION', session: createMockPlan().weeks[0].sessions[0], planId: 'plan-1' },
      description: 'Undo delete session',
    };

    const state: PlanState = {
      ...createBaseState(),
      undoStack: {
        entries: [entry1, entry2],
        maxSize: 10,
      },
    };

    const action: PlanAction = { type: 'UNDO' };
    const newState = planReducer(state, action);

    // Only entry2 (most recent) should be popped; entry1 remains
    expect(newState.undoStack.entries).toHaveLength(1);
    expect(newState.undoStack.entries[0].id).toBe('undo-1');
  });
});

describe('planReducer - SAVE_SURVEY', () => {
  it('appends a survey to the surveys array', () => {
    const state = createBaseState();
    const survey: SessionSurvey = {
      id: 'survey-1',
      sessionId: 'session-1',
      recordedDate: '2026-05-12',
      feeling: 4,
      painLevel: 1,
      perceivedIntensity: 3,
      notes: 'Felt good',
    };

    const action: PlanAction = { type: 'SAVE_SURVEY', survey };
    const newState = planReducer(state, action);

    expect(newState.surveys).toHaveLength(1);
    expect(newState.surveys[0]).toEqual(survey);
  });

  it('appends multiple surveys without overwriting', () => {
    const survey1: SessionSurvey = {
      id: 'survey-1',
      sessionId: 'session-1',
      recordedDate: '2026-05-12',
      feeling: 4,
      painLevel: 0,
      perceivedIntensity: 3,
    };
    const survey2: SessionSurvey = {
      id: 'survey-2',
      sessionId: 'session-2',
      recordedDate: '2026-05-14',
      feeling: 3,
      painLevel: 2,
      perceivedIntensity: 4,
      painLocation: 'left knee',
    };

    let state = createBaseState();
    state = planReducer(state, { type: 'SAVE_SURVEY', survey: survey1 });
    state = planReducer(state, { type: 'SAVE_SURVEY', survey: survey2 });

    expect(state.surveys).toHaveLength(2);
    expect(state.surveys[0]).toEqual(survey1);
    expect(state.surveys[1]).toEqual(survey2);
  });
});

describe('planReducer - LOAD_HEALTH_ENTRIES', () => {
  it('populates healthEntries from loaded data', () => {
    const state = createBaseState();
    const entries: HealthEntry[] = [
      { id: 'he-1', date: '2026-05-12', restingHR: 52, weight: 72 },
      { id: 'he-2', date: '2026-05-13', restingHR: 54 },
      { id: 'he-3', date: '2026-05-14', restingHR: 51, weight: 71.5 },
    ];

    const action: PlanAction = { type: 'LOAD_HEALTH_ENTRIES', entries };
    const newState = planReducer(state, action);

    expect(newState.healthEntries).toHaveLength(3);
    expect(newState.healthEntries).toEqual(entries);
  });

  it('replaces existing healthEntries with loaded data', () => {
    const state: PlanState = {
      ...createBaseState(),
      healthEntries: [{ id: 'old-1', date: '2026-05-01', restingHR: 60 }],
    };
    const entries: HealthEntry[] = [
      { id: 'he-1', date: '2026-05-12', restingHR: 52 },
    ];

    const action: PlanAction = { type: 'LOAD_HEALTH_ENTRIES', entries };
    const newState = planReducer(state, action);

    expect(newState.healthEntries).toHaveLength(1);
    expect(newState.healthEntries[0].id).toBe('he-1');
  });
});

describe('planReducer - SAVE_WEEKLY_NOTE', () => {
  it('adds a new weekly note to weeklyNotes', () => {
    const state = createBaseState();
    const note: WeeklyNote = {
      id: 'note-1',
      weekNumber: 1,
      planId: 'plan-1',
      date: '2026-05-18',
      overallFeeling: 4,
      sleepQuality: 3,
      stressLevel: 2,
      notes: 'Good week overall',
    };

    const action: PlanAction = { type: 'SAVE_WEEKLY_NOTE', note };
    const newState = planReducer(state, action);

    expect(newState.weeklyNotes).toHaveLength(1);
    expect(newState.weeklyNotes[0]).toEqual(note);
  });

  it('updates an existing note for the same week and plan', () => {
    const existingNote: WeeklyNote = {
      id: 'note-1',
      weekNumber: 1,
      planId: 'plan-1',
      date: '2026-05-18',
      overallFeeling: 3,
      sleepQuality: 3,
      stressLevel: 3,
      notes: 'Original note',
    };
    const state: PlanState = {
      ...createBaseState(),
      weeklyNotes: [existingNote],
    };

    const updatedNote: WeeklyNote = {
      id: 'note-1-updated',
      weekNumber: 1,
      planId: 'plan-1',
      date: '2026-05-18',
      overallFeeling: 5,
      sleepQuality: 4,
      stressLevel: 1,
      notes: 'Updated note - great week!',
    };

    const action: PlanAction = { type: 'SAVE_WEEKLY_NOTE', note: updatedNote };
    const newState = planReducer(state, action);

    // Should replace, not append
    expect(newState.weeklyNotes).toHaveLength(1);
    expect(newState.weeklyNotes[0].notes).toBe('Updated note - great week!');
    expect(newState.weeklyNotes[0].overallFeeling).toBe(5);
  });
});

describe('planReducer - SET_WEIGHT_TRACKING_ENABLED', () => {
  it('sets weightTrackingEnabled to true', () => {
    const state = createBaseState();
    expect(state.weightTrackingEnabled).toBe(false);

    const action: PlanAction = { type: 'SET_WEIGHT_TRACKING_ENABLED', enabled: true };
    const newState = planReducer(state, action);

    expect(newState.weightTrackingEnabled).toBe(true);
  });

  it('sets weightTrackingEnabled to false', () => {
    const state: PlanState = {
      ...createBaseState(),
      weightTrackingEnabled: true,
    };

    const action: PlanAction = { type: 'SET_WEIGHT_TRACKING_ENABLED', enabled: false };
    const newState = planReducer(state, action);

    expect(newState.weightTrackingEnabled).toBe(false);
  });
});
