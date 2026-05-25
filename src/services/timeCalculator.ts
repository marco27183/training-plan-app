/**
 * TimeCalculator Service
 *
 * Pure function service for computing duration from pace and distance.
 * Supports standard runs (pace × distance) and interval sessions
 * (work/rest pace with repetitions).
 */

export interface DurationInput {
  averagePaceSecondsPerKm?: number;
  distanceKm?: number;
  // Interval-specific
  workPaceSecondsPerKm?: number;
  restPaceSecondsPerKm?: number;
  repetitions?: number;
  workDistanceKm?: number;
  restDistanceKm?: number;
}

export interface DurationResult {
  durationMinutes: number;
  isComputed: true;
}

/**
 * Computes duration from pace and distance.
 *
 * For intervals with full data (workPace, restPace, workDistance, restDistance, repetitions):
 *   durationMinutes = ((workPace × workDist) + (restPace × restDist)) × repetitions / 60
 *
 * For standard runs (or interval fallback with only averagePace + distance):
 *   durationMinutes = (averagePaceSecondsPerKm × distanceKm) / 60
 *
 * Returns null if required inputs are missing or zero.
 */
export function computeDuration(input: DurationInput): DurationResult | null {
  const {
    averagePaceSecondsPerKm,
    distanceKm,
    workPaceSecondsPerKm,
    restPaceSecondsPerKm,
    repetitions,
    workDistanceKm,
    restDistanceKm,
  } = input;

  // Try interval computation first (full data)
  if (
    workPaceSecondsPerKm &&
    workPaceSecondsPerKm > 0 &&
    restPaceSecondsPerKm &&
    restPaceSecondsPerKm > 0 &&
    repetitions &&
    repetitions > 0 &&
    workDistanceKm &&
    workDistanceKm > 0 &&
    restDistanceKm &&
    restDistanceKm > 0
  ) {
    const durationMinutes =
      ((workPaceSecondsPerKm * workDistanceKm) +
        (restPaceSecondsPerKm * restDistanceKm)) *
      repetitions /
      60;

    return { durationMinutes, isComputed: true };
  }

  // Standard run computation (also serves as interval fallback)
  if (
    averagePaceSecondsPerKm &&
    averagePaceSecondsPerKm > 0 &&
    distanceKm &&
    distanceKm > 0
  ) {
    const durationMinutes = (averagePaceSecondsPerKm * distanceKm) / 60;
    return { durationMinutes, isComputed: true };
  }

  // Insufficient data
  return null;
}
