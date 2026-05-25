import { describe, it, expect } from 'vitest';
import { planReducer } from '../context/PlanContext';
import { buildInverseAction, pushUndo, popUndo, createUndoStack } from './undoManager';
import type { PlanState, PlanEntry, TrainingPlan, Session, WeekPlan } from '../types/index';

// === Test Helpers ===

function createTestSession(overrides: Partial<Session> = {}): Session {
  return {
    id: 'session-1',
    type: 'easy_run',
    title: 'Easy Run',
    durationMinutes: 45,
    isCompleted: false,
    originalDate: '2025-03-10',
    scheduledDate: '2025-03-10',
    weekNumber: 1,
    trainingBlock: 'base',
    ...overrides,
  };
}

function createTestWeek(overrides: Partial<WeekPlan> = {}): WeekPlan {
  return {
    weekNumber: 1,
    startDate: '2025-03-10',
    endDate: '2025-03-16',
    trainingBlock: 'base',
    isRecoveryWeek: false,
    isLimitedPeriod: false,
    targetVolumeKm: 30,
    sessions: [createTestSession()],
    ...overrides,
  };
}

function createTestPlan(overrides: Partial<TrainingPlan> = {}): TrainingPlan {
  return {
    id: 'plan-1',
    raceDate: '2025-06-15',
    startDate: '2025-03-10',
    weeks: [createTestWeek()],
    createdAt: '2025-03-01T00:00:00.000Z',
    lastModifiedAt: '2025-03-01T00:00:00.000Z',
    version: 1,
    ...overrides,
  };
}

function createTestState(overrides: Partial<PlanState> = {}): PlanState {
  const plan = createTestPlan();
  const entry: PlanEntry = {
    plan,
    category: 'running',
    label: 'Test Plan',
    isVisible: true,
    isActive: true,
  };
  return {
    plans: [entry],
    plan,
    currentWeekNumber: 1,
    currentMonth: { year: 2025, month: 2 },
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
    undoStack: createUndoStack(),
    injuryMode: { isActive: false },
    weightTrackingEnabled: false,
    ...overrides,
  };
}

// === Integration Tests ===

