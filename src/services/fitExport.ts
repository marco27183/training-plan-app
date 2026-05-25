import { Encoder } from '@garmin/fitsdk';
import type { Session, FitExportService, SessionType } from '../types/index';

/**
 * Session types that support FIT export (running types with structured pace targets).
 */
const EXPORTABLE_TYPES: SessionType[] = ['easy_run', 'long_run', 'interval', 'tempo', 'threshold', 'race'];

/**
 * FIT Export Service implementation.
 * Generates Garmin FIT workout files from training sessions.
 */
export const fitExportService: FitExportService = {
  canExport(session: Session): boolean {
    return EXPORTABLE_TYPES.includes(session.type);
  },

  exportWorkout(session: Session): Uint8Array {
    const encoder = new Encoder();

    // Count workout steps to determine numValidSteps
    const steps = buildWorkoutSteps(session);
    const numValidSteps = steps.length;

    // File ID message (must be first)
    encoder.writeMesg({
      mesgNum: 0,
      type: 'workout',
      manufacturer: 1, // Garmin
      product: 0,
      serialNumber: 0,
      timeCreated: new Date(),
    });

    // Workout message
    encoder.writeMesg({
      mesgNum: 26,
      wktName: session.title,
      sport: 'running',
      numValidSteps,
    });

    // Write all workout step messages
    steps.forEach((step, index) => {
      encoder.writeMesg({
        mesgNum: 27,
        messageIndex: index,
        ...step,
      });
    });

    return encoder.close();
  },

  downloadWorkout(session: Session): void {
    const data = this.exportWorkout(session);
    const blob = new Blob([data.buffer as ArrayBuffer], { type: 'application/octet-stream' });
    const url = URL.createObjectURL(blob);

    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = `${session.title}.fit`;
    anchor.style.display = 'none';
    document.body.appendChild(anchor);
    anchor.click();
    document.body.removeChild(anchor);

    URL.revokeObjectURL(url);
  },
};

/**
 * Build FIT workout step messages for a session.
 * Returns an array of step objects ready to be written as workoutStep messages.
 */
interface WorkoutStepData {
  wktStepName?: string;
  durationType: string;
  durationValue?: number;
  targetType: string;
  customTargetValueLow?: number;
  customTargetValueHigh?: number;
  intensity: string;
}

function buildWorkoutSteps(session: Session): WorkoutStepData[] {
  // If the session has structured steps from CSV import, use the full structure
  if (session.steps && session.steps.length > 0) {
    return buildStructuredSteps(session);
  }

  switch (session.type) {
    case 'interval':
      return buildIntervalSteps(session);
    case 'tempo':
    case 'threshold':
      return buildTempoSteps(session);
    case 'easy_run':
    case 'long_run':
      return buildEasyRunSteps(session);
    default:
      return [];
  }
}

/**
 * Build workout steps from the full structured steps array (from CSV import).
 * Handles warm-up, work intervals with repeat, recovery, and cool-down.
 *
 * FIT workout structure for intervals:
 *   Step 0: Warm-up (distance-based)
 *   Step 1: Work interval (distance-based with pace target)
 *   Step 2: Rest interval (time-based)
 *   Step 3: Repeat step (references step 1, with repetition count)
 *   Step 4: Cool-down (distance-based)
 */
