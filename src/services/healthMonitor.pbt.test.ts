import { describe, expect } from 'vitest';
import { fc, test } from '@fast-check/vitest';
import { computeHRTrend } from './healthMonitor';
import type { HealthEntry } from '../types/index';

// Feature: training-lifecycle-management, Property 22: HR rolling average correctness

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
 * Arbitrary generator for a "today" date within a reasonable range.
 */
const arbitraryToday = (): fc.Arbitrary<Date> =>
  fc.integer({ min: 0, max: 365 }).map((offset) => {
    const base = new Date('2025-01-01');
    base.setDate(base.getDate() + offset);
    return base;
  });

/**
 * Arbitrary generator for an array of HealthEntry records with restingHR values.
 * Generates entries with dates distributed within 30 days before and including today.
 */
const arbitraryHealthEntries = (today: Date): fc.Arbitrary<HealthEntry[]> => {
  return fc
    .array(
      fc.record({
        dayOffset: fc.integer({ min: 0, max: 30 }), // 0 = today-30, 30 = today
        restingHR: fc.integer({ min: 40, max: 100 }),
      }),
      { minLength: 1, maxLength: 20 }
    )
    .map((entries) => {
      // Use a Set to ensure unique dates (one entry per day)
      const usedDates = new Set<string>();
      const result: HealthEntry[] = [];

      for (let i = 0; i < entries.length; i++) {
        const entryDate = new Date(today);
        entryDate.setDate(entryDate.getDate() - (30 - entries[i].dayOffset));
        const dateStr = toDateString(entryDate);

        if (!usedDates.has(dateStr)) {
          usedDates.add(dateStr);
          result.push({
            id: `health-${i}`,
            date: dateStr,
            restingHR: entries[i].restingHR,
          });
        }
      }

      return result;
    })
    .filter((entries) => entries.length > 0);
};

/**
 * Independently computes the expected 7-day rolling average.
 *
 * Algorithm:
 * 1. Filter entries that have restingHR values
 * 2. Sort by date ascending
 * 3. Filter entries up to and including today
 * 4. Take the most recent 7 entries
 * 5. Compute the arithmetic mean of their restingHR values
 */
function computeExpectedRollingAverage(entries: HealthEntry[], today: string): number {
  // Filter entries with restingHR and sort by date ascending
  const hrEntries = entries
    .filter((e) => e.restingHR != null)
    .sort((a, b) => a.date.localeCompare(b.date));

  // Filter entries up to and including today
  const entriesUpToToday = hrEntries.filter((e) => e.date <= today);

  if (entriesUpToToday.length === 0) {
    return 0;
  }

  // Take the most recent 7 entries
  const recent7 = entriesUpToToday.slice(-7);

  // Compute arithmetic mean
  const sum = recent7.reduce((acc, e) => acc + (e.restingHR ?? 0), 0);
  return sum / recent7.length;
}

describe('Property 22: HR rolling average correctness', { timeout: 120000 }, () => {
  test.prop(
    [
      arbitraryToday().chain((today) =>
        fc.tuple(fc.constant(today), arbitraryHealthEntries(today))
      ),
    ],
    { numRuns: 100 }
  )(
    'computeHRTrend.rollingAverage7Day equals the arithmetic mean of restingHR values from the most recent 7 days that have entries',
    ([today, entries]) => {
      const todayStr = toDateString(today);

      // Compute expected rolling average independently
      const expectedAverage = computeExpectedRollingAverage(entries, todayStr);

      // Call the implementation
      const result = computeHRTrend(entries, todayStr);

      // Verify rolling average matches
      expect(result.rollingAverage7Day).toBeCloseTo(expectedAverage, 10);
    }
  );

  // **Validates: Requirements 13.5**
});
