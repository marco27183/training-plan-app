import type { WeekPlan, TrainingPlan, ActivityData } from '../types/index';

export interface WeeklyVolumeData {
  weekNumber: number;
  startDate: string;
  plannedKm: number;
  actualKm: number;
  percentOfPlanned: number;
  warning?: 'over_training' | 'under_training';
}

/**
 * Computes the weekly volume data for a single week by summing actualDistanceKm
 * from activities that are linked to sessions in this week (by sessionId).
 * Falls back to date-range matching for activities without a matching session.
 *
 * Applies warning thresholds:
 * - over_training: actual > planned × 1.2
 * - under_training: actual < planned × 0.7
 */
export function computeWeeklyVolume(
  week: WeekPlan,
  activities: ActivityData[]
): WeeklyVolumeData {
  const startDate = week.startDate;
  const endDate = week.endDate;

  // Build a set of session IDs in this week for fast lookup
  const weekSessionIds = new Set(week.sessions.map((s) => s.id));

  // Sum actualDistanceKm from activities that either:
  // 1. Are linked to a session in this week (by sessionId), OR
  // 2. Fall within the week's date range (for unmatched/standalone activities)
  const actualKm = activities
    .filter((a) => {
      // Match by session ID first (most reliable)
      if (weekSessionIds.has(a.sessionId)) return true;
      // Fall back to date range for unmatched activities
      return a.recordedDate >= startDate && a.recordedDate <= endDate;
    })
    .reduce((sum, a) => sum + a.actualDistanceKm, 0);

  const plannedKm = week.targetVolumeKm;
  const percentOfPlanned = plannedKm > 0 ? (actualKm / plannedKm) * 100 : 0;

  // Determine warning based on thresholds
  let warning: 'over_training' | 'under_training' | undefined;
  if (plannedKm > 0) {
    if (actualKm > plannedKm * 1.2) {
      warning = 'over_training';
    } else if (actualKm < plannedKm * 0.7) {
      warning = 'under_training';
    }
  }

  return {
    weekNumber: week.weekNumber,
    startDate: week.startDate,
    plannedKm,
    actualKm,
    percentOfPlanned,
    warning,
  };
}

/**
 * Computes volume history for the past N weeks relative to today.
 * Returns an array of WeeklyVolumeData for each week that has started
 * on or before today, going back `weeksBack` weeks.
 *
 * Only considers activities linked to the given plan's sessions to avoid
 * double-counting across multiple plans. Activities without a plan-specific
 * session link (e.g., from tests or legacy data) are included via date-range
 * matching in computeWeeklyVolume.
 */
export function computeVolumeHistory(
  plan: TrainingPlan,
  activities: ActivityData[],
  today: string,
  weeksBack: number
): WeeklyVolumeData[] {
  // Build a set of all session IDs in this plan
  const planSessionIds = new Set(
    plan.weeks.flatMap((w) => w.sessions.map((s) => s.id))
  );

  // Filter activities to only those that are relevant to this plan:
  // 1. Activities linked to this plan's sessions (by sessionId)
  // 2. Activities with unmatched session IDs (garmin-unmatched-*) within plan dates
  // 3. Activities whose sessionId doesn't match any known session (legacy/test data)
  //    — these fall through to date-range matching in computeWeeklyVolume
  const planActivities = planSessionIds.size > 0
    ? activities.filter((a) => {
        // Directly linked to this plan
        if (planSessionIds.has(a.sessionId)) return true;
        // Unmatched Garmin activities within plan date range
        if (a.sessionId.startsWith('garmin-unmatched-')) {
          return a.recordedDate >= plan.startDate && a.recordedDate <= plan.raceDate;
        }
        return false;
      })
    : activities; // If plan has no sessions (e.g., in tests), pass all activities through

  // Filter weeks that have started on or before today
  const pastWeeks = plan.weeks
    .filter((w) => w.startDate <= today)
    .sort((a, b) => b.weekNumber - a.weekNumber); // Most recent first

  // Take the most recent N weeks
  const relevantWeeks = pastWeeks.slice(0, weeksBack);

  // Compute volume for each week and return in chronological order
  return relevantWeeks
    .map((week) => computeWeeklyVolume(week, planActivities))
    .reverse(); // Return in chronological order (oldest first)
}