function buildStructuredSteps(session: Session): WorkoutStepData[] {
  const steps: WorkoutStepData[] = [];
  const sessionSteps = session.steps!;

  // Identify warm-up, work, rest, and cool-down steps
  // Convention from parser: first step is warm-up (if WU), last step is cool-down (if CD)
  // Work steps have repetitions > 0, rest steps have type === 'rest'
  let warmUpStep: typeof sessionSteps[0] | undefined;
  let coolDownStep: typeof sessionSteps[0] | undefined;
  let workStep: typeof sessionSteps[0] | undefined;
  let restStep: typeof sessionSteps[0] | undefined;

  // Detect structure: WU is first work step without repetitions and without pace (or with easy pace)
  // CD is last work step without repetitions
  // The main work step has repetitions
  const workSteps = sessionSteps.filter(s => s.type === 'work');
  const restSteps = sessionSteps.filter(s => s.type === 'rest');

  if (workSteps.length >= 3) {
    // Full structure: WU + work + CD
    warmUpStep = workSteps[0];
    coolDownStep = workSteps[workSteps.length - 1];
    // The main work step is the one with repetitions (or the middle one)
    workStep = workSteps.find(s => s.repetitions && s.repetitions > 1) || workSteps[1];
  } else if (workSteps.length === 2) {
    // Could be WU + work or work + CD
    if (workSteps[0].repetitions && workSteps[0].repetitions > 1) {
      workStep = workSteps[0];
      coolDownStep = workSteps[1];
    } else {
      warmUpStep = workSteps[0];
      workStep = workSteps[1];
    }
  } else if (workSteps.length === 1) {
    workStep = workSteps[0];
  }

  restStep = restSteps[0];

  // Build warm-up step
  if (warmUpStep) {
    const wu: WorkoutStepData = {
      wktStepName: 'Warm Up',
      durationType: warmUpStep.distanceMeters ? 'distance' : 'open',
      targetType: 'open',
      intensity: 'warmup',
    };
    if (warmUpStep.distanceMeters) {
      wu.durationValue = warmUpStep.distanceMeters;
    }
    if (warmUpStep.paceTarget) {
      wu.targetType = 'speed';
      wu.customTargetValueLow = Math.round(1000000 / warmUpStep.paceTarget.maxPaceSecondsPerKm);
      wu.customTargetValueHigh = Math.round(1000000 / warmUpStep.paceTarget.minPaceSecondsPerKm);
    }
    steps.push(wu);
  }

  // Build work + rest + repeat for intervals
  if (workStep) {
    const repetitions = workStep.repetitions ?? 1;

    if (repetitions > 1 && restStep) {
      // Interval structure: work step, rest step, then repeat step
      const workFitStep: WorkoutStepData = {
        wktStepName: 'Work',
        durationType: workStep.distanceMeters ? 'distance' : workStep.durationSeconds ? 'time' : 'open',
        targetType: 'speed',
        intensity: 'active',
      };

      if (workStep.distanceMeters) {
        workFitStep.durationValue = workStep.distanceMeters;
      } else if (workStep.durationSeconds) {
        workFitStep.durationValue = workStep.durationSeconds;
      }

      if (workStep.paceTarget) {
        workFitStep.customTargetValueLow = Math.round(1000000 / workStep.paceTarget.maxPaceSecondsPerKm);
        workFitStep.customTargetValueHigh = Math.round(1000000 / workStep.paceTarget.minPaceSecondsPerKm);
      } else if (session.paceTarget) {
        workFitStep.customTargetValueLow = Math.round(1000000 / session.paceTarget.maxPaceSecondsPerKm);
        workFitStep.customTargetValueHigh = Math.round(1000000 / session.paceTarget.minPaceSecondsPerKm);
      }

      const workStepIndex = steps.length;
      steps.push(workFitStep);

      // Rest step
      const restFitStep: WorkoutStepData = {
        wktStepName: 'Rest',
        durationType: restStep.durationSeconds ? 'time' : 'open',
        targetType: 'open',
        intensity: 'rest',
      };
      if (restStep.durationSeconds) {
        restFitStep.durationValue = restStep.durationSeconds;
      }
      steps.push(restFitStep);

      // Repeat step
      const repeatStep: WorkoutStepData = {
        wktStepName: 'Repeat',
        durationType: 'repeatUntilStepsCmplt',
        durationValue: workStepIndex, // Index of first step to repeat back to
        targetType: 'open',
        customTargetValueLow: repetitions,
        intensity: 'active',
      };
      steps.push(repeatStep);
    } else {
      // Single continuous work block (e.g., "8km@3:47/km")
      const workFitStep: WorkoutStepData = {
        wktStepName: session.type === 'threshold' ? 'Threshold' : session.type === 'tempo' ? 'Tempo' : 'Work',
        durationType: workStep.distanceMeters ? 'distance' : workStep.durationSeconds ? 'time' : 'open',
        targetType: 'speed',
        intensity: 'active',
      };

      if (workStep.distanceMeters) {
        workFitStep.durationValue = workStep.distanceMeters;
      } else if (workStep.durationSeconds) {
        workFitStep.durationValue = workStep.durationSeconds;
      }

      if (workStep.paceTarget) {
        workFitStep.customTargetValueLow = Math.round(1000000 / workStep.paceTarget.maxPaceSecondsPerKm);
        workFitStep.customTargetValueHigh = Math.round(1000000 / workStep.paceTarget.minPaceSecondsPerKm);
      } else if (session.paceTarget) {
        workFitStep.customTargetValueLow = Math.round(1000000 / session.paceTarget.maxPaceSecondsPerKm);
        workFitStep.customTargetValueHigh = Math.round(1000000 / session.paceTarget.minPaceSecondsPerKm);
      }

      steps.push(workFitStep);
    }
  }

  // Build cool-down step
  if (coolDownStep) {
    const cd: WorkoutStepData = {
      wktStepName: 'Cool Down',
      durationType: coolDownStep.distanceMeters ? 'distance' : 'open',
      targetType: 'open',
      intensity: 'cooldown',
    };
    if (coolDownStep.distanceMeters) {
      cd.durationValue = coolDownStep.distanceMeters;
    }
    if (coolDownStep.paceTarget) {
      cd.targetType = 'speed';
      cd.customTargetValueLow = Math.round(1000000 / coolDownStep.paceTarget.maxPaceSecondsPerKm);
      cd.customTargetValueHigh = Math.round(1000000 / coolDownStep.paceTarget.minPaceSecondsPerKm);
    }
    steps.push(cd);
  }

  return steps;
}

