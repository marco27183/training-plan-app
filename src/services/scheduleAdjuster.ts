import type {
  TrainingPlan,
  WeekPlan,
  Session,
  PlanAdjustment,
  AdjustmentReason,
} from '../types';

// === Interfaces ===

export interface SkipWeekOptions {
  weekNumber: number;
  reason: AdjustmentReason;
  shiftRemaining: boolean;
}

export interface LimitedPeriodOptions {
  startDate: string;
  endDate: string;
}

export interface InjuryModeOptions {
  pauseDate: string;
  expectedReturnDate: string;
}

export interface RampBackProtocol {
  week1VolumePercent: number; // 50
  week2VolumePercent: number; // 75
  adjustedWeeks: WeekPlan[];
}

// === Utility Functions ===

function addDays(dateStr: string, days: number): string {
  const date = new Date(dateStr);
  date.setDate(date.getDate() + days);
  return date.toISOString().split('T')[0];
}

/**
 * Shifts a session's scheduledDate forward by the given number of days.
 */
function shiftSession(session: Session, days: number): Session {
  return {
    ...session,
    scheduledDate: addDays(session.scheduledDate, days),
  };
}

/**
 * Shifts all sessions in a week forward by the given number of days,
 * and adjusts the week's start/end dates accordingly.
 */
function shiftWeek(week: WeekPlan, days: number): WeekPlan {
  return {
    ...week,
    startDate: addDays(week.startDate, days),
    endDate: addDays(week.endDate, days),
    sessions: week.sessions.map((s) => shiftSession(s, days)),
  };
}

// === Public Functions ===

/**
 * Marks all sessions in the specified week as skipped and produces a PlanAdjustment.
 * If shiftRemaining is true, all subsequent weeks are shifted forward by 7 days.
 * Returns a warning if shifted sessions exceed the raceDate.
 */
export function skipWeek(
  plan: TrainingPlan,
  options: SkipWeekOptions
): {
  updatedPlan: TrainingPlan;
  adjustment: PlanAdjustment;
  warning?: string;
} {
  const { weekNumber, reason, shiftRemaining } = options;

  const updatedWeeks = plan.weeks.map((week) => {
    if (week.weekNumber === weekNumber) {
      // Mark all sessions in the skipped week as completed (skipped)
      return {
        ...week,
        sessions: week.sessions.map((session) => ({
          ...session,
          isCompleted: true,
          type: session.type,
        })),
      };
    }

    if (shiftRemaining && week.weekNumber > weekNumber) {
      // Shift subsequent weeks forward by 7 days
      return shiftWeek(week, 7);
    }

    return week;
  });

  const updatedPlan: TrainingPlan = {
    ...plan,
    weeks: updatedWeeks,
    lastModifiedAt: new Date().toISOString(),
  };

  const adjustment: PlanAdjustment = {
    id: `adj-skip-${weekNumber}-${Date.now()}`,
    planId: plan.id,
    date: new Date().toISOString().split('T')[0],
    reason,
    description: `Skipped week ${weekNumber}${shiftRemaining ? ' with shift' : ''}`,
    weeksShifted: shiftRemaining ? 1 : 0,
    skippedWeeks: [weekNumber],
  };

  // Check for race date conflict when shifting
  let warning: string | undefined;
  if (shiftRemaining && plan.raceDate) {
    const raceDateMs = new Date(plan.raceDate).getTime();
    const lastWeek = updatedWeeks[updatedWeeks.length - 1];
    if (lastWeek) {
      const lastSessionDate = getLatestSessionDate(lastWeek);
      if (lastSessionDate) {
        const lastSessionMs = new Date(lastSessionDate).getTime();
        if (lastSessionMs > raceDateMs) {
          const overlapDays = Math.ceil(
            (lastSessionMs - raceDateMs) / (1000 * 60 * 60 * 24)
          );
          warning = `Shifted sessions exceed race date by ${overlapDays} day${overlapDays > 1 ? 's' : ''}`;
        }
      }
    }
  }

  return { updatedPlan, adjustment, warning };
}

/**
 * Moves all sessions on or after fromDate forward by the specified number of days.
 * This is a pure transformation — it does not produce an adjustment record.
 */
export function shiftSessionsForward(
  plan: TrainingPlan,
  fromDate: string,
  days: number
): TrainingPlan {
  const fromDateMs = new Date(fromDate).getTime();

  const updatedWeeks = plan.weeks.map((week) => {
    const weekStartMs = new Date(week.startDate).getTime();
    const weekEndMs = new Date(week.endDate).getTime();

    // If the entire week is before fromDate, leave it unchanged
    if (weekEndMs < fromDateMs) {
      return week;
    }

    // If the entire week is on or after fromDate, shift the whole week
    if (weekStartMs >= fromDateMs) {
      return shiftWeek(week, days);
    }

    // Partial overlap: shift only sessions on or after fromDate
    return {
      ...week,
      sessions: week.sessions.map((session) => {
        const sessionMs = new Date(session.scheduledDate).getTime();
        if (sessionMs >= fromDateMs) {
          return shiftSession(session, days);
        }
        return session;
      }),
    };
  });

  return {
    ...plan,
    weeks: updatedWeeks,
    lastModifiedAt: new Date().toISOString(),
  };
}

