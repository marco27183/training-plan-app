import { describe, it, expect } from 'vitest';
import { computeDuration } from './timeCalculator';

describe('computeDuration', () => {
  describe('edge cases returning null', () => {
    it('returns null when pace is zero with valid distance', () => {
      const result = computeDuration({
        averagePaceSecondsPerKm: 0,
        distanceKm: 10,
      });
      expect(result).toBeNull();
    });

    it('returns null when distance is zero with valid pace', () => {
      const result = computeDuration({
        averagePaceSecondsPerKm: 300,
        distanceKm: 0,
      });
      expect(result).toBeNull();
    });

    it('returns null when pace is undefined', () => {
      const result = computeDuration({
        averagePaceSecondsPerKm: undefined,
        distanceKm: 10,
      });
      expect(result).toBeNull();
    });

    it('returns null when distance is undefined', () => {
      const result = computeDuration({
        averagePaceSecondsPerKm: 300,
        distanceKm: undefined,
      });
      expect(result).toBeNull();
    });

    it('returns null when both pace and distance are zero', () => {
      const result = computeDuration({
        averagePaceSecondsPerKm: 0,
        distanceKm: 0,
      });
      expect(result).toBeNull();
    });

    it('returns null for empty object', () => {
      const result = computeDuration({});
      expect(result).toBeNull();
    });
  });

  describe('standard computation', () => {
    it('computes duration correctly for valid pace and distance', () => {
      // pace=300 s/km, distance=10 km → (300 * 10) / 60 = 50 minutes
      const result = computeDuration({
        averagePaceSecondsPerKm: 300,
        distanceKm: 10,
      });
      expect(result).not.toBeNull();
      expect(result!.durationMinutes).toBe(50);
      expect(result!.isComputed).toBe(true);
    });
  });

  describe('interval computation', () => {
    it('falls back to average pace computation when interval data is partial', () => {
      // Has workPace but missing restPace/repetitions → falls back to averagePace
      const result = computeDuration({
        averagePaceSecondsPerKm: 250,
        distanceKm: 8,
        workPaceSecondsPerKm: 200,
        // missing restPace, repetitions, workDistance, restDistance
      });
      expect(result).not.toBeNull();
      // Fallback: (250 * 8) / 60 = 33.333...
      expect(result!.durationMinutes).toBeCloseTo(33.333, 2);
      expect(result!.isComputed).toBe(true);
    });

    it('uses full interval formula when all interval data is provided', () => {
      // workPace=200, workDist=0.8, restPace=360, restDist=0.4, repetitions=6
      // ((200 * 0.8) + (360 * 0.4)) * 6 / 60 = (160 + 144) * 6 / 60 = 304 * 6 / 60 = 1824 / 60 = 30.4
      const result = computeDuration({
        workPaceSecondsPerKm: 200,
        restPaceSecondsPerKm: 360,
        workDistanceKm: 0.8,
        restDistanceKm: 0.4,
        repetitions: 6,
      });
      expect(result).not.toBeNull();
      expect(result!.durationMinutes).toBeCloseTo(30.4, 2);
      expect(result!.isComputed).toBe(true);
    });
  });
});
