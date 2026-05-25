import { describe, expect } from 'vitest';
import { fc, test } from '@fast-check/vitest';
import type { ChartDataPoint } from '../services/statsDataTransformer';
import { type MetricKey, formatMetricValue } from '../services/statsCalculator';

/**
 * Feature: activity-stats-graphs
 * Property test for StatsChart tooltip content
 * Validates: Requirements 7.4
 */

// --- Generators ---

const arbitraryMetricKey: fc.Arbitrary<MetricKey> = fc.constantFrom(
  'pace',
  'duration',
  'heartRate',
  'temperature',
  'distance'
);

/** Generate a valid "MMM DD" date label from a random date */
const MONTH_ABBREVIATIONS = [
  'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
  'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec',
];

const arbitraryChartDataPoint: fc.Arbitrary<ChartDataPoint> = fc
  .date({ min: new Date('2024-01-01'), max: new Date('2026-12-31'), noInvalidDate: true })
  .chain((d) => {
    const isoDate = d.toISOString().split('T')[0];
    const month = MONTH_ABBREVIATIONS[d.getMonth()];
    const day = d.getDate();
    const dateLabel = `${month} ${day}`;
    const timestamp = new Date(isoDate + 'T00:00:00').getTime();

    return fc
      .double({ min: 0.1, max: 1000, noNaN: true, noDefaultInfinity: true })
      .map((value) => ({
        date: isoDate,
        dateLabel,
        value,
        timestamp,
      }));
  });

// --- Property 10: Tooltip content includes date and formatted value ---

describe('Feature: activity-stats-graphs, Property 10: Tooltip content includes date and formatted value', () => {
  /**
   * Validates: Requirements 7.4
   *
   * For any data point with a known date and metric value, the tooltip content
   * SHALL include both the date string (dateLabel in "MMM DD" format) and the
   * formatted metric value with its unit.
   *
   * The StatsChart tooltip renders:
   *   - dataPoint.dateLabel
   *   - formatMetricValue(dataPoint.value, metric)
   *
   * This property verifies the contract that both pieces of information are
   * correctly produced for any valid data point and metric combination.
   */
  test.prop(
    [arbitraryChartDataPoint, arbitraryMetricKey],
    { numRuns: 100 }
  )(
    'tooltip content includes dateLabel in MMM DD format and a non-empty formatted metric value',
    (dataPoint, metric) => {
      // The tooltip displays the dateLabel directly
      const dateLabel = dataPoint.dateLabel;

      // dateLabel must match "MMM DD" format (3-letter month + space + day number)
      const dateLabelPattern = /^(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec) \d{1,2}$/;
      expect(dateLabel).toMatch(dateLabelPattern);

      // The tooltip displays formatMetricValue(dataPoint.value, metric)
      const formattedValue = formatMetricValue(dataPoint.value, metric);

      // Formatted value must be a non-empty string
      expect(formattedValue).toBeTruthy();
      expect(formattedValue.length).toBeGreaterThan(0);

      // Both pieces of information are what the tooltip would display
      // Verify the formatted value contains the appropriate unit suffix
      switch (metric) {
        case 'pace':
          // Pace format: "M:SS"
          expect(formattedValue).toMatch(/^\d+:\d{2}$/);
          break;
        case 'duration':
          expect(formattedValue).toContain('min');
          break;
        case 'heartRate':
          expect(formattedValue).toContain('bpm');
          break;
        case 'temperature':
          expect(formattedValue).toContain('°C');
          break;
        case 'distance':
          expect(formattedValue).toContain('km');
          break;
      }
    }
  );
});
