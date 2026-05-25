import { describe, it, expect } from 'vitest';
import {
  generatePlan,
  DEFAULT_CONFIG,
  calculateVolume,
  createWeekPlans,
} from './planGenerator';
import type { WeekPlan } from '../types/index';

describe('Training Plan Intensity - Unit Tests', () => {
  // Generate a plan with default config once for multiple tests
  const plan = generatePlan(DEFAULT_CONFIG);

  describe('First week interval - 8x800m @ 3:40/km', () => {
    /**
     * Validates: Requirements 2.4, 6.1
     * The base block starts at 8x800m @ 3:40/km (220 s/km).
     */
    it('first week interval session has repetitions=8, distanceMeters=800, maxPaceSecondsPerKm=220', () => {
      const week1 = plan.weeks[0];
      const intervalSession = week1.sessions.find(s => s.type === 'interval');

      expect(intervalSession).toBeDefined();
      expect(intervalSession!.steps).toBeDefined();

      const workStep = intervalSession!.steps!.find(s => s.type === 'work');
      expect(workStep).toBeDefined();
      expect(workStep!.repetitions).toBe(8);
      expect(workStep!.distanceMeters).toBe(800);
      expect(workStep!.paceTarget!.maxPaceSecondsPerKm).toBe(220);
    });
  });

  describe('First week long run - 18km', () => {
    /**
     * Validates: Requirements 4.1, 6.3
     * Long run starts at 18km for the first week.
     * The estimatedDistanceKm is derived from duration and pace midpoint,
     * so minor rounding (±0.2km) is expected from the duration→distance conversion.
     */
    it('first week long run has estimatedDistanceKm approximately 18', () => {
      const week1 = plan.weeks[0];
      const longRunSession = week1.sessions.find(s => s.type === 'long_run');

      expect(longRunSession).toBeDefined();
      // The long run distance target is 18km, but estimatedDistanceKm is recomputed
      // from duration (rounded) and pace midpoint, yielding ~18.1km
      expect(longRunSession!.estimatedDistanceKm).toBeGreaterThanOrEqual(18);
      expect(longRunSession!.estimatedDistanceKm).toBeLessThanOrEqual(18.5);
    });
  });

  describe('First standard week volume - 65km', () => {
    /**
     * Validates: Requirements 5.1
     * Initial weekly volume is 65km for the first non-recovery, non-limited week.
     */
    it('first week targetVolumeKm is 65', () => {
      const week1 = plan.weeks[0];
      // Week 1 should not be a recovery week or limited period with default config
      expect(week1.isRecoveryWeek).toBe(false);
      expect(week1.isLimitedPeriod).toBe(false);
      expect(week1.targetVolumeKm).toBe(65);
    });
  });

  describe('Tempo/threshold alternation pattern', () => {
    /**
     * Validates: Requirements 3.6, 6.5
     * Consecutive non-recovery weeks alternate between tempo and threshold sessions.
     */
    it('week 1 and week 2 have different tempo/threshold types', () => {
      const week1 = plan.weeks[0];
      const week2 = plan.weeks[1];

      // Both should be non-recovery weeks
      expect(week1.isRecoveryWeek).toBe(false);
      expect(week2.isRecoveryWeek).toBe(false);

      const week1TempoThreshold = week1.sessions.find(
        s => s.type === 'tempo' || s.type === 'threshold'
      );
      const week2TempoThreshold = week2.sessions.find(
        s => s.type === 'tempo' || s.type === 'threshold'
      );

      expect(week1TempoThreshold).toBeDefined();
      expect(week2TempoThreshold).toBeDefined();
      expect(week1TempoThreshold!.type).not.toBe(week2TempoThreshold!.type);
    });

    it('alternation continues across multiple non-recovery weeks', () => {
      // Collect types from non-recovery weeks
      const nonRecoveryTypes: string[] = [];
      for (const week of plan.weeks) {
        if (!week.isRecoveryWeek) {
          const tempoThreshold = week.sessions.find(
            s => s.type === 'tempo' || s.type === 'threshold'
          );
          if (tempoThreshold) {
            nonRecoveryTypes.push(tempoThreshold.type);
          }
        }
      }

      // Consecutive entries should alternate
      for (let i = 1; i < nonRecoveryTypes.length; i++) {
        expect(nonRecoveryTypes[i]).not.toBe(nonRecoveryTypes[i - 1]);
      }
    });
  });

  describe('Limited period boundary weeks', () => {
    /**
     * Validates: Requirements 5.5, 6.2
     * Limited period weeks have reduced volume (50-70% of last non-recovery, non-limited week).
     */
    it('first limited period week has reduced volume', () => {
      const firstLimitedWeek = plan.weeks.find(w => w.isLimitedPeriod);
      expect(firstLimitedWeek).toBeDefined();

      // Find the last non-recovery, non-limited week before the limited period
      const limitedIndex = plan.weeks.indexOf(firstLimitedWeek!);
      let lastStandardVolume = DEFAULT_CONFIG.initialWeeklyVolumeKm;
      for (let i = 0; i < limitedIndex; i++) {
        const w = plan.weeks[i];
        if (!w.isRecoveryWeek && !w.isLimitedPeriod && w.trainingBlock !== 'taper') {
          lastStandardVolume = w.targetVolumeKm;
        }
      }

      // Limited period volume should be 50-70% of last standard volume
      const ratio = firstLimitedWeek!.targetVolumeKm / lastStandardVolume;
      expect(ratio).toBeGreaterThanOrEqual(0.50);
      expect(ratio).toBeLessThanOrEqual(0.70);
    });

    it('last limited period week also has reduced volume', () => {
      const limitedWeeks = plan.weeks.filter(w => w.isLimitedPeriod);
      expect(limitedWeeks.length).toBeGreaterThan(0);

      const lastLimitedWeek = limitedWeeks[limitedWeeks.length - 1];

      // Find the last non-recovery, non-limited week before the limited period
      const limitedStartIndex = plan.weeks.indexOf(limitedWeeks[0]);
      let lastStandardVolume = DEFAULT_CONFIG.initialWeeklyVolumeKm;
      for (let i = 0; i < limitedStartIndex; i++) {
        const w = plan.weeks[i];
        if (!w.isRecoveryWeek && !w.isLimitedPeriod && w.trainingBlock !== 'taper') {
          lastStandardVolume = w.targetVolumeKm;
        }
      }

      // Limited period volume should be 50-70% of last standard volume
      const ratio = lastLimitedWeek.targetVolumeKm / lastStandardVolume;
      expect(ratio).toBeGreaterThanOrEqual(0.50);
      expect(ratio).toBeLessThanOrEqual(0.70);
    });
  });

  describe('Base to build block transition - volume jump', () => {
    /**
     * Validates: Requirements 6.1, 6.2
     * The first build block week should have higher volume than the last base block week
     * (assuming neither is a recovery week).
     */
    it('first non-recovery build week has higher volume than last non-recovery base week', () => {
      const baseWeeks = plan.weeks.filter(w => w.trainingBlock === 'base');
      const buildWeeks = plan.weeks.filter(w => w.trainingBlock === 'build');

      expect(baseWeeks.length).toBeGreaterThan(0);
      expect(buildWeeks.length).toBeGreaterThan(0);

      // Find last non-recovery base week
      const lastNonRecoveryBase = [...baseWeeks]
        .reverse()
        .find(w => !w.isRecoveryWeek);

      // Find first non-recovery build week
      const firstNonRecoveryBuild = buildWeeks.find(w => !w.isRecoveryWeek);

      expect(lastNonRecoveryBase).toBeDefined();
      expect(firstNonRecoveryBuild).toBeDefined();

      // Build week volume should be higher than base week volume
      expect(firstNonRecoveryBuild!.targetVolumeKm).toBeGreaterThan(
        lastNonRecoveryBase!.targetVolumeKm
      );
    });

    it('first build block interval has at least 10% more volume than last base interval', () => {
      const baseWeeks = plan.weeks.filter(
        w => w.trainingBlock === 'base' && !w.isRecoveryWeek
      );
      const buildWeeks = plan.weeks.filter(
        w => w.trainingBlock === 'build' && !w.isRecoveryWeek
      );

      // Get last base interval session
      const lastBaseInterval = [...baseWeeks]
        .reverse()
        .flatMap(w => w.sessions.filter(s => s.type === 'interval'))
        [0];

      // Get first build interval session
      const firstBuildInterval = buildWeeks
        .flatMap(w => w.sessions.filter(s => s.type === 'interval'))
        [0];

      expect(lastBaseInterval).toBeDefined();
      expect(firstBuildInterval).toBeDefined();

      const lastBaseWorkStep = lastBaseInterval.steps!.find(s => s.type === 'work')!;
      const firstBuildWorkStep = firstBuildInterval.steps!.find(s => s.type === 'work')!;

      const lastBaseVolume = lastBaseWorkStep.repetitions! * lastBaseWorkStep.distanceMeters!;
      const firstBuildVolume = firstBuildWorkStep.repetitions! * firstBuildWorkStep.distanceMeters!;

      // Build first interval volume should be at least 10% greater
      expect(firstBuildVolume).toBeGreaterThanOrEqual(lastBaseVolume * 1.1);
    });
  });

  describe('Edge case: recovery week as week 1', () => {
    /**
     * Validates: Requirements 5.1
     * If week 1 were a recovery week, volume should be initialVolume × 0.75.
     * We test calculateVolume directly with a mock week plan.
     */
    it('calculateVolume returns 75% of initial volume when first week is recovery', () => {
      // Create a mock week plan where week 1 is a recovery week
      const mockWeekPlans: WeekPlan[] = [
        {
          weekNumber: 1,
          startDate: '2026-05-11',
          endDate: '2026-05-17',
          trainingBlock: 'base',
          isRecoveryWeek: true,
          isLimitedPeriod: false,
          targetVolumeKm: 0,
          sessions: [],
        },
        {
          weekNumber: 2,
          startDate: '2026-05-18',
          endDate: '2026-05-24',
          trainingBlock: 'base',
          isRecoveryWeek: false,
          isLimitedPeriod: false,
          targetVolumeKm: 0,
          sessions: [],
        },
      ];

      const volumes = calculateVolume(mockWeekPlans, 65);

      // Recovery week 1: 65 * 0.75 = 48.75, rounded to 48.8
      expect(volumes[0]).toBeCloseTo(65 * 0.75, 0);
      // Week 2 should be a standard week starting at initial volume
      // (progressive overload from initial since no prior non-recovery reference)
      expect(volumes[1]).toBeGreaterThanOrEqual(65);
    });
  });
});
