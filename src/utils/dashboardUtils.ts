import type {
  Session,
  SessionType,
  TrainingPlan,
  PaceTarget,
  TrainingBlock,
} from '../types';
import { formatPace } from './paceFormat';

/**
 * Priority mapping for session types used in sorting.
 * Running types come first (1-6), then swim (7), then strength (8).
 */
export const SESSION_TYPE_PRIORITY: Record<SessionType, number> = {
  easy_run: 1,
  long_run: 2,
  interval: 3,
  tempo: 4,
  threshold: 5,
  recovery_run: 6,
  swim: 7,
  strength: 8,
  race: 0,
  rest: 9,
};

/**
 * Computed progress metrics for the dashboard.
 */
export interface DashboardProgress {
  currentBlock: TrainingBlock;
  weekNumber: number;
  totalWeeks: number;
  completionPercentage: number; // 0-100, rounded to nearest integer
  completedCount: number; // sessions completed up to today
  totalScheduledCount: number; // total sessions scheduled up to today
  elapsedProportion: number; // 0.0-1.0
  daysUntilRace: number; // >= 0
  isFullAdherence: boolean;
}

/**
 * A day grouping for the upcoming section.
 */
export interface UpcomingDayGroup {
  date: string;
  weekdayName: string;
  displayDate: string;
  sessions: Session[];
  isRestDay: boolean;
}

/**
 * Determines if a session type is a running type.
 */
export function isRunningSession(type: SessionType): boolean {
  return (
    type === 'easy_run' ||
    type === 'long_run' ||
    type === 'interval' ||
    type === 'tempo' ||
    type === 'threshold' ||
    type === 'recovery_run'
  );
}

/**
 * Sorts sessions by type priority: running > swim > strength.
 * Returns a new array (does not mutate the input).
 */
export function sortSessionsByTypePriority(sessions: Session[]): Session[] {
  return [...sessions].sort(
    (a, b) => SESSION_TYPE_PRIORITY[a.type] - SESSION_TYPE_PRIORITY[b.type]
  );
}

/**
 * Returns sessions for a given date, sorted by type priority.
 * Filters all sessions across all weeks to those matching the given date.
 */
export function getSessionsForDate(plan: TrainingPlan, date: string): Session[] {
  const sessions: Session[] = [];
  for (const week of plan.weeks) {
    for (const session of week.sessions) {
      if (session.scheduledDate === date) {
        sessions.push(session);
      }
    }
  }
  return sortSessionsByTypePriority(sessions);
}

/**
 * Formats a pace target as a range string (e.g., "3:55 - 4:00 /km").
 */
export function formatPaceRange(paceTarget: PaceTarget): string {
  const minPace = formatPace(paceTarget.minPaceSecondsPerKm);
  const maxPace = formatPace(paceTarget.maxPaceSecondsPerKm);
  return `${minPace} - ${maxPace} /km`;
}


/**
 * Computes the number of calendar days between two ISO date strings.
 * Returns a positive number if target is after source.
 */
function daysBetween(source: string, target: string): number {
  const sourceDate = new Date(source + 'T00:00:00');
  const targetDate = new Date(target + 'T00:00:00');
  const diffMs = targetDate.getTime() - sourceDate.getTime();
  return Math.round(diffMs / (1000 * 60 * 60 * 24));
}

/**
 * Adds a number of days to an ISO date string and returns the new ISO date string.
 */
function addDays(date: string, days: number): string {
  const d = new Date(date + 'T00:00:00');
  d.setDate(d.getDate() + days);
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/**
 * Computes the training progress summary for a given date.
 */
export function computeProgressSummary(
  plan: TrainingPlan,
  today: string
): DashboardProgress {
  const totalWeeks = plan.weeks.length;

  // Find the current week (the week containing today's date)
  let currentWeekIndex = -1;
  for (let i = 0; i < plan.weeks.length; i++) {
    const week = plan.weeks[i];
    if (today >= week.startDate && today <= week.endDate) {
      currentWeekIndex = i;
      break;
    }
  }

  // If today is before the plan starts, use the first week
  if (currentWeekIndex === -1 && today < plan.startDate) {
    currentWeekIndex = 0;
  }

  // If today is after the plan ends, use the last week
  if (currentWeekIndex === -1 && plan.weeks.length > 0) {
    currentWeekIndex = plan.weeks.length - 1;
  }

  const currentWeek = plan.weeks[currentWeekIndex] || plan.weeks[0];
  const currentBlock = currentWeek.trainingBlock;
  const weekNumber = currentWeek.weekNumber;

  // Completion percentage: completed sessions / total sessions up to and including today
  let completedCount = 0;
  let totalCount = 0;
  for (const week of plan.weeks) {
    for (const session of week.sessions) {
      if (session.scheduledDate <= today) {
        totalCount++;
        if (session.isCompleted) {
          completedCount++;
        }
      }
    }
  }
  const completionPercentage =
    totalCount === 0 ? 0 : Math.round((completedCount / totalCount) * 100);

  // Elapsed proportion: days since start / total plan days, capped at [0, 1]
  const totalPlanDays = daysBetween(plan.startDate, plan.raceDate);
  const daysSinceStart = daysBetween(plan.startDate, today);
  const elapsedProportion =
    totalPlanDays <= 0
      ? 1
      : Math.min(1, Math.max(0, daysSinceStart / totalPlanDays));

  // Days until race: calendar days from today to race date, min 0
  const daysUntilRace = Math.max(0, daysBetween(today, plan.raceDate));

  // Full adherence: all sessions up to and including today are completed
  const isFullAdherence = totalCount === 0 ? true : completedCount === totalCount;

  return {
    currentBlock,
    weekNumber,
    totalWeeks,
    completionPercentage,
    completedCount,
    totalScheduledCount: totalCount,
    elapsedProportion,
    daysUntilRace,
    isFullAdherence,
  };
}

/**
 * Returns the weekday name for an ISO date string (e.g., "Monday").
 */
function getWeekdayName(date: string): string {
  const d = new Date(date + 'T00:00:00');
  return d.toLocaleDateString('en-US', { weekday: 'long' });
}

/**
 * Returns a short display date for an ISO date string (e.g., "Jun 15").
 */
function getDisplayDate(date: string): string {
  const d = new Date(date + 'T00:00:00');
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

/**
 * Returns grouped sessions for the next N days after the given date.
 * Respects plan end date (race day) — does not return days beyond race date.
 */
export function getUpcomingDays(
  plan: TrainingPlan,
  today: string,
  count: number
): UpcomingDayGroup[] {
  const groups: UpcomingDayGroup[] = [];

  for (let i = 1; i <= count; i++) {
    const date = addDays(today, i);

    // Don't go beyond race date
    if (date > plan.raceDate) {
      break;
    }

    const sessions = getSessionsForDate(plan, date);
    groups.push({
      date,
      weekdayName: getWeekdayName(date),
      displayDate: getDisplayDate(date),
      sessions,
      isRestDay: sessions.length === 0,
    });
  }

  return groups;
}
