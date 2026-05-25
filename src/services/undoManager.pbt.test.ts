import { describe, expect } from 'vitest';
import { fc, test } from '@fast-check/vitest';
import { createUndoStack, pushUndo, popUndo, canUndo } from './undoManager';
import type { UndoEntry, UndoableActionType } from '../types/index';

// Feature: training-lifecycle-management, Property 18: Undo stack bounded size and round-trip

/**
 * Arbitrary generator for UndoableActionType
 */
const undoableActionTypeArb: fc.Arbitrary<UndoableActionType> = fc.constantFrom(
  'DELETE_SESSION',
  'TOGGLE_COMPLETION',
  'MOVE_SESSION',
  'SKIP_WEEK',
  'DELETE_ACTIVITY'
);

/**
 * Arbitrary generator for a valid UndoEntry.
 * Uses integer timestamps to avoid invalid date issues.
 */
const undoEntryArb: fc.Arbitrary<UndoEntry> = fc.record({
  id: fc.uuid(),
  actionType: undoableActionTypeArb,
  timestamp: fc.integer({ min: 1577836800000, max: 1924991999000 }).map(
    (ts) => new Date(ts).toISOString()
  ),
  inverseAction: fc.constantFrom(
    { type: 'TOGGLE_COMPLETION' as const, sessionId: 'session-1' },
    { type: 'DELETE_SESSION' as const, sessionId: 'session-1' },
    { type: 'MOVE_SESSION' as const, sessionId: 'session-1', newDate: '2025-06-01' }
  ),
  description: fc.string({ minLength: 1, maxLength: 100 }),
});

describe('Property 18: Undo stack bounded size and round-trip', { timeout: 120000 }, () => {
  test.prop(
    [fc.array(undoEntryArb, { minLength: 11, maxLength: 50 })],
    { numRuns: 100 }
  )(
    'After pushing N entries (N > 10), the stack size never exceeds 10',
    (entries) => {
      let stack = createUndoStack();

      for (const entry of entries) {
        stack = pushUndo(stack, entry);
        // Invariant: stack size never exceeds 10
        expect(stack.entries.length).toBeLessThanOrEqual(10);
      }

      // Final check
      expect(stack.entries.length).toBeLessThanOrEqual(10);
    }
  );

  test.prop(
    [undoEntryArb],
    { numRuns: 100 }
  )(
    'pushUndo followed by popUndo returns the same entry',
    (entry) => {
      let stack = createUndoStack();
      stack = pushUndo(stack, entry);

      expect(canUndo(stack)).toBe(true);

      const result = popUndo(stack);
      expect(result.entry).not.toBeNull();
      expect(result.entry!.id).toBe(entry.id);
      expect(result.entry!.actionType).toBe(entry.actionType);
      expect(result.entry!.timestamp).toBe(entry.timestamp);
      expect(result.entry!.inverseAction).toEqual(entry.inverseAction);
      expect(result.entry!.description).toBe(entry.description);
    }
  );

  // **Validates: Requirements 11.1, 11.2, 11.3**
});

// Feature: training-lifecycle-management, Property 19: Undo availability reflects stack state

/**
 * Arbitrary generator for an UndoStack with a variable number of entries (0 to 15).
 * Generates stacks by starting from an empty stack and pushing entries,
 * which naturally respects the maxSize=10 bound.
 */
const arbitraryUndoStack = (): fc.Arbitrary<ReturnType<typeof createUndoStack>> =>
  fc.array(undoEntryArb, { minLength: 0, maxLength: 15 }).map((entries) => {
    let stack = createUndoStack();
    for (const entry of entries) {
      stack = pushUndo(stack, entry);
    }
    return stack;
  });

describe('Property 19: Undo availability reflects stack state', { timeout: 120000 }, () => {
  test.prop([arbitraryUndoStack()], { numRuns: 100 })(
    'canUndo returns true if and only if the stack contains at least one entry',
    (stack) => {
      const result = canUndo(stack);
      const hasEntries = stack.entries.length > 0;

      expect(result).toBe(hasEntries);
    }
  );

  test.prop([undoEntryArb], { numRuns: 100 })(
    'canUndo returns true after pushing an entry onto an empty stack',
    (entry) => {
      const emptyStack = createUndoStack();
      expect(canUndo(emptyStack)).toBe(false);

      const stackWithEntry = pushUndo(emptyStack, entry);
      expect(canUndo(stackWithEntry)).toBe(true);
    }
  );

  // **Validates: Requirements 11.5**
});
