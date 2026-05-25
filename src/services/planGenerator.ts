import { v4 as uuidv4 } from 'uuid';
import type {
  TrainingBlock,
  TrainingPlan,
  WeekPlan,
  PlanConfig,
  Session,
  SessionType,
  PaceTarget,
  IntervalStep,
} from '../types/index';

/**
 * Default plan configuration with hardcoded values for the September 19, 2026 half marathon.
 * Requirements: 6.1
 */
export const DEFAULT_CONFIG: PlanConfig = {
  raceDate: '2026-09-19',
  startDate: '2026-05-18',
  racePaceSecondsPerKm: { min: 235, max: 240 },
  runDaysPerWeek: 6,
  restDay: 2, // Tuesday (0=Sun, 1=Mon, 2=Tue, etc.)
  swimSessionsPerWeek: 2,
  strengthSessionsPerWeek: 3,
  limitedPeriod: { start: '2026-07-15', end: '2026-08-05' },
  initialWeeklyVolumeKm: 65,
};

/**
 * Long run configuration.
 * Requirements: 4.1, 4.2, 4.3, 4.4, 4.7, 4.8
 */
export const LONG_RUN_CONFIG = {
  startDistanceKm: 18,
  maxDistanceKm: 30,
  weeklyIncrementKm: { min: 1, max: 2 },
  recoveryReduction: { min: 0.70, max: 0.80 },
  taperReductionPerWeek: { min: 0.70, max: 0.80 },
  limitedReduction: { min: 0.50, max: 0.70 },
  minimumPeakDistanceKm: 28,
} as const;

/**
 * Tracks long run progression state across weeks.
 * Used to maintain distance continuity through recovery and limited periods.
 * Requirements: 4.4, 4.8
 */
export interface LongRunProgression {
  lastNonRecoveryDistanceKm: number;
  lastPreLimitedDistanceKm: number;
}

/**
 * Top-level plan generator that orchestrates block allocation, volume calculation,
 * and session scheduling to produce a complete TrainingPlan.
 *
 * For each week:
 * 1. Schedules running sessions (6 per week, avoiding rest day)
 * 2. Schedules swim sessions (passing running sessions as existing to handle conflicts)
 * 3. Schedules strength sessions (passing running + swim as existing to avoid interval/tempo days)
 *
 * All generated sessions have isCompleted: false, unique UUIDs, and correct originalDate/scheduledDate.
 *
 * Requirements: 4.5, 6.1
 */
export function generatePlan(config: PlanConfig = DEFAULT_CONFIG): TrainingPlan {
  // 1. Create week plans with block allocation and volume calculation
  const weeks = createWeekPlans(config);

  // 2. Track long run progression state across weeks
  const longRunProgression: LongRunProgression = {
    lastNonRecoveryDistanceKm: 0,
    lastPreLimitedDistanceKm: 0,
  };

  // 3. Track interval progression state across weeks for cross-block volume enforcement
  let previousInterval: IntervalProgression | undefined = undefined;

  // Track non-recovery week sequence index for tempo/threshold alternation
  let nonRecoverySequenceIndex = 0;

  // 4. For each week, schedule all session types
  for (let weekIdx = 0; weekIdx < weeks.length; weekIdx++) {
    const week = weeks[weekIdx];
    const precedingWeek = weekIdx > 0 ? weeks[weekIdx - 1] : undefined;

    // Schedule running sessions first (passing long run progression state, alternation index, and interval progression)
    const runningSessions = scheduleRunningSessions(week, config, longRunProgression, nonRecoverySequenceIndex, precedingWeek, previousInterval);

    // Update non-recovery sequence index after scheduling
    if (!week.isRecoveryWeek) {
      nonRecoverySequenceIndex++;
    }

    // Update interval progression state from the scheduled interval session (non-recovery weeks only)
    if (!week.isRecoveryWeek) {
      const intervalSession = runningSessions.find(s => s.type === 'interval');
      if (intervalSession && intervalSession.steps) {
        const workStep = intervalSession.steps.find(s => s.type === 'work');
        const restStep = intervalSession.steps.find(s => s.type === 'rest');
        if (workStep && workStep.repetitions && workStep.distanceMeters && workStep.paceTarget && restStep && restStep.durationSeconds) {
          previousInterval = {
            repetitions: workStep.repetitions,
            distanceMeters: workStep.distanceMeters,
            paceSecondsPerKm: workStep.paceTarget.maxPaceSecondsPerKm,
            restSeconds: restStep.durationSeconds,
          };
        }
      }
    }

    // Update long run progression state based on the scheduled long run
    const longRunSession = runningSessions.find(s => s.type === 'long_run');
    if (longRunSession && longRunSession.estimatedDistanceKm) {
      // Update lastNonRecoveryDistanceKm for ALL non-recovery weeks (including limited period)
      // This is used as reference for recovery week reduction (Property 11)
      if (!week.isRecoveryWeek) {
        longRunProgression.lastNonRecoveryDistanceKm = longRunSession.estimatedDistanceKm;
      }
      // Only update lastPreLimitedDistanceKm for non-limited AND non-recovery weeks
      // This is used as reference for limited period reduction and post-limited resumption (Properties 12, 13)
      if (!week.isLimitedPeriod && !week.isRecoveryWeek) {
        longRunProgression.lastPreLimitedDistanceKm = longRunSession.estimatedDistanceKm;
      }
    }

    // Add running sessions to the week so swim scheduling can see them
    week.sessions = [...runningSessions];

    // Schedule swim sessions (passing running sessions as existing for conflict resolution)
    const swimSessions = scheduleSwimSessions(week, config);

    // Add swim sessions to the week so strength scheduling can see all existing sessions
    week.sessions = [...runningSessions, ...swimSessions];

    // Schedule strength sessions (passing running + swim as existing to avoid interval/tempo days)
    const strengthSessions = scheduleStrengthSessions(week, config);

    // Assign all sessions to the week
    week.sessions = [...runningSessions, ...swimSessions, ...strengthSessions];
  }

  // 3. Build and return the complete TrainingPlan
  const now = new Date().toISOString();

  return {
    id: uuidv4(),
    raceDate: config.raceDate,
    startDate: weeks.length > 0 ? weeks[0].startDate : config.startDate,
    weeks,
    createdAt: now,
    lastModifiedAt: now,
    version: 1,
  };
}

/**
 * Distance ladder for interval progression.
 * Each block starts at a specific position on this ladder.
 * Requirements: 2.3, 6.1
 */
export const DISTANCE_LADDER = [600, 800, 1000, 1200, 1600] as const;

/**
 * Block-specific interval starting configurations.
 * Requirements: 2.1, 2.2, 2.7
 */
export const INTERVAL_BLOCK_CONFIG: Record<TrainingBlock, {
  startReps: number;
  startDistanceIndex: number; // index into DISTANCE_LADDER
  paceRange: PaceTarget;
  restSecondsShort: [number, number]; // [min, max] for distances <= 1000m
  restSecondsLong: [number, number];  // [min, max] for distances > 1000m
}> = {
  base: {
    startReps: 8,
    startDistanceIndex: 1, // 800m
    paceRange: { minPaceSecondsPerKm: 218, maxPaceSecondsPerKm: 220 }, // 3:38-3:40
    restSecondsShort: [60, 90],
    restSecondsLong: [90, 120],
  },
  build: {
    startReps: 6,
    startDistanceIndex: 2, // 1000m
    paceRange: { minPaceSecondsPerKm: 215, maxPaceSecondsPerKm: 220 }, // 3:35-3:40
    restSecondsShort: [60, 90],
    restSecondsLong: [90, 120],
  },
  peak: {
    startReps: 8,
    startDistanceIndex: 2, // 1000m
    paceRange: { minPaceSecondsPerKm: 210, maxPaceSecondsPerKm: 222 }, // 3:30-3:42
    restSecondsShort: [60, 90],
    restSecondsLong: [90, 120],
  },
  taper: {
    startReps: 6,
    startDistanceIndex: 1, // 800m
    paceRange: { minPaceSecondsPerKm: 215, maxPaceSecondsPerKm: 225 }, // 3:35-3:45
    restSecondsShort: [60, 90],
    restSecondsLong: [90, 120],
  },
};