// === Limited Period Functions ===

/**
 * Allowed session types during a limited period.
 */
const LIMITED_PERIOD_ALLOWED_TYPES: ReadonlySet<string> = new Set([
  'easy_run',
  'recovery_run',
  'rest',
]);

/**
 * Checks whether a week overlaps with a given date range.
 */
function weekOverlapsRange(week: WeekPlan, startDate: string, endDate: string): boolean {
  const weekStart = new Date(week.startDate).getTime();
  const weekEnd = new Date(week.endDate).getTime();
  const rangeStart = new Date(startDate).getTime();
  const rangeEnd = new Date(endDate).getTime();
  return weekStart <= rangeEnd && weekEnd >= rangeStart;
}

/**
 * Checks whether a date range overlaps with the race week (the week containing raceDate).
 */
function overlapsRaceWeek(plan: TrainingPlan, startDate: string, endDate: string): boolean {
  if (!plan.raceDate) return false;
  const raceDateMs = new Date(plan.raceDate).getTime();
  const raceWeek = plan.weeks.find((week) => {
    const weekStart = new Date(week.startDate).getTime();
    const weekEnd = new Date(week.endDate).getTime();
    return raceDateMs >= weekStart && raceDateMs <= weekEnd;
  });
  if (!raceWeek) return false;
  return weekOverlapsRange(raceWeek, startDate, endDate);
}

/**
 * Sets a limited period on the plan. Affected weeks get `isLimitedPeriod=true`
 * and non-easy sessions are replaced with easy_run/recovery_run.
 * Original session types are stored in `originalType` for round-trip restoration.
 * Returns a warning if the limited period overlaps the race week.
 */
export function setLimitedPeriod(
  plan: TrainingPlan,
  options: LimitedPeriodOptions
): {
  updatedPlan: TrainingPlan;
  warning?: string;
} {
  const { startDate, endDate } = options;

  const updatedWeeks = plan.weeks.map((week) => {
    if (!weekOverlapsRange(week, startDate, endDate)) {
      return week;
    }

    return {
      ...week,
      isLimitedPeriod: true,
      sessions: week.sessions.map((session) => {
        if (LIMITED_PERIOD_ALLOWED_TYPES.has(session.type)) {
          return session;
        }
        // Store original type and replace with easy_run or recovery_run
        const replacementType = session.durationMinutes <= 30 ? 'recovery_run' : 'easy_run';
        return {
          ...session,
          originalType: session.originalType ?? session.type,
          type: replacementType as Session['type'],
          title: replacementType === 'recovery_run' ? 'Recovery Run' : 'Easy Run',
        };
      }),
    };
  });

  const updatedPlan: TrainingPlan = {
    ...plan,
    weeks: updatedWeeks,
    lastModifiedAt: new Date().toISOString(),
  };

  let warning: string | undefined;
  if (overlapsRaceWeek(plan, startDate, endDate)) {
    warning = 'Limited period overlaps with race week';
  }

  return { updatedPlan, warning };
}

/**
 * Removes a limited period from the plan. Clears `isLimitedPeriod` flags
 * and restores original session types from `originalType`.
 */
export function removeLimitedPeriod(
  plan: TrainingPlan,
  options: LimitedPeriodOptions
): TrainingPlan {
  const { startDate, endDate } = options;

  const updatedWeeks = plan.weeks.map((week) => {
    if (!weekOverlapsRange(week, startDate, endDate)) {
      return week;
    }

    return {
      ...week,
      isLimitedPeriod: false,
      sessions: week.sessions.map((session) => {
        if (session.originalType) {
          // Restore original type and title
          const restoredType = session.originalType;
          return {
            ...session,
            type: restoredType,
            title: formatSessionTitle(restoredType),
            originalType: undefined,
          };
        }
        return session;
      }),
    };
  });

  return {
    ...plan,
    weeks: updatedWeeks,
    lastModifiedAt: new Date().toISOString(),
  };
}

// === Injury Mode Functions ===

/**
 * Activates injury mode by shifting all sessions after the pause date forward
 * by the number of days between pauseDate and expectedReturnDate.
 * Produces a PlanAdjustment with reason "injury".
 */
export function activateInjuryMode(
  plan: TrainingPlan,
  options: InjuryModeOptions
): {
  updatedPlan: TrainingPlan;
  adjustment: PlanAdjustment;
} {
  const { pauseDate, expectedReturnDate } = options;

  const pauseMs = new Date(pauseDate).getTime();
  const returnMs = new Date(expectedReturnDate).getTime();
  const pauseDays = Math.ceil((returnMs - pauseMs) / (1000 * 60 * 60 * 24));

  const updatedPlan = shiftSessionsForward(plan, pauseDate, pauseDays);

  const adjustment: PlanAdjustment = {
    id: `adj-injury-${Date.now()}`,
    planId: plan.id,
    date: new Date().toISOString().split('T')[0],
    reason: 'injury',
    description: `Injury pause from ${pauseDate} to ${expectedReturnDate} (${pauseDays} days)`,
    weeksShifted: Math.ceil(pauseDays / 7),
    returnDate: expectedReturnDate,
  };

  return { updatedPlan, adjustment };
}

