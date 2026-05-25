import { describe, expect } from 'vitest';
import { fc, test } from '@fast-check/vitest';
import { hasConsecutiveHighPain } from '../components/SurveyCollector';
import type { SessionSurvey } from '../types/index';

// Feature: training-lifecycle-management, Property 16: Consecutive pain detection

/**
 * Helper: converts a Date to YYYY-MM-DD string.
 */
function toDateString(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/**
 * Arbitrary generator for a SessionSurvey with a specific painLevel and date.
 */
const arbitrarySurvey = (options?: {
  painLevelRange?: { min: number; max: number };
  dateOffset?: fc.Arbitrary<number>;
}): fc.Arbitrary<SessionSurvey> => {
  const painRange = options?.painLevelRange ?? { min: 0, max: 5 };
  const dateOffsetArb = options?.dateOffset ?? fc.integer({ min: 0, max: 60 });

  return fc
    .record({
      id: fc.uuid(),
      sessionId: fc.uuid(),
      dateOffset: dateOffsetArb,
      feeling: fc.integer({ min: 1, max: 5 }),
      painLevel: fc.integer({ min: painRange.min, max: painRange.max }),
      perceivedIntensity: fc.integer({ min: 1, max: 5 }),
    })
    .map((rec) => {
      const base = new Date('2025-01-01');
      base.setDate(base.getDate() + rec.dateOffset);
      return {
        id: rec.id,
        sessionId: rec.sessionId,
        recordedDate: toDateString(base),
        feeling: rec.feeling,
        painLevel: rec.painLevel,
        perceivedIntensity: rec.perceivedIntensity,
      };
    });
};

/**
 * Arbitrary generator for an array of existing SessionSurvey records with unique dates.
 */
const arbitraryExistingSurveys = (options?: {
  minLength?: number;
  maxLength?: number;
}): fc.Arbitrary<SessionSurvey[]> => {
  const minLen = options?.minLength ?? 0;
  const maxLen = options?.maxLength ?? 10;

  return fc
    .array(arbitrarySurvey(), { minLength: minLen, maxLength: maxLen })
    .map((surveys) => {
      // Ensure unique dates by deduplicating
      const seen = new Set<string>();
      return surveys.filter((s) => {
        if (seen.has(s.recordedDate)) return false;
        seen.add(s.recordedDate);
        return true;
      });
    });
};

describe('Property 16: Consecutive pain detection', { timeout: 120000 }, () => {
  // **Validates: Requirements 8.4**

  test.prop(
    [
      arbitraryExistingSurveys({ minLength: 1, maxLength: 10 }).chain((existing) =>
        fc.tuple(
          fc.constant(existing),
          // New survey with high pain (>= 3)
          arbitrarySurvey({ painLevelRange: { min: 3, max: 5 }, dateOffset: fc.integer({ min: 61, max: 90 }) })
        )
      ),
    ],
    { numRuns: 100 }
  )(
    'returns true when new survey has painLevel >= 3 AND the most recent existing survey has painLevel >= 3',
    ([existing, newSurvey]) => {
      // Ensure the most recent existing survey has high pain
      const sorted = [...existing].sort((a, b) => a.recordedDate.localeCompare(b.recordedDate));
      const lastExisting = sorted[sorted.length - 1];

      // Force the last existing survey to have painLevel >= 3
      const modifiedExisting = existing.map((s) =>
        s.id === lastExisting.id ? { ...s, painLevel: Math.max(3, s.painLevel) } : s
      );

      const result = hasConsecutiveHighPain(modifiedExisting, newSurvey);
      expect(result).toBe(true);
    }
  );

  test.prop(
    [
      arbitraryExistingSurveys({ minLength: 1, maxLength: 10 }).chain((existing) =>
        fc.tuple(
          fc.constant(existing),
          // New survey with LOW pain (< 3)
          arbitrarySurvey({ painLevelRange: { min: 0, max: 2 }, dateOffset: fc.integer({ min: 61, max: 90 }) })
        )
      ),
    ],
    { numRuns: 100 }
  )(
    'returns false when the new survey has painLevel < 3',
    ([existing, newSurvey]) => {
      const result = hasConsecutiveHighPain(existing, newSurvey);
      expect(result).toBe(false);
    }
  );

  test.prop(
    [
      arbitraryExistingSurveys({ minLength: 1, maxLength: 10 }).chain((existing) =>
        fc.tuple(
          fc.constant(existing),
          // New survey with high pain (>= 3)
          arbitrarySurvey({ painLevelRange: { min: 3, max: 5 }, dateOffset: fc.integer({ min: 61, max: 90 }) })
        )
      ),
    ],
    { numRuns: 100 }
  )(
    'returns false when the new survey has painLevel >= 3 but the most recent existing survey has painLevel < 3',
    ([existing, newSurvey]) => {
      // Force the most recent existing survey to have LOW pain
      const sorted = [...existing].sort((a, b) => a.recordedDate.localeCompare(b.recordedDate));
      const lastExisting = sorted[sorted.length - 1];

      const modifiedExisting = existing.map((s) =>
        s.id === lastExisting.id ? { ...s, painLevel: Math.min(2, s.painLevel) } : s
      );

      const result = hasConsecutiveHighPain(modifiedExisting, newSurvey);
      expect(result).toBe(false);
    }
  );

  test.prop(
    [
      // New survey with any pain level
      arbitrarySurvey(),
    ],
    { numRuns: 100 }
  )(
    'returns false when there are no existing surveys',
    (newSurvey) => {
      const result = hasConsecutiveHighPain([], newSurvey);
      expect(result).toBe(false);
    }
  );
});