/**
 * Tracks the previous interval session's parameters for progressive overload.
 * Used to enforce "one variable at a time" progression within blocks.
 * Requirements: 2.4, 2.8, 6.4
 */
export interface IntervalProgression {
  repetitions: number;
  distanceMeters: number;
  paceSecondsPerKm: number;
  restSeconds: number;
}

/**
 * Block allocation configuration.
 * Divides 18 weeks into: base (4), build (6), peak (5), taper (3).
 */
export interface BlockAllocation {
  block: TrainingBlock;
  weeks: number;
}

/**
 * Allocates the 18-week training plan into periodized blocks.
 * Base: 4 weeks, Build: 6 weeks, Peak: 5 weeks, Taper: 3 weeks.
 * Total: 18 weeks (May 17 Sunday through Sep 19 Saturday, covering race day Sep 19).
 * Recovery weeks are placed every 3rd or 4th week within base, build, and peak blocks.
 */
export function allocateBlocks(): BlockAllocation[] {
  return [
    { block: 'base', weeks: 4 },
    { block: 'build', weeks: 6 },
    { block: 'peak', weeks: 5 },
    { block: 'taper', weeks: 3 },
  ];
}

/**
 * Determines which weeks within the plan are recovery weeks.
 * Recovery weeks occur every 3rd or 4th week (specifically at weeks 3, 6, 9, 12, 15).
 * Taper weeks are never recovery weeks (they have their own volume reduction logic).
 */
export function getRecoveryWeeks(totalWeeks: number): Set<number> {
  const recoveryWeeks = new Set<number>();
  // Place recovery weeks at every 3rd week within base and build blocks
  // Week 3 (end of base cycle 1), Week 6 (end of base/build transition),
  // Week 9 (mid-build), Week 12 (end of build), Week 15 (mid-peak)
  // But not in taper (weeks 17-19)
  const taperStart = totalWeeks - 3 + 1; // Week 17

  let weeksSinceRecovery = 0;
  for (let week = 1; week <= totalWeeks; week++) {
    weeksSinceRecovery++;
    if (week >= taperStart) {
      // No recovery weeks during taper
      continue;
    }
    // Place recovery every 3rd week
    if (weeksSinceRecovery >= 3) {
      recoveryWeeks.add(week);
      weeksSinceRecovery = 0;
    }
  }

  return recoveryWeeks;
}

/**
 * Determines if a week overlaps with the limited period.
 */
export function isWeekInLimitedPeriod(
  weekStartDate: string,
  weekEndDate: string,
  limitedPeriod: { start: string; end: string }
): boolean {
  const weekStart = new Date(weekStartDate);
  const weekEnd = new Date(weekEndDate);
  const limitedStart = new Date(limitedPeriod.start);
  const limitedEnd = new Date(limitedPeriod.end);

  // Week overlaps with limited period if week starts before limited ends
  // AND week ends after limited starts
  return weekStart <= limitedEnd && weekEnd >= limitedStart;
}

/**
 * Adds days to a date string and returns ISO date string (YYYY-MM-DD).
 */
