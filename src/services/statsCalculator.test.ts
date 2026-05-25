import { describe, it, expect } from 'vitest';
import {
  linearRegression,
  extractMetricValue,
  formatMetricValue,
} from './statsCalculator';
import type { ActivityData } from '../types/index';

describe('statsCalculator', () => {
  describe('linearRegression', () => {
    it('returns null for fewer than 3 points', () => {
      expect(linearRegression([])).toBeNull();
      expect(linearRegression([{ x: 1, y: 2 }])).toBeNull();
      expect(linearRegression([{ x: 1, y: 2 }, { x: 2, y: 3 }])).toBeNull();
    });

    it('returns a result for 3 or more points', () => {
      const result = linearRegression([
        { x: 1, y: 2 },
        { x: 2, y: 4 },
        { x: 3, y: 6 },
      ]);
      expect(result).not.toBeNull();
      expect(result!.slope).toBeCloseTo(2);
      expect(result!.intercept).toBeCloseTo(0);
      expect(result!.startX).toBe(1);
      expect(result!.endX).toBe(3);
      expect(result!.startY).toBeCloseTo(2);
      expect(result!.endY).toBeCloseTo(6);
    });

    it('handles points with same x value', () => {
      const result = linearRegression([
        { x: 5, y: 1 },
        { x: 5, y: 2 },
        { x: 5, y: 3 },
      ]);
      expect(result).not.toBeNull();
      expect(result!.slope).toBe(0);
      expect(result!.startY).toBeCloseTo(2); // average of 1, 2, 3
    });
  });

  describe('extractMetricValue', () => {
    const activity: ActivityData = {
      id: 'test-1',
      sessionId: 'session-1',
      recordedDate: '2025-06-15',
      actualDistanceKm: 10.5,
      actualDurationMinutes: 55,
      averagePaceSecondsPerKm: 314,
      averageHeartRate: 155,
      temperature: 22,
      source: 'manual',
    };

    it('extracts pace', () => {
      expect(extractMetricValue(activity, 'pace')).toBe(314);
    });

    it('extracts duration', () => {
      expect(extractMetricValue(activity, 'duration')).toBe(55);
    });

    it('extracts heart rate', () => {
      expect(extractMetricValue(activity, 'heartRate')).toBe(155);
    });

    it('extracts temperature', () => {
      expect(extractMetricValue(activity, 'temperature')).toBe(22);
    });

    it('extracts distance', () => {
      expect(extractMetricValue(activity, 'distance')).toBe(10.5);
    });

    it('returns undefined for missing optional fields', () => {
      const minimal: ActivityData = {
        id: 'test-2',
        sessionId: 'session-2',
        recordedDate: '2025-06-15',
        actualDistanceKm: 5,
        actualDurationMinutes: 30,
        averagePaceSecondsPerKm: 360,
        source: 'manual',
      };
      expect(extractMetricValue(minimal, 'heartRate')).toBeUndefined();
      expect(extractMetricValue(minimal, 'temperature')).toBeUndefined();
    });
  });

  describe('formatMetricValue', () => {
    it('formats pace as M:SS', () => {
      expect(formatMetricValue(330, 'pace')).toBe('5:30');
      expect(formatMetricValue(300, 'pace')).toBe('5:00');
      expect(formatMetricValue(245, 'pace')).toBe('4:05');
      expect(formatMetricValue(60, 'pace')).toBe('1:00');
    });

    it('formats duration in minutes', () => {
      expect(formatMetricValue(55, 'duration')).toBe('55 min');
      expect(formatMetricValue(30.5, 'duration')).toBe('30.5 min');
    });

    it('formats heart rate in bpm', () => {
      expect(formatMetricValue(155, 'heartRate')).toBe('155 bpm');
    });

    it('formats temperature in °C', () => {
      expect(formatMetricValue(22, 'temperature')).toBe('22 °C');
    });

    it('formats distance in km', () => {
      expect(formatMetricValue(10.5, 'distance')).toBe('10.5 km');
    });
  });
});
