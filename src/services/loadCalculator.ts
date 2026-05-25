import type { ActivityData, TrainingBlock } from '../types/index';

/**
 * ACWR (Acute-to-Chronic Workload Ratio) calculation and zone classification.
 *
 * ACWR = (sum of distances in last 7 days) / (average of four 7-day sums over the last 28 days)
 *
 * Zone classification:
 * - green: 0.8–1.3
 * - amber: 1.3–1.5 or below 0.8 (unless taper)
 * - red: above 1.5
 *
 * During taper blocks, low ACWR (< 0.8) stays green (warning suppressed).
 */

export interface ACWRResult {
  value: number;
  zone: 'green' | 'amber' | 'red';
  warning?: string;
  acuteLoad: number;   // 7-day total km
  chronicLoad: number; // 28-day average weekly km
}

/**
 * Classifies an ACWR value into a zone.
 *
 * - green: 0.8 <= acwr <= 1.3
 * - amber: (1.3 < acwr <= 1.5) OR (acwr < 0.8 and not taper)
 * - red: acwr > 1.5
 * - During taper: acwr < 0.8 stays green
 */
export function getACWRZone(acwr: number, isTaper: boolean): 'green' | 'amber' | 'red' {
  if (acwr > 1.5) {
    return 'red';
  }
  if (acwr > 1.3) {
    return 'amber';
  }
  if (acwr < 0.8) {
    return isTaper ? 'green' : 'amber';
  }
  return 'green';
}

/**
 * Computes the ACWR from activity data.
 *
 * Formula:
 *   acuteLoad = sum of actualDistanceKm for activities in [today-6, today] (7 days)
 *   chronicLoad = average of four weekly sums over [today-27, today] (28 days)
 *   ACWR = acuteLoad / chronicLoad
 *
 * If chronicLoad is 0 (no data in 28 days), ACWR is 0 and zone is determined accordingly.
 */
export function calculateACWR(
  activities: ActivityData[],
  today: string,
  currentBlock?: TrainingBlock
): ACWRResult {
  const todayDate = new Date(today);

  // Calculate acute load: sum of distances in the last 7 days [today-6, today]
  const acuteStart = new Date(todayDate);
  acuteStart.setDate(acuteStart.getDate() - 6);

  const acuteLoad = sumDistancesInRange(activities, acuteStart, todayDate);

  // Calculate chronic load: average of four 7-day sums over the last 28 days
  // Week 1: [today-27, today-21], Week 2: [today-20, today-14],
  // Week 3: [today-13, today-7], Week 4: [today-6, today]
  const weeklySums: number[] = [];
  for (let i = 0; i < 4; i++) {
    const weekEnd = new Date(todayDate);
    weekEnd.setDate(weekEnd.getDate() - (i * 7));
    const weekStart = new Date(weekEnd);
    weekStart.setDate(weekStart.getDate() - 6);
    weeklySums.push(sumDistancesInRange(activities, weekStart, weekEnd));
  }

  const chronicLoad = weeklySums.reduce((sum, v) => sum + v, 0) / 4;

  // Compute ACWR
  const isTaper = currentBlock === 'taper';
  let value: number;

  if (chronicLoad === 0) {
    // No chronic load data — can't compute a meaningful ratio
    value = 0;
  } else {
    value = acuteLoad / chronicLoad;
  }

  const zone = getACWRZone(value, isTaper);

  // Determine warning message
  let warning: string | undefined;
  if (zone === 'red') {
    warning = 'High injury risk — ramping too fast';
  } else if (zone === 'amber' && value < 0.8) {
    warning = 'Detraining risk — volume dropping';
  }

  return {
    value,
    zone,
    warning,
    acuteLoad,
    chronicLoad,
  };
}

/**
 * Sums actualDistanceKm for all activities whose recordedDate falls within [start, end] (inclusive).
 */
function sumDistancesInRange(
  activities: ActivityData[],
  start: Date,
  end: Date
): number {
  const startStr = toDateString(start);
  const endStr = toDateString(end);

  return activities
    .filter((a) => a.recordedDate >= startStr && a.recordedDate <= endStr)
    .reduce((sum, a) => sum + a.actualDistanceKm, 0);
}

/**
 * Converts a Date to an ISO date string (YYYY-MM-DD).
 */
function toDateString(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}
