import type { HealthEntry } from '../types';

// === Interfaces ===

export interface HRTrend {
  entries: HealthEntry[];
  rollingAverage7Day: number;
  isElevated: boolean;
  elevationBpm?: number;
}

export interface WeightTrend {
  entries: HealthEntry[];
  currentWeight?: number;
  changeFromStart?: number;
}

// === Helper Functions ===

/**
 * Filters entries that have a restingHR value and sorts them by date ascending.
 */
function getHREntries(entries: HealthEntry[]): HealthEntry[] {
  return entries
    .filter((e) => e.restingHR != null)
    .sort((a, b) => a.date.localeCompare(b.date));
}

/**
 * Filters entries that have a weight value and sorts them by date ascending.
 */
function getWeightEntries(entries: HealthEntry[]): HealthEntry[] {
  return entries
    .filter((e) => e.weight != null)
    .sort((a, b) => a.date.localeCompare(b.date));
}

/**
 * Computes the 7-day rolling average of restingHR.
 * Takes the most recent 7 entries that have restingHR values (up to and including today).
 */
function compute7DayRollingAverage(hrEntries: HealthEntry[], today: string): number {
  // Filter entries up to and including today
  const entriesUpToToday = hrEntries.filter((e) => e.date <= today);

  if (entriesUpToToday.length === 0) {
    return 0;
  }

  // Take the most recent 7 entries
  const recent7 = entriesUpToToday.slice(-7);

  const sum = recent7.reduce((acc, e) => acc + (e.restingHR ?? 0), 0);
  return sum / recent7.length;
}

// === Public Functions ===

/**
 * Computes the HR trend including 7-day rolling average and elevation detection.
 *
 * The rolling average is the arithmetic mean of restingHR values from the most recent
 * 7 days that have entries (up to and including today).
 *
 * Elevation is detected when the most recent entry's restingHR exceeds the rolling
 * average by more than 7 bpm.
 *
 * Validates: Requirements 13.1, 13.2, 13.3, 13.5
 */
export function computeHRTrend(entries: HealthEntry[], today: string): HRTrend {
  const hrEntries = getHREntries(entries);
  const entriesUpToToday = hrEntries.filter((e) => e.date <= today);

  const rollingAverage7Day = compute7DayRollingAverage(hrEntries, today);

  if (entriesUpToToday.length === 0) {
    return {
      entries: hrEntries,
      rollingAverage7Day: 0,
      isElevated: false,
    };
  }

  const mostRecent = entriesUpToToday[entriesUpToToday.length - 1];
  const currentHR = mostRecent.restingHR ?? 0;
  const elevation = currentHR - rollingAverage7Day;
  const isElevated = elevation > 7;

  return {
    entries: hrEntries,
    rollingAverage7Day,
    isElevated,
    ...(isElevated ? { elevationBpm: elevation } : {}),
  };
}

/**
 * Computes the weight trend including current weight and change from start.
 *
 * Validates: Requirements 14.1, 14.2
 */
export function computeWeightTrend(entries: HealthEntry[], today: string): WeightTrend {
  const weightEntries = getWeightEntries(entries);
  const entriesUpToToday = weightEntries.filter((e) => e.date <= today);

  if (entriesUpToToday.length === 0) {
    return {
      entries: weightEntries,
    };
  }

  const firstEntry = entriesUpToToday[0];
  const lastEntry = entriesUpToToday[entriesUpToToday.length - 1];

  const currentWeight = lastEntry.weight;
  const startWeight = firstEntry.weight;

  const changeFromStart =
    currentWeight != null && startWeight != null
      ? currentWeight - startWeight
      : undefined;

  return {
    entries: weightEntries,
    currentWeight,
    changeFromStart,
  };
}

/**
 * Determines if an HR alert should be triggered.
 *
 * Returns true if the most recent entry's restingHR exceeds the 7-day rolling
 * average by more than 7 bpm.
 *
 * Validates: Requirements 13.3
 */
export function isHRAlertTriggered(entries: HealthEntry[], today: string): boolean {
  const hrEntries = getHREntries(entries);
  const entriesUpToToday = hrEntries.filter((e) => e.date <= today);

  if (entriesUpToToday.length === 0) {
    return false;
  }

  const rollingAverage7Day = compute7DayRollingAverage(hrEntries, today);

  if (rollingAverage7Day === 0) {
    return false;
  }

  const mostRecent = entriesUpToToday[entriesUpToToday.length - 1];
  const currentHR = mostRecent.restingHR ?? 0;
  const elevation = currentHR - rollingAverage7Day;

  return elevation > 7;
}
