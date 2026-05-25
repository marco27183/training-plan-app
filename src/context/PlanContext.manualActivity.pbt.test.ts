import { describe, expect } from 'vitest';
import { fc, test } from '@fast-check/vitest';
import { planReducer } from './PlanContext';
import type { PlanState, ActivityData } from '../types/index';

// === Arbitrary Generators ===

/**
 * Generates a valid ActivityData with all manual activity entry fields populated.
 */
const arbitraryActivityData = (): fc.Arbitrary<ActivityData> =>
  fc.record({
    id: fc.uuid(),
    sessionId: fc.uuid(),
    recordedDate: fc.constant('2026-06-15'),
    actualDistanceKm: fc.double({ min: 0.1, max: 50, noNaN: true }),
    actualDurationMinutes: fc.double({ min: 1, max: 300, noNaN: true }),
    averagePaceSecondsPerKm: fc.double({ min: 120, max: 600, noNaN: true }),
    source: fc.constant('manual' as const),
    // Manual activity entry fields under test
    manualOnly: fc.boolean(),
    temperature: fc.double({ min: -50, max: 60, noNaN: true }),
    workPaceSecondsPerKm: fc.double({ min: 120, max: 600, noNaN: true }),
    restPaceSecondsPerKm: fc.double({ min: 120, max: 600, noNaN: true }),
    repetitions: fc.integer({ min: 1, max: 30 }),
  });

/**
 * Creates a minimal PlanState for testing reducer operations on activities.
 */
function emptyState(): PlanState {
  return {
    plans: [],
    plan: null,
    currentWeekNumber: 1,
    currentMonth: { year: 2026, month: 5 },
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

// Feature: manual-activity-entry, Property 4: Activity Data Field Preservation
describe('Property 4: Activity Data Field Preservation', { timeout: 120000 }, () => {
  test.prop(
    [arbitraryActivityData()],
    { numRuns: 100 }
  )(
    'for any valid ActivityData with manualOnly, temperature, workPaceSecondsPerKm, restPaceSecondsPerKm, and repetitions, saving via SAVE_ACTIVITY and retrieving preserves all field values',
    (activity) => {
      const state = emptyState();

      // Dispatch SAVE_ACTIVITY with the generated activity
      const newState = planReducer(state, {
        type: 'SAVE_ACTIVITY',
        activity,
      });

      // Retrieve the activity from state
      const savedActivity = newState.activities.find(
        (a) => a.sessionId === activity.sessionId
      );

      // Verify the activity was saved
      expect(savedActivity).toBeDefined();

      // Verify all fields are preserved unchanged
      expect(savedActivity!.id).toBe(activity.id);
      expect(savedActivity!.sessionId).toBe(activity.sessionId);
      expect(savedActivity!.recordedDate).toBe(activity.recordedDate);
      expect(savedActivity!.actualDistanceKm).toBe(activity.actualDistanceKm);
      expect(savedActivity!.actualDurationMinutes).toBe(activity.actualDurationMinutes);
      expect(savedActivity!.averagePaceSecondsPerKm).toBe(activity.averagePaceSecondsPerKm);
      expect(savedActivity!.source).toBe(activity.source);

      // Verify manual activity entry fields are preserved
      expect(savedActivity!.manualOnly).toBe(activity.manualOnly);
      expect(savedActivity!.temperature).toBe(activity.temperature);
      expect(savedActivity!.workPaceSecondsPerKm).toBe(activity.workPaceSecondsPerKm);
      expect(savedActivity!.restPaceSecondsPerKm).toBe(activity.restPaceSecondsPerKm);
      expect(savedActivity!.repetitions).toBe(activity.repetitions);
    }
  );

  // **Validates: Requirements 3.2, 6.2, 7.1, 7.2**
});