function addDays(dateStr: string, days: number): string {
  const date = new Date(dateStr + 'T00:00:00');
  date.setDate(date.getDate() + days);
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/**
 * Gets the Sunday of the week containing the given date.
 * If the date is already a Sunday, returns that date.
 */
function getSunday(dateStr: string): string {
  const date = new Date(dateStr + 'T00:00:00');
  const day = date.getDay(); // 0=Sun, 1=Mon, ..., 6=Sat
  date.setDate(date.getDate() - day);
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/**
 * Creates WeekPlan objects for the entire training plan.
 * Each week starts on Sunday and ends on Saturday.
 */
export function createWeekPlans(config: PlanConfig): WeekPlan[] {
  const blocks = allocateBlocks();
  const totalWeeks = blocks.reduce((sum, b) => sum + b.weeks, 0);
  const recoveryWeeks = getRecoveryWeeks(totalWeeks);

  // Start date is the Sunday of the week containing the plan start date.
  const firstSunday = getSunday(config.startDate);

  const weekPlans: WeekPlan[] = [];
  let currentWeek = 1;

  for (const blockAlloc of blocks) {
    for (let i = 0; i < blockAlloc.weeks; i++) {
      const weekOffset = (currentWeek - 1) * 7;
      const startDate = addDays(firstSunday, weekOffset);
      const endDate = addDays(startDate, 6);

      const isRecovery = recoveryWeeks.has(currentWeek);
      const isLimited = isWeekInLimitedPeriod(startDate, endDate, config.limitedPeriod);

      weekPlans.push({
        weekNumber: currentWeek,
        startDate,
        endDate,
        trainingBlock: blockAlloc.block,
        isRecoveryWeek: isRecovery,
        isLimitedPeriod: isLimited,
        targetVolumeKm: 0, // Will be calculated by calculateVolume
        sessions: [],
      });

      currentWeek++;
    }
  }

  // Calculate volumes for all weeks
  const volumes = calculateVolume(weekPlans, config.initialWeeklyVolumeKm);
  for (let i = 0; i < weekPlans.length; i++) {
    weekPlans[i].targetVolumeKm = volumes[i];
  }

  return weekPlans;
}

/**
 * Calculates the target volume for each week based on progressive overload rules:
 * - Initial volume: config.initialWeeklyVolumeKm (default 65km)
 * - Hard cap: 95km maximum for any week
 * - Peak block target: 80-95km for non-recovery, non-limited peak weeks
 * - Standard weeks: max 10% increase relative to most recent non-recovery, non-limited week
 * - Recovery weeks: 70-80% of preceding week's volume (midpoint 75%)
 * - Limited period: 50-70% of last non-recovery, non-limited week's volume (midpoint 60%)
 * - Resume from pre-limited volume after limited period ends
 * - Taper: 60-80% of the preceding week's volume (20-40% reduction per week)
 *
 * Requirements: 5.1, 5.2, 5.3, 5.4, 5.5, 5.6
 */
export function calculateVolume(
  weekPlans: WeekPlan[],
  initialVolumeKm: number
): number[] {
  const VOLUME_CAP = 95;
  const volumes: number[] = new Array(weekPlans.length).fill(0);

  // Track the last non-recovery, non-limited volume for progressive overload reference
  let lastNonRecoveryNonLimitedVolume = initialVolumeKm;

  for (let i = 0; i < weekPlans.length; i++) {
    const week = weekPlans[i];

    if (i === 0) {
      // First week starts at initial volume
      if (week.isRecoveryWeek) {
        volumes[i] = Math.min(roundVolume(initialVolumeKm * 0.75), VOLUME_CAP);
      } else if (week.isLimitedPeriod) {
        volumes[i] = Math.min(roundVolume(initialVolumeKm * 0.6), VOLUME_CAP);
      } else {
        volumes[i] = Math.min(initialVolumeKm, VOLUME_CAP);
        lastNonRecoveryNonLimitedVolume = volumes[i];
      }
      continue;
    }

    const precedingVolume = volumes[i - 1];

    if (week.trainingBlock === 'taper') {
      // Taper: reduce by 20-40% relative to preceding week
      // Use 30% reduction (middle of 20-40% range) => 70% of preceding
      volumes[i] = roundVolume(precedingVolume * 0.7);
    } else if (week.isLimitedPeriod && week.isRecoveryWeek) {
      // Both limited period and recovery: use the lower of the two volumes
      const limitedVolume = roundVolume(lastNonRecoveryNonLimitedVolume * 0.68);
      const recoveryVolume = roundVolume(precedingVolume * 0.75);
      volumes[i] = Math.min(limitedVolume, recoveryVolume);
    } else if (week.isLimitedPeriod) {
      // Limited period: 50-70% of last non-recovery, non-limited week's volume
      // Use 68% (upper portion of range)
      volumes[i] = roundVolume(lastNonRecoveryNonLimitedVolume * 0.68);
    } else if (week.isRecoveryWeek) {
      // Recovery: 70-80% of preceding week's volume
      // Use 75% (middle of range)
      volumes[i] = roundVolume(precedingVolume * 0.75);
    } else if (week.trainingBlock === 'peak') {
      // Peak block standard weeks: target 80-95km
      // Use Math.max(lastNonRecoveryNonLimitedVolume * 1.08, 80) to ensure minimum 80km
      const targetVolume = Math.max(lastNonRecoveryNonLimitedVolume * 1.08, 80);
      volumes[i] = roundVolume(targetVolume);
      lastNonRecoveryNonLimitedVolume = volumes[i];
    } else {
      // Standard progressive week: increase by up to 10% from last non-recovery, non-limited volume
      // Apply 8% increase (conservative, within 10% max)
      const targetVolume = lastNonRecoveryNonLimitedVolume * 1.08;
      volumes[i] = roundVolume(targetVolume);
      lastNonRecoveryNonLimitedVolume = volumes[i];
    }

    // Enforce hard cap at 95km for all weeks
    volumes[i] = Math.min(volumes[i], VOLUME_CAP);

    // Update lastNonRecoveryNonLimitedVolume tracking
    // Only update when the week is a standard (non-recovery, non-limited, non-taper) week
    if (!week.isLimitedPeriod && !week.isRecoveryWeek && week.trainingBlock !== 'taper') {
      lastNonRecoveryNonLimitedVolume = volumes[i];
    }
  }

  return volumes;
}

/**
 * Rounds volume to 1 decimal place.
 */
function roundVolume(volume: number): number {
  return Math.round(volume * 10) / 10;
}


// === Running Session Scheduling ===

/**
 * Pace target ranges per session type (in seconds per km).
 */
const PACE_TARGETS: Record<string, PaceTarget> = {
  easy_run: { minPaceSecondsPerKm: 270, maxPaceSecondsPerKm: 300 },
  recovery_run: { minPaceSecondsPerKm: 270, maxPaceSecondsPerKm: 300 },
  interval: { minPaceSecondsPerKm: 210, maxPaceSecondsPerKm: 230 },
  tempo: { minPaceSecondsPerKm: 235, maxPaceSecondsPerKm: 250 },
  threshold: { minPaceSecondsPerKm: 235, maxPaceSecondsPerKm: 250 },
  long_run: { minPaceSecondsPerKm: 280, maxPaceSecondsPerKm: 310 },
};

/**
 * Tempo pace target: 3:55-4:00 min/km (goal race pace).
 * Requirements: 1.1, 3.1
 */
export const TEMPO_PACE: PaceTarget = { minPaceSecondsPerKm: 235, maxPaceSecondsPerKm: 240 };

/**
 * Threshold pace target: 3:48-3:55 min/km (slightly faster than race pace).
 * Requirements: 3.2
 */
export const THRESHOLD_PACE: PaceTarget = { minPaceSecondsPerKm: 228, maxPaceSecondsPerKm: 235 };

/**
 * Tempo distance progression per block (in km).
 * Each block has a start and end distance for continuous tempo/threshold efforts.
 * Requirements: 3.3, 3.4, 3.5
 */
export const TEMPO_BLOCK_DISTANCE: Record<TrainingBlock, { start: number; end: number }> = {
  base: { start: 8, end: 10 },
  build: { start: 10, end: 12 },
  peak: { start: 10, end: 12 },
  taper: { start: 6, end: 8 },
};

/**
 * Easy run distance (km) by context.
 * Standard: minimum 14km in standard training weeks.
 * Recovery/limited: 10-12km range.
 * Taper: 10-14km range.
 * Requirements: 1.1, 1.2, 1.3, 1.5
 */
export const EASY_RUN_DISTANCE = {
  standard: 14.0,
  recovery: { min: 10.0, max: 12.0 },
  limited: { min: 10.0, max: 12.0 },
  taper: { min: 10.0, max: 14.0 },
} as const;

/**
 * Easy pace midpoint for duration calculation: (270 + 300) / 2 = 285 s/km.
 * Used to convert distance targets to duration.
 * Requirements: 1.1, 1.4
 */
export const EASY_PACE_MIDPOINT = 285;

/**
 * Calculates the easy run duration in minutes based on the week context.
 * - Standard weeks (not recovery, not limited, not taper): minimum 67 minutes (14km at 285s/km)
 * - Recovery weeks: ~53 minutes (11km midpoint of 10-12km range at 285s/km)
 * - Limited period: ~53 minutes (same as recovery)
 * - Taper weeks: ~57 minutes (12km midpoint of 10-14km range at 285s/km)
 *
 * Duration formula: distanceKm * EASY_PACE_MIDPOINT / 60 (distance × pace = seconds, then to minutes)
 * Requirements: 1.1, 1.2, 1.3, 1.4, 1.5, 6.2
 */
export function calculateEasyRunDuration(
  trainingBlock: TrainingBlock,
  isRecoveryWeek: boolean,
  isLimitedPeriod: boolean
): number {
  if (isRecoveryWeek) {
    // Recovery weeks: 10-12km range, use midpoint (11km)
    const midpointDistanceKm = (EASY_RUN_DISTANCE.recovery.min + EASY_RUN_DISTANCE.recovery.max) / 2;
    return Math.ceil(midpointDistanceKm * EASY_PACE_MIDPOINT / 60);
  }

  if (isLimitedPeriod) {
    // Limited period: 10-12km range, use midpoint (11km)
    const midpointDistanceKm = (EASY_RUN_DISTANCE.limited.min + EASY_RUN_DISTANCE.limited.max) / 2;
    return Math.ceil(midpointDistanceKm * EASY_PACE_MIDPOINT / 60);
  }

  if (trainingBlock === 'taper') {
    // Taper: 10-14km range, use midpoint (12km)
    const midpointDistanceKm = (EASY_RUN_DISTANCE.taper.min + EASY_RUN_DISTANCE.taper.max) / 2;
    return Math.ceil(midpointDistanceKm * EASY_PACE_MIDPOINT / 60);
  }

  // Standard weeks: minimum 14km
  // 14.0km * 285 s/km = 3990 seconds = 66.5 minutes → ceil to 67
  return Math.ceil(EASY_RUN_DISTANCE.standard * EASY_PACE_MIDPOINT / 60);
}

/**
 * Gets the ISO date string for a specific day offset within a week.
 * dayIndex: 0=Sunday, 1=Monday, ..., 6=Saturday
 */
function getDateForDay(weekStartDate: string, dayIndex: number): string {
  return addDays(weekStartDate, dayIndex);
}

/**
 * Calculates the long run duration for a given week number.
 * Starts at 90 minutes, increases by up to 10 minutes per week, caps at 120 minutes.
 * Recovery weeks use reduced duration (75% of what it would be).
 * @deprecated Use calculateLongRunDistance() for distance-based progression.
 */
export function calculateLongRunDuration(weekNumber: number, isRecoveryWeek: boolean): number {
  // Progressive increase: start at 90, add ~5 min per week (conservative), cap at 120
  const baseDuration = 90;
  const maxDuration = 120;
  const incrementPerWeek = 5; // Conservative increment to reach 120 over many weeks

  let duration = Math.min(baseDuration + (weekNumber - 1) * incrementPerWeek, maxDuration);

  if (isRecoveryWeek) {
    duration = Math.round(duration * 0.75);
  }

  return duration;
}

/**
 * Calculates the long run distance for a given week based on progressive overload.
 * Uses distance-based progression starting at 18km, incrementing 1-2km per standard week,
 * capping at 30km. Recovery, limited, and taper weeks apply reductions.
 *
 * Requirements: 4.1, 4.2, 4.3, 4.4, 4.5, 4.6, 4.7, 4.8, 6.3
 *
 * @param weekNumber - The week number (1-indexed)
 * @param trainingBlock - The current training block (base, build, peak, taper)
 * @param isRecoveryWeek - Whether this is a recovery week
 * @param isLimitedPeriod - Whether this week is in the limited period
 * @param previousLongRunDistanceKm - The previous week's long run distance (0 if first week)
 * @returns The long run distance in km
 */
export function calculateLongRunDistance(
  weekNumber: number,
  trainingBlock: TrainingBlock,
  isRecoveryWeek: boolean,
  isLimitedPeriod: boolean,
  previousLongRunDistanceKm: number
): number {
  // First week with no previous distance: start at 18km
  if (weekNumber === 1 && previousLongRunDistanceKm <= 0) {
    return LONG_RUN_CONFIG.startDistanceKm;
  }

  // Use previous distance or start distance as the reference
  const referenceDistance = previousLongRunDistanceKm > 0
    ? previousLongRunDistanceKm
    : LONG_RUN_CONFIG.startDistanceKm;

  // Recovery week: reduce to 75% (midpoint of 70-80%)
  if (isRecoveryWeek) {
    return Math.round(referenceDistance * 0.75 * 10) / 10;
  }

  // Limited period: reduce to 68% (within 50-70% range, chosen to ensure recovery weeks
  // in limited period also satisfy the 50-70% constraint when recovery reduction is applied:
  // 75% of 68% = 51% which is above the 50% minimum)
  if (isLimitedPeriod) {
    return Math.round(referenceDistance * 0.68 * 10) / 10;
  }

  // Taper: reduce to 75% (midpoint of 70-80%)
  if (trainingBlock === 'taper') {
    return Math.round(referenceDistance * 0.75 * 10) / 10;
  }

  // First non-special week with no previous distance: return start distance
  if (previousLongRunDistanceKm <= 0) {
    return LONG_RUN_CONFIG.startDistanceKm;
  }

  // Standard progression: add 2km (midpoint of 1-2km increment), cap at 30km
  const newDistance = previousLongRunDistanceKm + 2;
  return Math.min(Math.round(newDistance * 10) / 10, LONG_RUN_CONFIG.maxDistanceKm);
}

/**
 * Generates interval steps for an interval session using block-aware progression.
 * Uses INTERVAL_BLOCK_CONFIG to determine starting parameters per block.
 * Implements one-variable-at-a-time progression: advance reps OR distance OR pace per session.
 * Repetitions: 6-12, distances from DISTANCE_LADDER only, rest: 60-120s.
 *
 * Cross-block transitions (Requirements 2.5, 2.6):
 * - Build block first session must have total volume (reps × distance) at least 10% greater
 *   than the last base block session.
 * - Peak block sessions must have pace targets at or faster than 3:42/km (maxPaceSecondsPerKm <= 222)
 *   and total volume >= highest build block interval volume.
 * - Build block uses pace 3:35-3:40 for ≤1000m and 3:40-3:45 for ≥1200m.
 *
 * Requirements: 2.1, 2.2, 2.3, 2.4, 2.5, 2.6, 2.8, 6.1, 6.4
 */
export function generateIntervalSteps(
  weekNumber: number,
  trainingBlock: TrainingBlock,
  weekIndexInBlock: number,
  previousInterval?: IntervalProgression
): IntervalStep[] {
  const blockConfig = INTERVAL_BLOCK_CONFIG[trainingBlock];

  let reps: number;
  let distanceIndex: number;
  let paceSecondsPerKm: number;

  if (!previousInterval) {
    // First interval session in this block: use block's starting config
    reps = blockConfig.startReps;
    distanceIndex = blockConfig.startDistanceIndex;
    paceSecondsPerKm = blockConfig.paceRange.maxPaceSecondsPerKm;
  } else {
    // Check if this is a cross-block transition (first session of a new block with previous from prior block)
    const isCrossBlockTransition = weekIndexInBlock === 0;

    if (isCrossBlockTransition && (trainingBlock === 'build' || trainingBlock === 'peak')) {
      // Cross-block volume enforcement
      const previousVolume = previousInterval.repetitions * previousInterval.distanceMeters;

      if (trainingBlock === 'build') {
        // Build block first session must have volume >= 1.1 * last base block session volume
        const minimumVolume = Math.ceil(previousVolume * 1.1);

        // Start with block's starting config
        reps = blockConfig.startReps;
        distanceIndex = blockConfig.startDistanceIndex;
        paceSecondsPerKm = blockConfig.paceRange.maxPaceSecondsPerKm;

        // Check if starting config meets the 10% volume increase requirement
        let currentVolume = reps * DISTANCE_LADDER[distanceIndex];

        // If not meeting minimum, increase reps first, then distance
        while (currentVolume < minimumVolume && reps < 12) {
          reps++;
          currentVolume = reps * DISTANCE_LADDER[distanceIndex];
        }

        // If still not enough, try advancing distance
        while (currentVolume < minimumVolume && distanceIndex < DISTANCE_LADDER.length - 1) {
          distanceIndex++;
          // Reset reps to block starting reps for new distance
          reps = Math.max(blockConfig.startReps, 6);
          currentVolume = reps * DISTANCE_LADDER[distanceIndex];
          // Try increasing reps again at new distance
          while (currentVolume < minimumVolume && reps < 12) {
            reps++;
            currentVolume = reps * DISTANCE_LADDER[distanceIndex];
          }
        }
      } else {
        // Peak block: volume >= highest build block interval volume
        // The highest build block volume is approximated by the previous interval's volume
        // (since previousInterval represents the last build block session which should be the highest)
        const minimumVolume = previousVolume;

        // Start with peak block's starting config
        reps = blockConfig.startReps;
        distanceIndex = blockConfig.startDistanceIndex;
        paceSecondsPerKm = blockConfig.paceRange.maxPaceSecondsPerKm;

        // Ensure volume meets or exceeds highest build block volume
        let currentVolume = reps * DISTANCE_LADDER[distanceIndex];

        while (currentVolume < minimumVolume && reps < 12) {
          reps++;
          currentVolume = reps * DISTANCE_LADDER[distanceIndex];
        }

        while (currentVolume < minimumVolume && distanceIndex < DISTANCE_LADDER.length - 1) {
          distanceIndex++;
          reps = Math.max(blockConfig.startReps, 6);
          currentVolume = reps * DISTANCE_LADDER[distanceIndex];
          while (currentVolume < minimumVolume && reps < 12) {
            reps++;
            currentVolume = reps * DISTANCE_LADDER[distanceIndex];
          }
        }
      }
    } else {
      // Within-block progressive overload: advance exactly ONE variable from previous session
      reps = previousInterval.repetitions;
      const prevDistIndex = DISTANCE_LADDER.indexOf(previousInterval.distanceMeters as typeof DISTANCE_LADDER[number]);
      distanceIndex = prevDistIndex >= 0 ? prevDistIndex : blockConfig.startDistanceIndex;
      paceSecondsPerKm = previousInterval.paceSecondsPerKm;

      // Try advancing in priority order: reps → distance → pace
      let advanced = false;

      // 1. Try adding 1-2 reps (if under 12)
      if (!advanced && reps < 12) {
        const increment = reps <= 10 ? 2 : 1; // Add 2 if room, else 1
        const newReps = Math.min(reps + increment, 12);
        if (newReps > reps) {
          reps = newReps;
          advanced = true;
        }
      }

      // 2. Try advancing distance by one step on the ladder
      if (!advanced && distanceIndex < DISTANCE_LADDER.length - 1) {
        distanceIndex = distanceIndex + 1;
        // Keep reps the same when advancing distance - only one variable changes at a time
        advanced = true;
      }

      // 3. Try reducing pace (making it faster) by 2 s/km
      if (!advanced && paceSecondsPerKm > blockConfig.paceRange.minPaceSecondsPerKm) {
        paceSecondsPerKm = Math.max(
          paceSecondsPerKm - 2,
          blockConfig.paceRange.minPaceSecondsPerKm
        );
        advanced = true;
      }

      // If nothing could advance, hold at current level (already at max for block)
    }
  }

  // Clamp reps to valid range [6, 12]
  reps = Math.max(6, Math.min(12, reps));

  // Clamp distance index to valid range
  distanceIndex = Math.max(0, Math.min(DISTANCE_LADDER.length - 1, distanceIndex));

  const distance = DISTANCE_LADDER[distanceIndex];

  // Determine rest duration based on distance
  const restRange = distance <= 1000
    ? blockConfig.restSecondsShort
    : blockConfig.restSecondsLong;
  // Use the midpoint of the rest range
  const restSeconds = Math.round((restRange[0] + restRange[1]) / 2);

  // Build pace target for this session
  // For build block with distances >= 1200m, use pace range 3:40-3:45 (220-225 s/km)
  // Requirements: 2.5 - build block pace targets between 3:35-3:40 for ≤1000m, 3:40-3:45 for ≥1200m
  let effectivePaceRange = blockConfig.paceRange;
  if (trainingBlock === 'build' && distance >= 1200) {
    effectivePaceRange = { minPaceSecondsPerKm: 220, maxPaceSecondsPerKm: 225 };
    // Adjust paceSecondsPerKm to be within the longer-distance pace range
    paceSecondsPerKm = Math.max(paceSecondsPerKm, effectivePaceRange.minPaceSecondsPerKm);
    paceSecondsPerKm = Math.min(paceSecondsPerKm, effectivePaceRange.maxPaceSecondsPerKm);
  }

  // For peak block, enforce maxPaceSecondsPerKm <= 222 (at or faster than 3:42/km)
  // This is already handled by INTERVAL_BLOCK_CONFIG.peak.paceRange.maxPaceSecondsPerKm = 222
  // but we enforce it explicitly here for safety
  if (trainingBlock === 'peak') {
    paceSecondsPerKm = Math.min(paceSecondsPerKm, 222);
  }

  const paceTarget: PaceTarget = {
    minPaceSecondsPerKm: Math.max(effectivePaceRange.minPaceSecondsPerKm, paceSecondsPerKm - 2),
    maxPaceSecondsPerKm: paceSecondsPerKm,
  };

  const steps: IntervalStep[] = [];

  // Work step
  steps.push({
    type: 'work',
    distanceMeters: distance,
    paceTarget,
    repetitions: reps,
  });

  // Rest step
  steps.push({
    type: 'rest',
    durationSeconds: restSeconds,
  });

  return steps;
}

/**
 * Calculates the duration of an interval session based on its steps.
 * Includes warm-up (10 min), work intervals, rest intervals, and cool-down (10 min).
 */
function calculateIntervalDuration(steps: IntervalStep[]): number {
  const warmupCooldown = 20; // 10 min warmup + 10 min cooldown
  const workStep = steps.find(s => s.type === 'work');
  const restStep = steps.find(s => s.type === 'rest');

  if (!workStep || !restStep) return warmupCooldown;

  const reps = workStep.repetitions || 1;
  const distance = workStep.distanceMeters || 800;
  const pace = workStep.paceTarget
    ? (workStep.paceTarget.minPaceSecondsPerKm + workStep.paceTarget.maxPaceSecondsPerKm) / 2
    : 220;

  // Time per rep in minutes: (distance / 1000) * pace / 60
  const timePerRep = (distance / 1000) * pace / 60;
  const restPerRep = (restStep.durationSeconds || 90) / 60;

  const totalWorkTime = reps * timePerRep + (reps - 1) * restPerRep;

  return Math.round(warmupCooldown + totalWorkTime);
}

/**
 * Generates a tempo or threshold session with block-specific distance progression
 * and week-parity-based alternation.
 *
 * Distance progresses linearly within each block from TEMPO_BLOCK_DISTANCE[block].start
 * to TEMPO_BLOCK_DISTANCE[block].end based on weekIndexInBlock position.
 *
 * Week parity for alternation: even weekNumber = tempo, odd weekNumber = threshold.
 *
 * Requirements: 3.1, 3.2, 3.3, 3.4, 3.5, 3.6, 6.5
 */
export function generateTempoSession(
  weekNumber: number,
  trainingBlock: TrainingBlock,
  weekIndexInBlock: number,
  nonRecoverySequenceIndex?: number
): { type: 'tempo' | 'threshold'; distanceKm: number; paceTarget: PaceTarget } {
  // Determine session type based on non-recovery sequence index for proper alternation.
  // If nonRecoverySequenceIndex is provided, use it (even = tempo, odd = threshold).
  // This ensures consecutive non-recovery weeks alternate regardless of recovery week gaps.
  // Falls back to weekNumber parity if index not provided (backward compatibility).
  const alternationIndex = nonRecoverySequenceIndex !== undefined ? nonRecoverySequenceIndex : weekNumber;
  const type: 'tempo' | 'threshold' = alternationIndex % 2 === 0 ? 'tempo' : 'threshold';

  // Get block-specific distance range
  const blockDistance = TEMPO_BLOCK_DISTANCE[trainingBlock];

  // Calculate the number of weeks in this block for linear interpolation
  const blocks = allocateBlocks();
  let blockWeeks = 0;
  for (const blockAlloc of blocks) {
    if (blockAlloc.block === trainingBlock) {
      blockWeeks = blockAlloc.weeks;
      break;
    }
  }

  // Linear interpolation of distance within the block
  // weekIndexInBlock is 0-based, so progress = weekIndexInBlock / (blockWeeks - 1)
  // For single-week blocks, use the start distance
  let distanceKm: number;
  if (blockWeeks <= 1) {
    distanceKm = blockDistance.start;
  } else {
    const progress = weekIndexInBlock / (blockWeeks - 1);
    distanceKm = blockDistance.start + progress * (blockDistance.end - blockDistance.start);
    // Round to 1 decimal place
    distanceKm = Math.round(distanceKm * 10) / 10;
  }

  // Apply pace target based on session type
  const paceTarget: PaceTarget = type === 'tempo' ? TEMPO_PACE : THRESHOLD_PACE;

  return { type, distanceKm, paceTarget };
}

/**
 * Creates a running session with the given parameters.
 */
function createRunningSession(params: {
  type: SessionType;
  title: string;
  durationMinutes: number;
  scheduledDate: string;
  weekNumber: number;
  trainingBlock: TrainingBlock;
  paceTarget?: PaceTarget;
  steps?: IntervalStep[];
  strides?: { count: number; distanceMeters: number };
  description?: string;
  estimatedDistanceKm?: number;
}): Session {
  let estimatedDistanceKm = params.estimatedDistanceKm;

  if (estimatedDistanceKm === undefined) {
    const avgPace = params.paceTarget
      ? (params.paceTarget.minPaceSecondsPerKm + params.paceTarget.maxPaceSecondsPerKm) / 2
      : undefined;

    estimatedDistanceKm = avgPace
      ? Math.round(((params.durationMinutes * 60) / avgPace) * 10) / 10
      : undefined;
  }

  return {
    id: uuidv4(),
    type: params.type,
    title: params.title,
    description: params.description,
    durationMinutes: params.durationMinutes,
    estimatedDistanceKm,
    paceTarget: params.paceTarget,
    steps: params.steps,
    strides: params.strides,
    isCompleted: false,
    originalDate: params.scheduledDate,
    scheduledDate: params.scheduledDate,
    weekNumber: params.weekNumber,
    trainingBlock: params.trainingBlock,
  };
}

/**
 * Schedules 6 running sessions per week, avoiding Tuesdays.
 *
 * Standard week distribution:
 * - 1 long run (Sunday)
 * - 1 interval session (Wednesday)
 * - 1 tempo/threshold session (Friday)
 * - 3+ easy/recovery runs (Mon, Thu, Sat)
 *
 * Recovery week distribution:
 * - 1 long run (reduced duration, Sunday)
 * - 5 easy/recovery runs (no intervals or tempo)
 * - Volume reduced 20-30%
 *
 * Strides: 4-8 strides of 80-100m on at least 2 easy runs per week.
 */
export function scheduleRunningSessions(weekPlan: WeekPlan, config: PlanConfig, longRunProgression?: LongRunProgression, nonRecoverySequenceIndex?: number, precedingWeek?: WeekPlan, previousInterval?: IntervalProgression): Session[] {
  const { weekNumber, startDate, trainingBlock, isRecoveryWeek } = weekPlan;

  if (isRecoveryWeek) {
    return scheduleRecoveryWeekSessions(weekPlan, config, longRunProgression, precedingWeek);
  }

  const sessions: Session[] = [];

  // Standard week: assign session types to days
  // Day assignments (dayIndex): Sun=0, Mon=1, Wed=3, Thu=4, Fri=5, Sat=6
  // Long run: Sunday (0)
  // Interval: Wednesday (3)
  // Tempo: Friday (5)
  // Easy runs: Monday (1), Thursday (4), Saturday (6)

  // Long run (Sunday)
  // During limited period, use lastPreLimitedDistanceKm as reference for reduction (Property 13)
  // After limited period ends, use lastPreLimitedDistanceKm to resume progression (Property 12, 13)
  // For standard weeks before/outside limited period, use lastNonRecoveryDistanceKm
  let previousLongRunDistanceKm: number;
  if (weekPlan.isLimitedPeriod) {
    // During limited period: reference is the pre-limited distance for 50-70% reduction
    previousLongRunDistanceKm = longRunProgression?.lastPreLimitedDistanceKm ?? 0;
  } else if (longRunProgression && longRunProgression.lastPreLimitedDistanceKm > 0 &&
             longRunProgression.lastNonRecoveryDistanceKm < longRunProgression.lastPreLimitedDistanceKm) {
    // After limited period: lastNonRecoveryDistanceKm holds the reduced limited-period distance
    // Resume from lastPreLimitedDistanceKm instead
    previousLongRunDistanceKm = longRunProgression.lastPreLimitedDistanceKm;
  } else {
    previousLongRunDistanceKm = longRunProgression?.lastNonRecoveryDistanceKm ?? 0;
  }
  const longRunDistanceKm = calculateLongRunDistance(
    weekNumber,
    trainingBlock,
    false,
    weekPlan.isLimitedPeriod,
    previousLongRunDistanceKm
  );
  // Calculate duration from distance using long run pace midpoint (295 s/km)
  const longRunPaceMidpoint = (PACE_TARGETS.long_run.minPaceSecondsPerKm + PACE_TARGETS.long_run.maxPaceSecondsPerKm) / 2;
  const longRunDuration = Math.round((longRunDistanceKm * longRunPaceMidpoint) / 60);
  sessions.push(createRunningSession({
    type: 'long_run',
    title: `Long Run - Week ${weekNumber}`,
    durationMinutes: longRunDuration,
    scheduledDate: getDateForDay(startDate, 0),
    weekNumber,
    trainingBlock,
    paceTarget: PACE_TARGETS.long_run,
    description: `Long run at easy pace. Distance: ${longRunDistanceKm} km.`,
  }));

  // Interval session (Wednesday)
  // Compute weekIndexInBlock for block-aware progression
  const blocks = allocateBlocks();
  let weekIndexInBlock = 0;
  let cumulativeWeeks = 0;
  for (const blockAlloc of blocks) {
    if (weekNumber <= cumulativeWeeks + blockAlloc.weeks) {
      weekIndexInBlock = weekNumber - cumulativeWeeks - 1;
      break;
    }
    cumulativeWeeks += blockAlloc.weeks;
  }

  const intervalSteps = generateIntervalSteps(weekNumber, trainingBlock, weekIndexInBlock, previousInterval);
  const intervalDuration = calculateIntervalDuration(intervalSteps);
  sessions.push(createRunningSession({
    type: 'interval',
    title: `Intervals - Week ${weekNumber}`,
    durationMinutes: intervalDuration,
    scheduledDate: getDateForDay(startDate, 3),
    weekNumber,
    trainingBlock,
    paceTarget: intervalSteps[0].paceTarget || PACE_TARGETS.interval,
    steps: intervalSteps,
    description: `${intervalSteps[0].repetitions}x${intervalSteps[0].distanceMeters}m intervals with ${intervalSteps[1].durationSeconds}s rest.`,
  }));

  // Tempo/threshold session (Friday)
  const tempoResult = generateTempoSession(weekNumber, trainingBlock, weekIndexInBlock, nonRecoverySequenceIndex);
  // Calculate duration from distance and pace: time_seconds = distanceKm * paceSecondsPerKm, then to minutes
  const tempoAvgPace = (tempoResult.paceTarget.minPaceSecondsPerKm + tempoResult.paceTarget.maxPaceSecondsPerKm) / 2;
  const tempoEffortMinutes = Math.round((tempoResult.distanceKm * tempoAvgPace / 60) * 10) / 10;
  const tempoDuration = Math.round(tempoEffortMinutes + 20); // Add 10 min warmup + 10 min cooldown
  sessions.push(createRunningSession({
    type: tempoResult.type,
    title: tempoResult.type === 'tempo' ? `Tempo Run - Week ${weekNumber}` : `Threshold Run - Week ${weekNumber}`,
    durationMinutes: tempoDuration,
    scheduledDate: getDateForDay(startDate, 5),
    weekNumber,
    trainingBlock,
    paceTarget: tempoResult.paceTarget,
    estimatedDistanceKm: tempoResult.distanceKm,
    description: `${tempoResult.type === 'tempo' ? 'Tempo' : 'Threshold'} run: ${tempoResult.distanceKm} km continuous effort at ${tempoResult.type === 'tempo' ? 'race' : 'threshold'} pace.`,
  }));

  // Easy runs (Monday, Thursday, Saturday)
  const easyRunDays = [1, 4, 6]; // Mon, Thu, Sat
  const easyRunDuration = calculateEasyRunDuration(trainingBlock, isRecoveryWeek, weekPlan.isLimitedPeriod);

  for (let i = 0; i < easyRunDays.length; i++) {
    const dayIndex = easyRunDays[i];
    const scheduledDate = getDateForDay(startDate, dayIndex);

    // Add strides to at least 2 easy runs per week (first two)
    const includeStrides = i < 2;
    const strideCount = includeStrides ? Math.min(4 + Math.floor((weekNumber - 1) * 4 / 18), 8) : 0;
    const strideDistance = includeStrides ? Math.min(80 + Math.floor((weekNumber - 1) * 20 / 18), 100) : 0;

    sessions.push(createRunningSession({
      type: 'easy_run',
      title: includeStrides ? `Easy Run + Strides - Week ${weekNumber}` : `Easy Run - Week ${weekNumber}`,
      durationMinutes: easyRunDuration,
      scheduledDate,
      weekNumber,
      trainingBlock,
      paceTarget: PACE_TARGETS.easy_run,
      strides: includeStrides ? { count: strideCount, distanceMeters: strideDistance } : undefined,
      description: includeStrides
        ? `Easy run with ${strideCount}x${strideDistance}m strides.`
        : 'Easy recovery-paced run.',
    }));
  }

  return sessions;
}

/**
 * Schedules running sessions for a recovery week.
 * Replaces intervals and tempo with easy runs, reduces volume 20-30%.
 * If the preceding week was in the peak block and was NOT a recovery week,
 * adds a recovery_run session (< 10km at very easy pace).
 *
 * Requirements: 7.1, 7.2, 7.3, 7.4, 7.5
 */
function scheduleRecoveryWeekSessions(weekPlan: WeekPlan, _config: PlanConfig, longRunProgression?: LongRunProgression, precedingWeek?: WeekPlan): Session[] {
  const { weekNumber, startDate, trainingBlock } = weekPlan;
  const sessions: Session[] = [];

  // Long run at reduced distance (Sunday)
  const previousLongRunDistanceKm = longRunProgression?.lastNonRecoveryDistanceKm ?? 0;
  const longRunDistanceKm = calculateLongRunDistance(
    weekNumber,
    trainingBlock,
    true,
    weekPlan.isLimitedPeriod,
    previousLongRunDistanceKm
  );
  // Calculate duration from distance using long run pace midpoint (295 s/km)
  const longRunPaceMidpoint = (PACE_TARGETS.long_run.minPaceSecondsPerKm + PACE_TARGETS.long_run.maxPaceSecondsPerKm) / 2;
  const longRunDuration = Math.round((longRunDistanceKm * longRunPaceMidpoint) / 60);
  sessions.push(createRunningSession({
    type: 'long_run',
    title: `Long Run (Recovery) - Week ${weekNumber}`,
    durationMinutes: longRunDuration,
    scheduledDate: getDateForDay(startDate, 0),
    weekNumber,
    trainingBlock,
    paceTarget: PACE_TARGETS.long_run,
    description: `Recovery week long run. Distance: ${longRunDistanceKm} km.`,
  }));

  // Determine if we need a recovery_run (preceding week was peak block and not a recovery week)
  const needsRecoveryRun = precedingWeek !== undefined
    && precedingWeek.trainingBlock === 'peak'
    && !precedingWeek.isRecoveryWeek;

  // Easy run days: Mon, Wed, Thu, Fri, Sat (5 sessions)
  // If we need a recovery_run, replace one easy run slot with it
  const easyDays = needsRecoveryRun ? [1, 3, 4, 5] : [1, 3, 4, 5, 6]; // Mon, Wed, Thu, Fri (+ Sat if no recovery_run)
  const reducedEasyDuration = calculateEasyRunDuration(trainingBlock, true, weekPlan.isLimitedPeriod);

  for (let i = 0; i < easyDays.length; i++) {
    const dayIndex = easyDays[i];
    const scheduledDate = getDateForDay(startDate, dayIndex);

    // Still include strides on 2 easy runs during recovery weeks
    const includeStrides = i < 2;
    const strideCount = includeStrides ? 4 : 0;
    const strideDistance = includeStrides ? 80 : 0;

    sessions.push(createRunningSession({
      type: 'easy_run',
      title: includeStrides ? `Easy Run + Strides (Recovery) - Week ${weekNumber}` : `Easy Run (Recovery) - Week ${weekNumber}`,
      durationMinutes: reducedEasyDuration,
      scheduledDate,
      weekNumber,
      trainingBlock,
      paceTarget: PACE_TARGETS.easy_run,
      strides: includeStrides ? { count: strideCount, distanceMeters: strideDistance } : undefined,
      description: includeStrides
        ? `Recovery week easy run with ${strideCount}x${strideDistance}m strides.`
        : 'Recovery week easy run.',
    }));
  }

  // Add recovery_run if preceding week was a peak-intensity week
  // Recovery run: ~30 min at very easy pace (310-350 s/km), yielding ~5.5km
  if (needsRecoveryRun) {
    const recoveryRunPace: PaceTarget = { minPaceSecondsPerKm: 310, maxPaceSecondsPerKm: 350 };
    const recoveryRunDuration = 30; // 30 minutes
    // Estimated distance: 30 min * 60 / midpoint_pace(330 s/km) ≈ 5.45 km
    const recoveryRunMidpointPace = (recoveryRunPace.minPaceSecondsPerKm + recoveryRunPace.maxPaceSecondsPerKm) / 2;
    const recoveryRunDistanceKm = Math.round(((recoveryRunDuration * 60) / recoveryRunMidpointPace) * 10) / 10;

    sessions.push(createRunningSession({
      type: 'recovery_run',
      title: `Recovery Run - Week ${weekNumber}`,
      durationMinutes: recoveryRunDuration,
      scheduledDate: getDateForDay(startDate, 6), // Saturday
      weekNumber,
      trainingBlock,
      paceTarget: recoveryRunPace,
      estimatedDistanceKm: recoveryRunDistanceKm,
      description: `Recovery run after peak-intensity week. Very easy pace, ${recoveryRunDistanceKm} km.`,
    }));
  }

  return sessions;
}


// === Swim Session Scheduling ===

/**
 * Schedules 2 swim sessions per week, defaulting to Tuesdays and Thursdays.
 * Each session is 40-50 minutes.
 * If a default day conflicts with a higher-priority session (running),
 * the swim session is rescheduled to the nearest available weekday.
 *
 * Requirements: 8.1, 8.2, 8.3
 */
export function scheduleSwimSessions(weekPlan: WeekPlan, _config: PlanConfig): Session[] {
  const { weekNumber, startDate, trainingBlock, sessions: existingSessions } = weekPlan;

  const sessions: Session[] = [];

  // Default swim days: Tuesday (2) and Thursday (4)
  const defaultSwimDays = [2, 4];

  // Determine duration: 40-50 min, progress slightly over weeks
  const swimDuration = Math.min(40 + Math.floor((weekNumber - 1) * 10 / 18), 50);

  for (let i = 0; i < defaultSwimDays.length; i++) {
    let targetDayIndex = defaultSwimDays[i];
    const targetDate = getDateForDay(startDate, targetDayIndex);

    // Check for conflicts with higher-priority sessions (running sessions)
    const hasConflict = existingSessions.some(
      (s) => s.scheduledDate === targetDate && isHigherPriorityThanSwim(s.type)
    );

    let scheduledDate = targetDate;

    if (hasConflict) {
      // Find nearest available weekday (Mon-Fri = indices 0-4)
      const resolved = findNearestAvailableWeekday(
        targetDayIndex,
        startDate,
        existingSessions,
        sessions,
        isHigherPriorityThanSwim
      );
      scheduledDate = resolved.date;
    }

    sessions.push({
      id: uuidv4(),
      type: 'swim',
      title: `Swim - Week ${weekNumber}`,
      description: `Swim session. Duration: ${swimDuration} min.`,
      durationMinutes: swimDuration,
      isCompleted: false,
      originalDate: scheduledDate,
      scheduledDate,
      weekNumber,
      trainingBlock,
    });
  }

  return sessions;
}

/**
 * Determines if a session type has higher priority than swim sessions.
 * Running sessions are higher priority than swim.
 */
function isHigherPriorityThanSwim(type: SessionType): boolean {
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
 * Finds the nearest available weekday (Mon-Fri) to the target day
 * that doesn't have a conflicting higher-priority session.
 * Searches outward from the target day (alternating before/after).
 */
function findNearestAvailableWeekday(
  targetDayIndex: number,
  weekStartDate: string,
  existingSessions: Session[],
  alreadyScheduled: Session[],
  conflictCheck: (type: SessionType) => boolean
): { date: string; dayIndex: number } {
  // Weekdays: Mon(1), Tue(2), Wed(3), Thu(4), Fri(5)
  const weekdays = [1, 2, 3, 4, 5];

  // Sort weekdays by distance from target, preferring earlier days on tie
  const sortedByDistance = weekdays
    .filter((d) => d !== targetDayIndex)
    .sort((a, b) => {
      const distA = Math.abs(a - targetDayIndex);
      const distB = Math.abs(b - targetDayIndex);
      if (distA !== distB) return distA - distB;
      return a - b; // prefer earlier day on tie
    });

  for (const dayIndex of sortedByDistance) {
    const date = getDateForDay(weekStartDate, dayIndex);

    // Check if this day has a conflicting higher-priority session
    const hasExistingConflict = existingSessions.some(
      (s) => s.scheduledDate === date && conflictCheck(s.type)
    );

    // Check if we already scheduled a swim session on this day
    const hasAlreadyScheduled = alreadyScheduled.some(
      (s) => s.scheduledDate === date
    );

    if (!hasExistingConflict && !hasAlreadyScheduled) {
      return { date, dayIndex };
    }
  }

  // Fallback: if all weekdays are taken, use Saturday (6)
  const saturdayDate = getDateForDay(weekStartDate, 6);
  const satConflict = existingSessions.some(
    (s) => s.scheduledDate === saturdayDate && conflictCheck(s.type)
  );
  if (!satConflict) {
    return { date: saturdayDate, dayIndex: 6 };
  }

  // Last resort: use Sunday (0)
  return { date: getDateForDay(weekStartDate, 0), dayIndex: 0 };
}


// === Strength Session Scheduling ===

/**
 * Schedules 2-3 strength sessions per week (30-45 min each).
 * Strength sessions are NOT placed on days with interval or tempo/threshold runs.
 *
 * Taper: duration reduced to 50-70% of normal (15-31 min).
 * Limited period: frequency reduced to 1-2 sessions per week.
 *
 * Requirements: 9.1, 9.2, 9.4, 9.5
 */
export function scheduleStrengthSessions(weekPlan: WeekPlan, _config: PlanConfig): Session[] {
  const { weekNumber, startDate, trainingBlock, isLimitedPeriod, sessions: existingSessions } = weekPlan;

  const sessions: Session[] = [];

  // Determine number of strength sessions
  let sessionCount: number;
  if (isLimitedPeriod) {
    // Limited period: 1-2 sessions per week (use 2)
    sessionCount = 2;
  } else {
    // Standard: 2-3 sessions per week (use 3 for base/build, 2 for peak/taper)
    sessionCount = trainingBlock === 'base' || trainingBlock === 'build' ? 3 : 2;
  }

  // Determine duration
  let baseDuration: number;
  // Progress from 30 to 45 min over weeks
  baseDuration = Math.min(30 + Math.floor((weekNumber - 1) * 15 / 18), 45);

  // Taper: reduce duration to 50-70% of normal
  if (trainingBlock === 'taper') {
    // Use 60% (middle of 50-70% range)
    baseDuration = Math.round(baseDuration * 0.6);
  }

  // Find available days: days without interval or tempo/threshold runs
  const availableDays = findStrengthAvailableDays(startDate, existingSessions);

  // Schedule strength sessions on available days
  const scheduledCount = Math.min(sessionCount, availableDays.length);

  for (let i = 0; i < scheduledCount; i++) {
    const dayIndex = availableDays[i];
    const scheduledDate = getDateForDay(startDate, dayIndex);

    sessions.push({
      id: uuidv4(),
      type: 'strength',
      title: `Strength - Week ${weekNumber}`,
      description: trainingBlock === 'taper'
        ? `Taper strength session (reduced). Duration: ${baseDuration} min.`
        : `Strength training session. Duration: ${baseDuration} min.`,
      durationMinutes: baseDuration,
      isCompleted: false,
      originalDate: scheduledDate,
      scheduledDate,
      weekNumber,
      trainingBlock,
    });
  }

  return sessions;
}

/**
 * Finds days within a week that are available for strength sessions.
 * Excludes days that have interval or tempo/threshold running sessions.
 * Prefers days that spread out the strength work (Mon, Tue, Thu, Sat).
 */
function findStrengthAvailableDays(
  weekStartDate: string,
  existingSessions: Session[]
): number[] {
  // Preferred strength days (in order of preference): Tue(2), Thu(4), Sat(6), Mon(1)
  const preferredDays = [2, 4, 6, 1];

  const availableDays: number[] = [];

  for (const dayIndex of preferredDays) {
    const date = getDateForDay(weekStartDate, dayIndex);

    // Check if this day has an interval or tempo/threshold session
    const hasConflict = existingSessions.some(
      (s) => s.scheduledDate === date && isIntervalOrTempo(s.type)
    );

    if (!hasConflict) {
      availableDays.push(dayIndex);
    }
  }

  // If we still need more days, check remaining weekdays
  const remainingDays = [3, 5, 0]; // Wed, Fri, Sun
  for (const dayIndex of remainingDays) {
    const date = getDateForDay(weekStartDate, dayIndex);

    const hasConflict = existingSessions.some(
      (s) => s.scheduledDate === date && isIntervalOrTempo(s.type)
    );

    if (!hasConflict) {
      availableDays.push(dayIndex);
    }
  }

  return availableDays;
}

/**
 * Checks if a session type is interval or tempo/threshold.
 */
function isIntervalOrTempo(type: SessionType): boolean {
  return type === 'interval' || type === 'tempo' || type === 'threshold';
}