describe('UndoManager Integration: Full Undo Flow', () => {
  describe('DELETE_SESSION undo flow', () => {
    it('should restore a deleted session after undo (action → undo → verify original state)', () => {
      // Setup: state with one session
      const state = createTestState();
      const originalSession = state.plans[0].plan.weeks[0].sessions[0];

      // Step 1: Build inverse action BEFORE applying DELETE_SESSION
      const undoEntry = buildInverseAction(
        { type: 'DELETE_SESSION', sessionId: 'session-1' },
        state
      );
      expect(undoEntry).not.toBeNull();

      // Step 2: Apply DELETE_SESSION via planReducer
      const stateAfterDelete = planReducer(state, {
        type: 'DELETE_SESSION',
        sessionId: 'session-1',
      });

      // Verify session is removed
      const sessionsAfterDelete = stateAfterDelete.plans[0].plan.weeks[0].sessions;
      expect(sessionsAfterDelete).toHaveLength(0);

      // Step 3: Push undo entry onto the stack
      const stack = pushUndo(createUndoStack(), undoEntry!);
      expect(stack.entries).toHaveLength(1);

      // Step 4: Pop the undo entry
      const { entry: poppedEntry, stack: stackAfterPop } = popUndo(stack);
      expect(poppedEntry).not.toBeNull();
      expect(stackAfterPop.entries).toHaveLength(0);

      // Step 5: Apply the inverse action (ADD_SESSION) via planReducer
      const stateAfterUndo = planReducer(stateAfterDelete, poppedEntry!.inverseAction);

      // Step 6: Verify the session is restored
      const restoredSessions = stateAfterUndo.plans[0].plan.weeks[0].sessions;
      expect(restoredSessions).toHaveLength(1);
      expect(restoredSessions[0].id).toBe(originalSession.id);
      expect(restoredSessions[0].title).toBe(originalSession.title);
      expect(restoredSessions[0].type).toBe(originalSession.type);
      expect(restoredSessions[0].scheduledDate).toBe(originalSession.scheduledDate);
      expect(restoredSessions[0].isCompleted).toBe(originalSession.isCompleted);
      expect(restoredSessions[0].durationMinutes).toBe(originalSession.durationMinutes);
    });
  });

  describe('TOGGLE_COMPLETION undo flow', () => {
    it('should restore original completion state after undo', () => {
      // Setup: state with an incomplete session
      const state = createTestState();
      const originalCompleted = state.plans[0].plan.weeks[0].sessions[0].isCompleted;
      expect(originalCompleted).toBe(false);

      // Step 1: Build inverse action BEFORE toggling
      const undoEntry = buildInverseAction(
        { type: 'TOGGLE_COMPLETION', sessionId: 'session-1' },
        state
      );
      expect(undoEntry).not.toBeNull();

      // Step 2: Apply TOGGLE_COMPLETION via planReducer
      const stateAfterToggle = planReducer(state, {
        type: 'TOGGLE_COMPLETION',
        sessionId: 'session-1',
      });

      // Verify completion toggled
      const toggledSession = stateAfterToggle.plans[0].plan.weeks[0].sessions[0];
      expect(toggledSession.isCompleted).toBe(true);

      // Step 3: Push undo entry onto the stack
      const stack = pushUndo(createUndoStack(), undoEntry!);

      // Step 4: Pop the undo entry
      const { entry: poppedEntry } = popUndo(stack);
      expect(poppedEntry).not.toBeNull();

      // Step 5: Apply the inverse action (TOGGLE_COMPLETION again) via planReducer
      const stateAfterUndo = planReducer(stateAfterToggle, poppedEntry!.inverseAction);

      // Step 6: Verify completion restored to original
      const restoredSession = stateAfterUndo.plans[0].plan.weeks[0].sessions[0];
      expect(restoredSession.isCompleted).toBe(originalCompleted);
    });

    it('should restore completed → incomplete after undo', () => {
      // Setup: state with a completed session
      const state = createTestState({
        plans: [{
          plan: createTestPlan({
            weeks: [createTestWeek({
              sessions: [createTestSession({ isCompleted: true })],
            })],
          }),
          category: 'running',
          label: 'Test Plan',
          isVisible: true,
          isActive: true,
        }],
      });
      const originalCompleted = state.plans[0].plan.weeks[0].sessions[0].isCompleted;
      expect(originalCompleted).toBe(true);

      // Build inverse, apply toggle, undo
      const undoEntry = buildInverseAction(
        { type: 'TOGGLE_COMPLETION', sessionId: 'session-1' },
        state
      );
      const stateAfterToggle = planReducer(state, {
        type: 'TOGGLE_COMPLETION',
        sessionId: 'session-1',
      });
      expect(stateAfterToggle.plans[0].plan.weeks[0].sessions[0].isCompleted).toBe(false);

      const stack = pushUndo(createUndoStack(), undoEntry!);
      const { entry: poppedEntry } = popUndo(stack);
      const stateAfterUndo = planReducer(stateAfterToggle, poppedEntry!.inverseAction);

      expect(stateAfterUndo.plans[0].plan.weeks[0].sessions[0].isCompleted).toBe(true);
    });
  });

  describe('MOVE_SESSION undo flow', () => {
    it('should restore original scheduledDate after undo', () => {
      // Setup: state with a session on 2025-03-10
      const state = createTestState();
      const originalDate = state.plans[0].plan.weeks[0].sessions[0].scheduledDate;
      expect(originalDate).toBe('2025-03-10');

      const newDate = '2025-03-12';

      // Step 1: Build inverse action BEFORE moving
      const undoEntry = buildInverseAction(
        { type: 'MOVE_SESSION', sessionId: 'session-1', newDate },
        state
      );
      expect(undoEntry).not.toBeNull();

      // Step 2: Apply MOVE_SESSION via planReducer
      const stateAfterMove = planReducer(state, {
        type: 'MOVE_SESSION',
        sessionId: 'session-1',
        newDate,
      });

      // Verify date changed
      const movedSession = stateAfterMove.plans[0].plan.weeks[0].sessions[0];
      expect(movedSession.scheduledDate).toBe(newDate);

      // Step 3: Push undo entry onto the stack
      const stack = pushUndo(createUndoStack(), undoEntry!);

      // Step 4: Pop the undo entry
      const { entry: poppedEntry } = popUndo(stack);
      expect(poppedEntry).not.toBeNull();

      // Step 5: Apply the inverse action (MOVE_SESSION back to original date) via planReducer
      const stateAfterUndo = planReducer(stateAfterMove, poppedEntry!.inverseAction);

      // Step 6: Verify date restored to original
      const restoredSession = stateAfterUndo.plans[0].plan.weeks[0].sessions[0];
      expect(restoredSession.scheduledDate).toBe(originalDate);
    });

    it('should handle multiple moves and undo the last one', () => {
      const state = createTestState();
      const originalDate = '2025-03-10';

      // First move: 2025-03-10 → 2025-03-11
      const undoEntry1 = buildInverseAction(
        { type: 'MOVE_SESSION', sessionId: 'session-1', newDate: '2025-03-11' },
        state
      );
      const stateAfterMove1 = planReducer(state, {
        type: 'MOVE_SESSION',
        sessionId: 'session-1',
        newDate: '2025-03-11',
      });

      // Second move: 2025-03-11 → 2025-03-14
      const undoEntry2 = buildInverseAction(
        { type: 'MOVE_SESSION', sessionId: 'session-1', newDate: '2025-03-14' },
        stateAfterMove1
      );
      const stateAfterMove2 = planReducer(stateAfterMove1, {
        type: 'MOVE_SESSION',
        sessionId: 'session-1',
        newDate: '2025-03-14',
      });

      expect(stateAfterMove2.plans[0].plan.weeks[0].sessions[0].scheduledDate).toBe('2025-03-14');

      // Push both undo entries
      let stack = pushUndo(createUndoStack(), undoEntry1!);
      stack = pushUndo(stack, undoEntry2!);

      // Pop the most recent (undoes second move: 2025-03-14 → 2025-03-11)
      const { entry: poppedEntry2, stack: stackAfterPop } = popUndo(stack);
      const stateAfterUndo2 = planReducer(stateAfterMove2, poppedEntry2!.inverseAction);
      expect(stateAfterUndo2.plans[0].plan.weeks[0].sessions[0].scheduledDate).toBe('2025-03-11');

      // Pop the next (undoes first move: 2025-03-11 → 2025-03-10)
      const { entry: poppedEntry1 } = popUndo(stackAfterPop);
      const stateAfterUndo1 = planReducer(stateAfterUndo2, poppedEntry1!.inverseAction);
      expect(stateAfterUndo1.plans[0].plan.weeks[0].sessions[0].scheduledDate).toBe(originalDate);
    });
  });
});
