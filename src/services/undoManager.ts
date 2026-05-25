import { v4 as uuidv4 } from 'uuid';
import type {
  UndoStack,
  UndoEntry,
  UndoableActionType,
  PlanAction,
  PlanState,
  Session,
  ActivityData,
} from '../types/index';

/**
 * Creates a new empty UndoStack with a max size of 10.
 */
export function createUndoStack(): UndoStack {
  return {
    entries: [],
    maxSize: 10,
  };
}

/**
 * Pushes an UndoEntry onto the stack.
 * If the stack exceeds maxSize, the oldest entry (index 0) is evicted (FIFO).
 * Returns a new UndoStack (immutable).
 */
export function pushUndo(stack: UndoStack, entry: UndoEntry): UndoStack {
  const newEntries = [...stack.entries, entry];
  // FIFO eviction: remove oldest entries if over maxSize
  while (newEntries.length > stack.maxSize) {
    newEntries.shift();
  }
  return {
    ...stack,
    entries: newEntries,
  };
}

/**
 * Pops the most recent UndoEntry from the stack.
 * Returns the entry (or null if empty) and the updated stack.
 */
export function popUndo(stack: UndoStack): { entry: UndoEntry | null; stack: UndoStack } {
  if (stack.entries.length === 0) {
    return { entry: null, stack };
  }
  const newEntries = [...stack.entries];
  const entry = newEntries.pop()!;
  return {
    entry,
    stack: {
      ...stack,
      entries: newEntries,
    },
  };
}

/**
 * Returns true if the stack has at least one entry that can be undone.
 */
export function canUndo(stack: UndoStack): boolean {
  return stack.entries.length > 0;
}

/**
 * Builds an UndoEntry by computing the inverse action for a given PlanAction.
 * Returns null if the action is not undoable.
 *
 * Supported inverse actions:
 * - DELETE_SESSION → ADD_SESSION (restore the deleted session)
 * - TOGGLE_COMPLETION → TOGGLE_COMPLETION (toggle back)
 * - MOVE_SESSION → MOVE_SESSION (move back to original date)
 * - SKIP_WEEK → LOAD_ALL_PLANS (restore sessions from before skip)
 * - DELETE_ACTIVITY → SAVE_ACTIVITY (restore the deleted activity)
 */
export function buildInverseAction(action: PlanAction, stateBefore: PlanState): UndoEntry | null {
  switch (action.type) {
    case 'DELETE_SESSION': {
      const session = findSessionInState(stateBefore, action.sessionId);
      if (!session) return null;
      // Find which plan contains this session
      const planId = findPlanIdForSession(stateBefore, action.sessionId);
      if (!planId) return null;
      return createEntry('DELETE_SESSION', {
        type: 'ADD_SESSION',
        session,
        planId,
      } as PlanAction, `Undo delete session "${session.title}"`);
    }

    case 'TOGGLE_COMPLETION': {
      return createEntry('TOGGLE_COMPLETION', {
        type: 'TOGGLE_COMPLETION',
        sessionId: action.sessionId,
      } as PlanAction, `Undo toggle completion`);
    }

    case 'MOVE_SESSION': {
      const session = findSessionInState(stateBefore, action.sessionId);
      if (!session) return null;
      return createEntry('MOVE_SESSION', {
        type: 'MOVE_SESSION',
        sessionId: action.sessionId,
        newDate: session.scheduledDate,
      } as PlanAction, `Undo move session "${session.title}" back to ${session.scheduledDate}`);
    }

    case 'SKIP_WEEK': {
      // Restore the full plan entries from before the skip
      const entriesBefore = stateBefore.plans;
      return createEntry('SKIP_WEEK', {
        type: 'LOAD_ALL_PLANS',
        entries: entriesBefore,
      } as PlanAction, `Undo skip week ${action.weekNumber}`);
    }

    case 'DELETE_ACTIVITY': {
      const activity = findActivityInState(stateBefore, action.activityId);
      if (!activity) return null;
      return createEntry('DELETE_ACTIVITY', {
        type: 'SAVE_ACTIVITY',
        activity,
      } as PlanAction, `Undo delete activity`);
    }

    default:
      return null;
  }
}

// === Internal Helpers ===

function createEntry(
  actionType: UndoableActionType,
  inverseAction: PlanAction,
  description: string
): UndoEntry {
  return {
    id: uuidv4(),
    actionType,
    timestamp: new Date().toISOString(),
    inverseAction,
    description,
  };
}

function findSessionInState(state: PlanState, sessionId: string): Session | null {
  for (const entry of state.plans) {
    for (const week of entry.plan.weeks) {
      for (const session of week.sessions) {
        if (session.id === sessionId) {
          return session;
        }
      }
    }
  }
  return null;
}

function findPlanIdForSession(state: PlanState, sessionId: string): string | null {
  for (const entry of state.plans) {
    for (const week of entry.plan.weeks) {
      for (const session of week.sessions) {
        if (session.id === sessionId) {
          return entry.plan.id;
        }
      }
    }
  }
  return null;
}

function findActivityInState(state: PlanState, activityId: string): ActivityData | null {
  return state.activities.find((a) => a.id === activityId) ?? null;
}