// === Ramp-Back Protocol ===

/**
 * Generates a ramp-back protocol after an injury pause.
 * Week 1 is at 50% of pre-pause weekly volume, week 2 is at 75%.
 * The pre-pause volume is determined from the week immediately before the pause date.
 */
export function generateRampBack(
  plan: TrainingPlan,
  actualReturnDate: string,
  pauseDate: string
): RampBackProtocol {
  // Find the pre-pause weekly volume (the week containing or just before pauseDate)
  const pauseMs = new Date(pauseDate).getTime();
  let prePauseWeek: WeekPlan | undefined;

  for (const week of plan.weeks) {
    const weekEndMs = new Date(week.endDate).getTime();
    if (weekEndMs < pauseMs) {
      prePauseWeek = week;
    } else {
      // If the pause is within this week, use it as the reference
      const weekStartMs = new Date(week.startDate).getTime();
      if (pauseMs >= weekStartMs && pauseMs <= weekEndMs) {
        prePauseWeek = week;
      }
      break;
    }
  }

  const prePauseVolume = prePauseWeek?.targetVolumeKm ?? 0;

  // Generate two ramp-back weeks starting from actualReturnDate
  const week1StartDate = actualReturnDate;
  const week1EndDate = addDays(week1StartDate, 6);
  const week2StartDate = addDays(week1StartDate, 7);
  const week2EndDate = addDays(week2StartDate, 6);

  const week1Volume = Math.round(prePauseVolume * 0.5);
  const week2Volume = Math.round(prePauseVolume * 0.75);

  const week1: WeekPlan = {
    weekNumber: 0, // placeholder — caller should assign proper week numbers
    startDate: week1StartDate,
    endDate: week1EndDate,
    trainingBlock: 'base',
    isRecoveryWeek: true,
    isLimitedPeriod: false,
    targetVolumeKm: week1Volume,
    sessions: generateRampBackSessions(week1StartDate, week1Volume, 'Ramp-back Week 1'),
  };

  const week2: WeekPlan = {
    weekNumber: 0,
    startDate: week2StartDate,
    endDate: week2EndDate,
    trainingBlock: 'base',
    isRecoveryWeek: true,
    isLimitedPeriod: false,
    targetVolumeKm: week2Volume,
    sessions: generateRampBackSessions(week2StartDate, week2Volume, 'Ramp-back Week 2'),
  };

  return {
    week1VolumePercent: 50,
    week2VolumePercent: 75,
    adjustedWeeks: [week1, week2],
  };
}

/**
 * Generates easy run sessions for a ramp-back week, distributing volume across 3 runs.
 */
function generateRampBackSessions(
  weekStartDate: string,
  targetVolumeKm: number,
  weekLabel: string
): Session[] {
  if (targetVolumeKm <= 0) return [];

  // Distribute volume across 3 easy runs (Mon, Wed, Fri pattern: days 0, 2, 4)
  const runDays = [0, 2, 4];
  const distancePerRun = Math.round((targetVolumeKm / runDays.length) * 10) / 10;
  const paceMinPerKm = 6.5; // easy pace ~6:30/km
  const durationPerRun = Math.round(distancePerRun * paceMinPerKm);

  return runDays.map((dayOffset, index) => ({
    id: `rampback-${weekStartDate}-${index}`,
    type: 'easy_run' as Session['type'],
    title: `${weekLabel} - Easy Run`,
    durationMinutes: durationPerRun,
    estimatedDistanceKm: distancePerRun,
    isCompleted: false,
    originalDate: addDays(weekStartDate, dayOffset),
    scheduledDate: addDays(weekStartDate, dayOffset),
    weekNumber: 0,
    trainingBlock: 'base' as Session['trainingBlock'],
  }));
}

// === Internal Helpers ===

/**
 * Formats a session type into a human-readable title.
 */
function formatSessionTitle(type: Session['type']): string {
  const titles: Record<string, string> = {
    easy_run: 'Easy Run',
    long_run: 'Long Run',
    interval: 'Intervals',
    tempo: 'Tempo Run',
    threshold: 'Threshold Run',
    recovery_run: 'Recovery Run',
    swim: 'Swim',
    strength: 'Strength',
    race: 'Race',
    rest: 'Rest',
  };
  return titles[type] ?? type;
}

/**
 * Returns the latest scheduledDate among all sessions in a week,
 * or undefined if the week has no sessions.
 */
function getLatestSessionDate(week: WeekPlan): string | undefined {
  if (week.sessions.length === 0) return undefined;

  return week.sessions.reduce((latest, session) => {
    return session.scheduledDate > latest ? session.scheduledDate : latest;
  }, week.sessions[0].scheduledDate);
}
