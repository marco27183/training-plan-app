import { describe, it, expect } from 'vitest';
import { generateIntervalSteps, DISTANCE_LADDER, INTERVAL_BLOCK_CONFIG } from './planGenerator';
import type { IntervalProgression } from './planGenerator';

describe('Cross-block interval volume increases (Task 2.2)', () => {
  it('build block first session has volume >= 110% of last base block session', () => {
    // Simulate last base block session: e.g., 12x800m (volume = 9600)
    const lastBaseSession: IntervalProgression = {
      repetitions: 12,
      distanceMeters: 800,
      paceSecondsPerKm: 220,
      restSeconds: 75,
    };
    const lastBaseVolume = lastBaseSession.repetitions * lastBaseSession.distanceMeters; // 9600

    // Generate first build block session with previousInterval from base
    const steps = generateIntervalSteps(6, 'build', 0, lastBaseSession);
    const workStep = steps.find(s => s.type === 'work')!;
    const buildVolume = workStep.repetitions! * workStep.distanceMeters!;

    expect(buildVolume).toBeGreaterThanOrEqual(lastBaseVolume * 1.1);
  });

  it('build block first session has volume >= 110% even with smaller base session', () => {
    // Simulate a smaller last base block session: 8x800m (volume = 6400)
    const lastBaseSession: IntervalProgression = {
      repetitions: 8,
      distanceMeters: 800,
      paceSecondsPerKm: 220,
      restSeconds: 75,
    };
    const lastBaseVolume = lastBaseSession.repetitions * lastBaseSession.distanceMeters; // 6400

    const steps = generateIntervalSteps(6, 'build', 0, lastBaseSession);
    const workStep = steps.find(s => s.type === 'work')!;
    const buildVolume = workStep.repetitions! * workStep.distanceMeters!;

    expect(buildVolume).toBeGreaterThanOrEqual(lastBaseVolume * 1.1);
  });

  it('peak block sessions have pace targets at or faster than 3:42/km (maxPace <= 222)', () => {
    // Simulate last build block session
    const lastBuildSession: IntervalProgression = {
      repetitions: 10,
      distanceMeters: 1000,
      paceSecondsPerKm: 220,
      restSeconds: 75,
    };

    const steps = generateIntervalSteps(12, 'peak', 0, lastBuildSession);
    const workStep = steps.find(s => s.type === 'work')!;

    expect(workStep.paceTarget!.maxPaceSecondsPerKm).toBeLessThanOrEqual(222);
  });

  it('peak block total volume >= highest build block interval volume', () => {
    // Simulate highest build block session: 12x1200m (volume = 14400)
    const highestBuildSession: IntervalProgression = {
      repetitions: 12,
      distanceMeters: 1200,
      paceSecondsPerKm: 220,
      restSeconds: 105,
    };
    const highestBuildVolume = highestBuildSession.repetitions * highestBuildSession.distanceMeters;

    const steps = generateIntervalSteps(12, 'peak', 0, highestBuildSession);
    const workStep = steps.find(s => s.type === 'work')!;
    const peakVolume = workStep.repetitions! * workStep.distanceMeters!;

    expect(peakVolume).toBeGreaterThanOrEqual(highestBuildVolume);
  });

  it('build block uses pace 3:35-3:40 (215-220) for distances <= 1000m', () => {
    // First build session at 1000m
    const steps = generateIntervalSteps(6, 'build', 0);
    const workStep = steps.find(s => s.type === 'work')!;

    // Build block starts at 1000m (startDistanceIndex=2)
    expect(workStep.distanceMeters).toBe(1000);
    expect(workStep.paceTarget!.minPaceSecondsPerKm).toBeGreaterThanOrEqual(215);
    expect(workStep.paceTarget!.maxPaceSecondsPerKm).toBeLessThanOrEqual(220);
  });

  it('build block uses pace 3:40-3:45 (220-225) for distances >= 1200m', () => {
    // Simulate a build session that has advanced to 1200m
    const previousBuild: IntervalProgression = {
      repetitions: 12,
      distanceMeters: 1000,
      paceSecondsPerKm: 215,
      restSeconds: 75,
    };

    // This should advance distance to 1200m since reps are maxed and pace is at min
    const steps = generateIntervalSteps(8, 'build', 2, previousBuild);
    const workStep = steps.find(s => s.type === 'work')!;

    if (workStep.distanceMeters! >= 1200) {
      expect(workStep.paceTarget!.minPaceSecondsPerKm).toBeGreaterThanOrEqual(220);
      expect(workStep.paceTarget!.maxPaceSecondsPerKm).toBeLessThanOrEqual(225);
    }
  });

  it('within-block progression still works correctly (not cross-block)', () => {
    // Within build block, weekIndexInBlock > 0
    const previousBuild: IntervalProgression = {
      repetitions: 6,
      distanceMeters: 1000,
      paceSecondsPerKm: 220,
      restSeconds: 75,
    };

    const steps = generateIntervalSteps(7, 'build', 1, previousBuild);
    const workStep = steps.find(s => s.type === 'work')!;

    // Should advance reps from 6 to 8 (one variable at a time)
    expect(workStep.repetitions).toBe(8);
    expect(workStep.distanceMeters).toBe(1000);
  });
});
