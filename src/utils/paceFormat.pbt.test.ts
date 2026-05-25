import { describe, expect } from 'vitest';
import { fc, test } from '@fast-check/vitest';
import { formatPace, parsePace } from './paceFormat';

// Feature: half-marathon-training-planner, Property 28: Pace formatting correctness

describe('Property 28: Pace formatting correctness', () => {
  test.prop([fc.integer({ min: 1, max: 5999 })], { numRuns: 100 })(
    'for any positive integer pace value (seconds per km), formatPace produces a string in "M:SS" format where M*60 + SS equals the input value',
    (paceSeconds) => {
      const formatted = formatPace(paceSeconds);

      // Verify the format is "M:SS" where SS is two digits
      const match = formatted.match(/^(\d+):(\d{2})$/);
      expect(match).not.toBeNull();

      const minutes = parseInt(match![1], 10);
      const seconds = parseInt(match![2], 10);

      // Verify SS is in valid range [0, 59]
      expect(seconds).toBeGreaterThanOrEqual(0);
      expect(seconds).toBeLessThanOrEqual(59);

      // Verify M*60 + SS equals the input value
      expect(minutes * 60 + seconds).toBe(paceSeconds);
    }
  );

  test.prop([fc.integer({ min: 1, max: 5999 })], { numRuns: 100 })(
    'parsePace(formatPace(value)) returns the original value (round-trip)',
    (paceSeconds) => {
      const formatted = formatPace(paceSeconds);
      const parsed = parsePace(formatted);

      expect(parsed).toBe(paceSeconds);
    }
  );

  // **Validates: Requirements 11.3**
});