/**
 * Build interval workout steps.
 * Structure: repeat step wrapping work + rest steps.
 * 
 * FIT repeat step format:
 * - durationType: "repeatUntilStepsCmplt" (6)
 * - durationValue: index of the first step to repeat back to
 * - targetValue (repeatSteps): number of repetitions
 */
function buildIntervalSteps(session: Session): WorkoutStepData[] {
  const steps: WorkoutStepData[] = [];

  if (!session.steps || session.steps.length === 0) {
    // Fallback: single open step if no structured steps
    return buildEasyRunSteps(session);
  }

  // Find the work and rest steps
  const workStep = session.steps.find(s => s.type === 'work');
  const restStep = session.steps.find(s => s.type === 'rest');
  const repetitions = session.steps.find(s => s.repetitions != null)?.repetitions ?? workStep?.repetitions ?? 1;

  // Step 0: Work step
  const workStepData: WorkoutStepData = {
    wktStepName: 'Work',
    durationType: workStep?.distanceMeters ? 'distance' : workStep?.durationSeconds ? 'time' : 'open',
    targetType: 'speed',
    intensity: 'active',
  };

  if (workStep?.distanceMeters) {
    // durationDistance has scale 100, so value in cm / 100 = meters
    // But the encoder applies the scale, so we pass meters directly
    workStepData.durationValue = workStep.distanceMeters;
  } else if (workStep?.durationSeconds) {
    // durationTime has scale 1000, so value in ms / 1000 = seconds
    // But the encoder applies the scale, so we pass seconds directly
    workStepData.durationValue = workStep.durationSeconds;
  }

  if (workStep?.paceTarget) {
    // Speed targets encoded as mm/s: 1000000 / paceSecondsPerKm
    // Low speed = slower pace (maxPaceSecondsPerKm) = low target
    // High speed = faster pace (minPaceSecondsPerKm) = high target
    workStepData.customTargetValueLow = Math.round(1000000 / workStep.paceTarget.maxPaceSecondsPerKm);
    workStepData.customTargetValueHigh = Math.round(1000000 / workStep.paceTarget.minPaceSecondsPerKm);
  } else if (session.paceTarget) {
    workStepData.customTargetValueLow = Math.round(1000000 / session.paceTarget.maxPaceSecondsPerKm);
    workStepData.customTargetValueHigh = Math.round(1000000 / session.paceTarget.minPaceSecondsPerKm);
  }

  steps.push(workStepData);

  // Step 1: Rest step
  const restStepData: WorkoutStepData = {
    wktStepName: 'Rest',
    durationType: restStep?.durationSeconds ? 'time' : 'open',
    targetType: 'open',
    intensity: 'rest',
  };

  if (restStep?.durationSeconds) {
    restStepData.durationValue = restStep.durationSeconds;
  }

  steps.push(restStepData);

  // Step 2: Repeat step (wraps work + rest)
  const repeatStepData: WorkoutStepData = {
    wktStepName: 'Repeat',
    durationType: 'repeatUntilStepsCmplt',
    durationValue: 0, // Index of first step to repeat back to
    targetType: 'open',
    customTargetValueLow: repetitions, // repeatSteps = number of repetitions
    intensity: 'active',
  };

  steps.push(repeatStepData);

  return steps;
}

/**
 * Build tempo/threshold workout steps.
 * Structure: single step with duration target and pace range.
 */
function buildTempoSteps(session: Session): WorkoutStepData[] {
  const step: WorkoutStepData = {
    wktStepName: session.type === 'tempo' ? 'Tempo' : 'Threshold',
    durationType: 'time',
    durationValue: session.durationMinutes * 60, // Convert minutes to seconds
    targetType: 'speed',
    intensity: 'active',
  };

  if (session.paceTarget) {
    // Speed encoded as mm/s: 1000000 / paceSecondsPerKm
    // Low speed = slower pace (maxPaceSecondsPerKm), High speed = faster pace (minPaceSecondsPerKm)
    step.customTargetValueLow = Math.round(1000000 / session.paceTarget.maxPaceSecondsPerKm);
    step.customTargetValueHigh = Math.round(1000000 / session.paceTarget.minPaceSecondsPerKm);
  }

  return [step];
}

/**
 * Build easy run / long run workout steps.
 * Structure: single step with open duration and pace range.
 */
function buildEasyRunSteps(session: Session): WorkoutStepData[] {
  const step: WorkoutStepData = {
    wktStepName: session.type === 'long_run' ? 'Long Run' : 'Easy Run',
    durationType: 'open',
    targetType: session.paceTarget ? 'speed' : 'open',
    intensity: 'active',
  };

  if (session.paceTarget) {
    step.customTargetValueLow = Math.round(1000000 / session.paceTarget.maxPaceSecondsPerKm);
    step.customTargetValueHigh = Math.round(1000000 / session.paceTarget.minPaceSecondsPerKm);
  }

  return [step];
}

export default fitExportService;
