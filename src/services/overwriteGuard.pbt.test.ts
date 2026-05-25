import { describe, expect } from 'vitest';
import { fc, test } from '@fast-check/vitest';
import { applyOverwriteGuard } from './overwriteGuard';
import type { ActivityData } from '../types';

// Feature: manual-activity-entry, Property 3: Overwrite Guard Correctness

/**
 * Arbitrary generator for a valid ActivityData object with a given sessionId and manualOnly flag.
 */
const arbitraryActivityData = (
  sessionIdArb: fc.Arbitrary<string>,
  manualOnlyArb: fc.Arbitrary<boolean | undefined>
): fc.Arbitrary<ActivityData> =>
  fc.record({
    id: fc.uuid(),
    sessionId: sessionIdArb,
    recordedDate: fc.constant('2025-01-15'),
    actualDistanceKm: fc.double({ min: 0.1, max: 100, noNaN: true }),
    actualDurationMinutes: fc.double({ min: 1, max: 600, noNaN: true }),
    averagePaceSecondsPerKm: fc.double({ min: 120, max: 900, noNaN: true }),
    averageHeartRate: fc.option(fc.integer({ min: 60, max: 200 }), { nil: undefined }),
    source: fc.constantFrom('manual' as const, 'garmin_csv' as const),
    manualOnly: manualOnlyArb,
  });

/**
 * Generate a unique session ID pool to create overlapping and non-overlapping activities.
 */
const arbitrarySessionId = (): fc.Arbitrary<string> =>
  fc.stringMatching(/^session-[a-z0-9]{4,8}$/);

/**
 * Generate a test scenario with parsed activities, existing activities, and shared session IDs.
 * This ensures we get a mix of:
 * - Parsed activities that match existing with manualOnly=true (should be excluded)
 * - Parsed activities that match existing with manualOnly=false/undefined (should be included)
 * - Parsed activities with no matching existing activity (should be included)
 */
const arbitraryOverwriteScenario = () =>
  fc
    .record({
      // Session IDs shared between parsed and existing (will create matches)
      sharedSessionIds: fc.array(arbitrarySessionId(), { minLength: 0, maxLength: 10 }),
      // Session IDs only in parsed (no match in existing)
      parsedOnlySessionIds: fc.array(arbitrarySessionId(), { minLength: 0, maxLength: 10 }),
    })
    .chain(({ sharedSessionIds, parsedOnlySessionIds }) => {
      // For each shared session ID, generate an existing activity with arbitrary manualOnly
      const existingActivitiesArb = fc.tuple(
        ...sharedSessionIds.map((sid) =>
          arbitraryActivityData(
            fc.constant(sid),
            fc.constantFrom(true as boolean | undefined, false as boolean | undefined, undefined)
          )
        )
      );

      // For each shared session ID, generate a parsed activity
      const parsedSharedArb = fc.tuple(
        ...sharedSessionIds.map((sid) =>
          arbitraryActivityData(fc.constant(sid), fc.constant(undefined))
        )
      );

      // For each parsed-only session ID, generate a parsed activity
      const parsedOnlyArb = fc.tuple(
        ...parsedOnlySessionIds.map((sid) =>
          arbitraryActivityData(fc.constant(sid), fc.constant(undefined))
        )
      );

      return fc.tuple(existingActivitiesArb, parsedSharedArb, parsedOnlyArb);
    })
    .map(([existingActivities, parsedShared, parsedOnly]) => ({
      existingActivities: existingActivities as ActivityData[],
      parsedActivities: [...(parsedShared as ActivityData[]), ...(parsedOnly as ActivityData[])],
    }));

// Feature: manual-activity-entry, Property 3: Overwrite Guard Correctness
describe('Property 3: Overwrite Guard Correctness', { timeout: 120000 }, () => {
  test.prop([arbitraryOverwriteScenario()], { numRuns: 100 })(
    'applyOverwriteGuard correctly filters activities based on manualOnly flag',
    ({ parsedActivities, existingActivities }) => {
      const result = applyOverwriteGuard(parsedActivities, existingActivities);

      // Build a lookup of existing activities by sessionId for verification
      const existingBySessionId = new Map<string, ActivityData>();
      for (const activity of existingActivities) {
        existingBySessionId.set(activity.sessionId, activity);
      }

      // Property 1: Every parsed activity matching existing with manualOnly===true is excluded
      for (const parsed of parsedActivities) {
        const existing = existingBySessionId.get(parsed.sessionId);
        if (existing && existing.manualOnly === true) {
          const isInSaved = result.activitiesToSave.some(
            (a) => a.sessionId === parsed.sessionId && a.id === parsed.id
          );
          expect(isInSaved, `Activity with sessionId=${parsed.sessionId} should be excluded (manualOnly=true)`).toBe(false);
        }
      }

      // Property 2: Every parsed activity matching existing without manualOnly is included
      for (const parsed of parsedActivities) {
        const existing = existingBySessionId.get(parsed.sessionId);
        if (existing && existing.manualOnly !== true) {
          const isInSaved = result.activitiesToSave.some(
            (a) => a.sessionId === parsed.sessionId && a.id === parsed.id
          );
          expect(isInSaved, `Activity with sessionId=${parsed.sessionId} should be included (manualOnly is not true)`).toBe(true);
        }
      }

      // Property 3: Every parsed activity with no matching existing is included
      for (const parsed of parsedActivities) {
        const existing = existingBySessionId.get(parsed.sessionId);
        if (!existing) {
          const isInSaved = result.activitiesToSave.some(
            (a) => a.sessionId === parsed.sessionId && a.id === parsed.id
          );
          expect(isInSaved, `Activity with sessionId=${parsed.sessionId} should be included (no existing match)`).toBe(true);
        }
      }

      // Property 4: skippedCount equals number of excluded activities
      let expectedSkippedCount = 0;
      for (const parsed of parsedActivities) {
        const existing = existingBySessionId.get(parsed.sessionId);
        if (existing && existing.manualOnly === true) {
          expectedSkippedCount++;
        }
      }
      expect(result.skippedCount).toBe(expectedSkippedCount);

      // Additional invariant: activitiesToSave + skippedCount = total parsed activities
      expect(result.activitiesToSave.length + result.skippedCount).toBe(parsedActivities.length);
    }
  );

  // **Validates: Requirements 4.1, 4.2, 4.3, 4.4**
});
