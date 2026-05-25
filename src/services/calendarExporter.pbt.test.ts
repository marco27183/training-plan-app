import { describe, expect } from 'vitest';
import { fc, test } from '@fast-check/vitest';
import { generateICS } from './calendarExporter';
import type { Session, SessionType, TrainingBlock, TrainingPlan, WeekPlan } from '../types/index';

// Feature: training-lifecycle-management, Property 20: ICS export produces valid RFC 5545 output

/**
 * Arbitrary generators for valid TrainingPlan objects with future sessions.
 */

const arbitraryTrainingBlock = (): fc.Arbitrary<TrainingBlock> =>
  fc.constantFrom('base', 'build', 'peak', 'taper');

const arbitrarySessionType = (): fc.Arbitrary<SessionType> =>
  fc.constantFrom(
    'easy_run',
    'long_run',
    'interval',
    'tempo',
    'threshold',
    'recovery_run',
    'swim',
    'strength',
    'race',
    'rest'
  );

/**
 * Generate a future ISO date string (YYYY-MM-DD) that is always after the "today" date used in tests.
 * We use dates in 2027 to ensure they are always in the future relative to our test "today" of 2026-12-01.
 */
const arbitraryFutureDate = (): fc.Arbitrary<string> => {
  const startTimestamp = new Date('2027-01-01').getTime();
  const endTimestamp = new Date('2027-12-31').getTime();
  return fc.integer({ min: startTimestamp, max: endTimestamp }).map((ts) => {
    const d = new Date(ts);
    const year = d.getFullYear();
    const month = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  });
};

/**
 * Generate a valid Session with a future scheduledDate.
 */
const arbitraryFutureSession = (): fc.Arbitrary<Session> =>
  fc.record({
    id: fc.uuid(),
    type: arbitrarySessionType(),
    title: fc.string({ minLength: 1, maxLength: 40 }).filter((s) => s.trim().length > 0),
    description: fc.option(fc.string({ minLength: 1, maxLength: 100 }), { nil: undefined }),
    durationMinutes: fc.integer({ min: 10, max: 180 }),
    estimatedDistanceKm: fc.option(fc.double({ min: 1, max: 42, noNaN: true }), { nil: undefined }),
    isCompleted: fc.constant(false),
    originalDate: arbitraryFutureDate(),
    scheduledDate: arbitraryFutureDate(),
    weekNumber: fc.integer({ min: 1, max: 20 }),
    trainingBlock: arbitraryTrainingBlock(),
  });

/**
 * Generate a valid WeekPlan with 1-7 future sessions.
 */
const arbitraryWeekPlan = (): fc.Arbitrary<WeekPlan> =>
  fc.record({
    weekNumber: fc.integer({ min: 1, max: 20 }),
    startDate: arbitraryFutureDate(),
    endDate: arbitraryFutureDate(),
    trainingBlock: arbitraryTrainingBlock(),
    isRecoveryWeek: fc.boolean(),
    isLimitedPeriod: fc.boolean(),
    targetVolumeKm: fc.double({ min: 10, max: 100, noNaN: true }),
    sessions: fc.array(arbitraryFutureSession(), { minLength: 1, maxLength: 7 }),
  });

/**
 * Generate a valid TrainingPlan with 1-4 weeks, each containing future sessions.
 */
const arbitraryTrainingPlanWithFutureSessions = (): fc.Arbitrary<TrainingPlan> =>
  fc.record({
    id: fc.uuid(),
    raceDate: fc.constant('2027-12-31'),
    startDate: fc.constant('2027-01-01'),
    weeks: fc.array(arbitraryWeekPlan(), { minLength: 1, maxLength: 4 }),
    createdAt: fc.constant('2026-01-01T00:00:00Z'),
    lastModifiedAt: fc.constant('2026-01-01T00:00:00Z'),
    version: fc.integer({ min: 1, max: 10 }),
  });

// The "today" date used for filtering future sessions — all generated sessions are after this date
const TEST_TODAY = '2026-12-01';

// Feature: training-lifecycle-management, Property 20: ICS export produces valid RFC 5545 output
describe('Property 20: ICS export produces valid RFC 5545 output', { timeout: 120000 }, () => {
  test.prop([arbitraryTrainingPlanWithFutureSessions()], { numRuns: 100 })(
    'generateICS produces valid RFC 5545 output for any TrainingPlan with future sessions',
    (plan) => {
      const icsOutput = generateICS(plan, TEST_TODAY);

      // Count total future sessions across all weeks
      const futureSessions: Session[] = [];
      for (const week of plan.weeks) {
        for (const session of week.sessions) {
          if (session.scheduledDate >= TEST_TODAY) {
            futureSessions.push(session);
          }
        }
      }

      // 1. Output begins with BEGIN:VCALENDAR
      expect(icsOutput.startsWith('BEGIN:VCALENDAR')).toBe(true);

      // 2. Output contains VERSION:2.0
      expect(icsOutput).toContain('VERSION:2.0');

      // 3. Output ends with END:VCALENDAR
      expect(icsOutput.trimEnd().endsWith('END:VCALENDAR')).toBe(true);

      // 4. One VEVENT block per future session
      const veventStartMatches = icsOutput.match(/BEGIN:VEVENT/g) || [];
      const veventEndMatches = icsOutput.match(/END:VEVENT/g) || [];
      expect(veventStartMatches.length).toBe(futureSessions.length);
      expect(veventEndMatches.length).toBe(futureSessions.length);

      // 5. Each VEVENT contains SUMMARY, DTSTART, and DURATION fields
      // Split into individual VEVENT blocks and verify each one
      const veventBlocks = icsOutput.split('BEGIN:VEVENT').slice(1); // skip the part before first VEVENT
      expect(veventBlocks.length).toBe(futureSessions.length);

      for (let i = 0; i < veventBlocks.length; i++) {
        const block = veventBlocks[i];

        // Each block must contain SUMMARY
        expect(block).toContain('SUMMARY:');

        // Each block must contain DTSTART
        expect(block).toMatch(/DTSTART/);

        // Each block must contain DURATION
        expect(block).toContain('DURATION:');
      }

      // 6. DURATION equals PT{durationMinutes}M for each session
      for (const session of futureSessions) {
        const expectedDuration = `PT${session.durationMinutes}M`;
        expect(icsOutput).toContain(`DURATION:${expectedDuration}`);
      }
    }
  );

  // **Validates: Requirements 12.1, 12.2, 12.3, 12.5**
});
