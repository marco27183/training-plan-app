import type { Session, TrainingPlan } from '../types';

export interface RescheduleSuggestion {
  date: string;
  reason: string;
  conflictLevel: 'none' | 'low' | 'medium';
}

export type KeyWorkoutType = 'long_run' | 'interval' | 'tempo' | 'threshold';

const KEY_WORKOUT_TYPES: ReadonlySet<string> = new Set<KeyWorkoutType>([
  'long_run',
  'interval',
  'tempo',
  'threshold',
]);

/**
 * Determines whether a session is a key workout (long_run, interval, tempo, or threshold).
 */
export function isKeyWorkout(session: Session): boolean {
  return KEY_WORKOUT_TYPES.has(session.type);
}

/**
 * Adds a number of days to an ISO date string and returns the new ISO date string (YYYY-MM-DD).
 */
function addDays(dateStr: string, days: number): string {
  const date = new Date(dateStr + 'T00:00:00');
  date.setDate(date.getDate() + days);
  return date.toISOString().split('T')[0];
}

/**
 * Gets all sessions scheduled on a specific date across the entire plan.
 */
function getSessionsOnDate(plan: TrainingPlan, date: string): Session[] {
  const sessions: Session[] = [];
  for (const week of plan.weeks) {
    for (const session of week.sessions) {
      if (session.scheduledDate === date) {
        sessions.push(session);
      }
    }
  }
  return sessions;
}

/**
 * Evaluates the conflict level for a candidate reschedule date.
 * - 'none': no sessions on that day
 * - 'low': only easy_run or recovery_run sessions on that day
 * - 'medium': non-key workout sessions on that day (e.g., swim, strength, rest)
 */
function evaluateConflictLevel(
  existingSessions: Session[]
): 'none' | 'low' | 'medium' {
  if (existingSessions.length === 0) {
    return 'none';
  }

  const allEasyOrRecovery = existingSessions.every(
    (s) => s.type === 'easy_run' || s.type === 'recovery_run'
  );

  if (allEasyOrRecovery) {
    return 'low';
  }

  return 'medium';
}

/**
 * Generates a human-readable reason for a reschedule suggestion based on conflict level.
 */
function generateReason(
  date: string,
  conflictLevel: 'none' | 'low' | 'medium',
  existingSessions: Session[]
): string {
  switch (conflictLevel) {
    case 'none':
      return `${date} is a rest day with no scheduled sessions`;
    case 'low':
      return `${date} has only easy/recovery sessions that won't conflict`;
    case 'medium':
      return `${date} has existing sessions (${existingSessions.map((s) => s.type).join(', ')}) but no key workouts`;
  }
}

/**
 * Generates reschedule suggestions for a missed session.
 * Finds candidate days within maxDaysAhead (default 3) from today that do not
 * already have a key workout scheduled.
 *
 * Requirements: 4.1, 4.2, 4.5
 */
export function generateRescheduleSuggestions(
  missedSession: Session,
  plan: TrainingPlan,
  today: string,
  maxDaysAhead: number = 3
): RescheduleSuggestion[] {
  const suggestions: RescheduleSuggestion[] = [];

  for (let i = 1; i <= maxDaysAhead; i++) {
    const candidateDate = addDays(today, i);
    const existingSessions = getSessionsOnDate(plan, candidateDate);

    // Skip days that already have a key workout (Requirement 4.5)
    const hasKeyWorkout = existingSessions.some((s) => isKeyWorkout(s));
    if (hasKeyWorkout) {
      continue;
    }

    // Evaluate conflict level for the candidate day (Requirement 4.2)
    const conflictLevel = evaluateConflictLevel(existingSessions);
    const reason = generateReason(candidateDate, conflictLevel, existingSessions);

    suggestions.push({
      date: candidateDate,
      reason,
      conflictLevel,
    });
  }

  return suggestions;
}
