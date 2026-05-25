# Design Document: Training Plan Intensity

## Overview

This feature modifies the existing plan generation engine (`src/services/planGenerator.ts`) to produce a progressive training plan calibrated for an experienced runner targeting a sub-4:00 min/km half marathon. The current generator produces sessions that are too easy — easy runs are only 45 minutes (~9.5km), intervals start at 4x400m, and tempo efforts begin at 15 minutes. This enhancement raises the baseline to match the runner's current fitness (14km easy runs, 10x800m @ 3:40/km intervals, 60-80km/week) and implements proper progressive overload through the base → build → peak → taper periodization.

Key changes to the existing pure function:
- **Easy runs**: Minimum 14km (67 min) in standard weeks, 10-12km in recovery/limited/taper
- **Intervals**: Start at 8x800m @ 3:40/km, progress via distance ladder and rep count per block
- **Tempo/threshold**: From 8km continuous at race pace, building to 12km by peak block
- **Long runs**: Start at 18km, progress 1-2km/week to 28-30km cap
- **Weekly volume**: Baseline 65km, peak 80-95km (up from 60km initial)
- **Progressive overload**: One variable change at a time, block-aware progression

The plan generator remains a pure function with no external dependencies. The existing `PlanConfig`, `Session`, and `WeekPlan` interfaces are unchanged — only the internal generation logic is modified.

## Architecture

### Modification Strategy

The changes are entirely within `planGenerator.ts`. No new files, services, or external dependencies are introduced. The architecture remains:

```mermaid
graph LR
    Config[PlanConfig] --> Generator[generatePlan]
    Generator --> Plan[TrainingPlan]
    
    subgraph "Modified Internal Functions"
        Generator --> Volume[calculateVolume]
        Generator --> Intervals[generateIntervalSteps]
        Generator --> Tempo[calculateTempoDuration]
        Generator --> EasyRun[scheduleRunningSessions]
        Generator --> LongRun[calculateLongRunDuration]
    end
```

### Block-Aware Progression Model

The core architectural change is making session generation **block-aware**. Currently, functions like `generateIntervalSteps(weekNumber)` use a linear progression across all 19 weeks. The new design passes `trainingBlock` and relative position within the block to each session generator, enabling distinct progression curves per block:

```mermaid
graph TD
    subgraph "Base Block (Weeks 1-5)"
        B1[8x800m @ 3:40] --> B2[9x800m @ 3:40] --> B3[Recovery] --> B4[8x1000m @ 3:40] --> B5[10x800m @ 3:40]
    end
    
    subgraph "Build Block (Weeks 6-11)"
        BU1[6x1200m @ 3:40] --> BU2[8x1000m @ 3:35] --> BU3[Recovery] --> BU4[6x1600m @ 3:45] --> BU5[10x1000m @ 3:35]
    end
    
    subgraph "Peak Block (Weeks 12-16)"
        P1[8x1200m @ 3:38] --> P2[12x800m @ 3:35] --> P3[Recovery] --> P4[6x1600m @ 3:40] --> P5[10x1000m @ 3:35]
    end
```

### Design Decisions

1. **Modify in-place vs. new function**: Modifying the existing functions rather than creating parallel ones. The existing function signatures are internal (not exported as public API beyond the module), so changing their behavior is safe.

2. **Block-relative indexing**: Instead of `weekNumber` (1-19) driving progression, each function receives the week's position within its block (0-indexed) and the block type. This enables distinct progression curves per block.

3. **Distance ladder as constant**: The interval distance progression (600m → 800m → 1000m → 1200m → 1600m) is defined as a constant array, with block-specific starting positions.

4. **Tempo/threshold alternation**: Even weeks get tempo sessions, odd weeks get threshold sessions within each block, providing physiological variety.

5. **Volume cap enforcement**: The `calculateVolume` function gains a hard cap at 95km, and the peak block targets 80-95km rather than unbounded growth.

## Components and Interfaces

### Modified Constants

```typescript
/**
 * Distance ladder for interval progression.
 * Each block starts at a specific position on this ladder.
 */
const DISTANCE_LADDER = [600, 800, 1000, 1200, 1600] as const;

/**
 * Block-specific interval starting configurations.
 */
const INTERVAL_BLOCK_CONFIG: Record<TrainingBlock, {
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
 * Tempo/threshold pace targets (updated from existing).
 */
const TEMPO_PACE: PaceTarget = { minPaceSecondsPerKm: 235, maxPaceSecondsPerKm: 240 }; // 3:55-4:00
const THRESHOLD_PACE: PaceTarget = { minPaceSecondsPerKm: 228, maxPaceSecondsPerKm: 235 }; // 3:48-3:55

/**
 * Tempo distance progression per block (in km).
 */
const TEMPO_BLOCK_DISTANCE: Record<TrainingBlock, { start: number; end: number }> = {
  base: { start: 8, end: 10 },
  build: { start: 10, end: 12 },
  peak: { start: 10, end: 12 },
  taper: { start: 6, end: 8 },
};

/**
 * Easy run minimum distance (km) by context.
 */
const EASY_RUN_DISTANCE = {
  standard: 14.0,    // Standard training weeks
  recovery: { min: 10.0, max: 12.0 },  // Recovery weeks
  limited: { min: 10.0, max: 12.0 },   // Limited period
  taper: { min: 10.0, max: 14.0 },     // Taper block
} as const;

/**
 * Easy pace midpoint for duration calculation: (270 + 300) / 2 = 285 s/km
 */
const EASY_PACE_MIDPOINT = 285;

/**
 * Long run configuration.
 */
const LONG_RUN_CONFIG = {
  startDistanceKm: 18,
  maxDistanceKm: 30,
  weeklyIncrementKm: { min: 1, max: 2 },
  recoveryReduction: { min: 0.70, max: 0.80 },
  taperReductionPerWeek: { min: 0.70, max: 0.80 },
  limitedReduction: { min: 0.50, max: 0.70 },
  minimumPeakDistanceKm: 28,
} as const;
```

### Modified Function Signatures

```typescript
/**
 * Updated: Now block-aware with proper starting baseline.
 */
function generateIntervalSteps(
  weekNumber: number,
  trainingBlock: TrainingBlock,
  weekIndexInBlock: number
): IntervalStep[];

/**
 * Updated: Returns distance in km (not just duration).
 * Alternates between tempo and threshold based on week parity.
 */
function generateTempoSession(
  weekNumber: number,
  trainingBlock: TrainingBlock,
  weekIndexInBlock: number
): { type: 'tempo' | 'threshold'; distanceKm: number; paceTarget: PaceTarget };

/**
 * Updated: Distance-based rather than duration-based.
 * Starts at 18km, progresses 1-2km/week, caps at 30km.
 */
function calculateLongRunDistance(
  weekNumber: number,
  trainingBlock: TrainingBlock,
  isRecoveryWeek: boolean,
  isLimitedPeriod: boolean,
  previousLongRunDistanceKm: number
): number;

/**
 * Updated: Minimum 67 minutes for standard weeks (14km at 285s/km pace).
 */
function calculateEasyRunDuration(
  trainingBlock: TrainingBlock,
  isRecoveryWeek: boolean,
  isLimitedPeriod: boolean
): number;

/**
 * Updated: Initial volume 65km, cap at 95km, peak target 80-95km.
 */
function calculateVolume(
  weekPlans: WeekPlan[],
  initialVolumeKm: number
): number[];
```

### Unchanged Interfaces

The following public interfaces remain unchanged:
- `PlanConfig` — the `initialWeeklyVolumeKm` field is updated to 65 in `DEFAULT_CONFIG`
- `Session`, `WeekPlan`, `TrainingPlan` — no structural changes
- `scheduleSwimSessions`, `scheduleStrengthSessions` — unchanged logic
- `createRunningSession` — unchanged, still computes `estimatedDistanceKm` from duration and pace

## Data Models

### Updated DEFAULT_CONFIG

```typescript
export const DEFAULT_CONFIG: PlanConfig = {
  raceDate: '2026-09-19',
  startDate: '2026-05-12',
  racePaceSecondsPerKm: { min: 235, max: 240 }, // 3:55-4:00/km
  runDaysPerWeek: 6,
  restDay: 1, // Tuesday
  swimSessionsPerWeek: 2,
  strengthSessionsPerWeek: 3,
  limitedPeriod: { start: '2026-07-15', end: '2026-08-05' },
  initialWeeklyVolumeKm: 65, // Updated from 60
};
```

### Interval Progression State

To enforce "one variable at a time" progression, the interval generator tracks the previous session's parameters:

```typescript
interface IntervalProgression {
  repetitions: number;
  distanceMeters: number;
  paceSecondsPerKm: number;
  restSeconds: number;
}
```

This is computed sequentially within `scheduleRunningSessions` as it iterates through weeks, passing the previous interval's parameters to the next week's generator. Since `generatePlan` processes weeks in order, this state flows naturally without external storage.

### Long Run Progression State

Similarly, long run distance tracks the previous non-recovery long run distance:

```typescript
interface LongRunProgression {
  lastNonRecoveryDistanceKm: number;
  lastPreLimitedDistanceKm: number;
}
```

### Volume Calculation Changes

The `calculateVolume` function changes:
- Initial volume: 65km (was 60km)
- Hard cap: 95km maximum in any week
- Peak block target: 80-95km range
- Progressive increase rate: up to 10% per standard week (unchanged)

```typescript
// Peak block volume enforcement
if (week.trainingBlock === 'peak' && !week.isRecoveryWeek && !week.isLimitedPeriod) {
  const targetVolume = Math.max(lastFullVolume * 1.08, 80);
  volumes[i] = Math.min(roundVolume(targetVolume), 95);
}
```

## Correctness Properties

*A property is a characteristic or behavior that should hold true across all valid executions of a system — essentially, a formal statement about what the system should do. Properties serve as the bridge between human-readable specifications and machine-verifiable correctness guarantees.*

### Property 1: Easy run distance bounds by week context

*For any* generated training plan, every easy_run session in a standard week (not recovery, not limited period, not taper) SHALL have an estimatedDistanceKm of at least 14.0 km and a durationMinutes of at least 67; every easy_run in a recovery week or limited period week SHALL have estimatedDistanceKm between 10.0 and 12.0 km; and every easy_run in a taper week SHALL have estimatedDistanceKm between 10.0 and 14.0 km.

**Validates: Requirements 1.1, 1.2, 1.3, 1.4, 1.5**

### Property 2: Interval session parameters within allowed ranges

*For any* interval session in the generated plan, the work step SHALL have: a pace target with minPaceSecondsPerKm >= 210 and maxPaceSecondsPerKm <= 225, repetitions between 6 and 12, and distanceMeters in the set {600, 800, 1000, 1200, 1600}.

**Validates: Requirements 2.1, 2.2, 2.3**

### Property 3: Interval progressive overload — one variable at a time

*For any* two consecutive non-recovery interval sessions within the same training block, the later session SHALL differ from the earlier in exactly one of {repetitions, distance, pace} and that change SHALL make the session harder (more reps, longer distance, or faster pace).

**Validates: Requirements 2.4, 2.8, 6.4**

### Property 4: Interval volume increases across blocks

*For any* generated plan, the first non-recovery interval session in the build block SHALL have a total interval volume (repetitions × distance) at least 10% greater than the last non-recovery interval session in the base block. The peak block intervals SHALL have pace targets at or faster than 3:42/km (maxPaceSecondsPerKm <= 222) and total volume equal to or greater than the highest build block interval.

**Validates: Requirements 2.5, 2.6**

### Property 5: Interval rest duration matches distance rule

*For any* interval session in the generated plan, the rest step SHALL have durationSeconds between 60 and 90 for work step distances <= 1000m, and between 90 and 120 for work step distances >= 1200m.

**Validates: Requirements 2.7**

### Property 6: Tempo and threshold pace targets

*For any* tempo session in the generated plan, its paceTarget SHALL have minPaceSecondsPerKm >= 235 and maxPaceSecondsPerKm <= 240. *For any* threshold session, its paceTarget SHALL have minPaceSecondsPerKm >= 228 and maxPaceSecondsPerKm <= 235.

**Validates: Requirements 3.1, 3.2**

### Property 7: Tempo distance progression per block

*For any* generated plan, tempo/threshold sessions in the base block SHALL have continuous effort distances progressing from 8 km to 10 km; in the build block from 10 km to 12 km; and in the peak block between 10 km and 12 km. Within each block, distances SHALL be non-decreasing across consecutive non-recovery weeks.

**Validates: Requirements 3.3, 3.4, 3.5**

### Property 8: Tempo/threshold alternation

*For any* generated plan, consecutive non-recovery weeks SHALL alternate between scheduling a tempo session and a threshold session.

**Validates: Requirements 3.6**

### Property 9: Long run progressive increase

*For any* two consecutive non-recovery, non-taper, non-limited-period weeks in the generated plan, the later week's long run estimatedDistanceKm SHALL be 1-2 km greater than the earlier week's long run distance.

**Validates: Requirements 4.2**

### Property 10: Long run distance cap at 30km

*For any* long_run session in the generated plan, its estimatedDistanceKm SHALL not exceed 30 km.

**Validates: Requirements 4.3**

### Property 11: Long run recovery week reduction

*For any* recovery week in the generated plan, its long_run estimatedDistanceKm SHALL be 70-80% of the most recent preceding non-recovery week's long run distance.

**Validates: Requirements 4.4**

### Property 12: Long run reaches 28km by end of peak block

*For any* generated plan, the last non-recovery long_run session in the peak training block SHALL have an estimatedDistanceKm of at least 28 km.

**Validates: Requirements 4.7**

### Property 13: Long run limited period reduction and resumption

*For any* week in the limited period, the long_run estimatedDistanceKm SHALL be 50-70% of the last pre-limited-period long run distance. The first non-recovery, non-limited-period week after the limited period SHALL resume long run progression from the pre-limited-period distance.

**Validates: Requirements 4.8**

### Property 14: Weekly volume progression and cap

*For any* generated plan, consecutive non-recovery standard weeks SHALL have volume increases of at most 10% relative to the most recent non-recovery non-limited week. No week SHALL exceed 95 km. Non-recovery, non-limited peak block weeks SHALL have targetVolumeKm between 80 and 95 km.

**Validates: Requirements 5.2, 5.3**

### Property 15: Volume resumption after limited period

*For any* generated plan, the first non-recovery, non-limited-period week after the limited period ends SHALL resume progressive overload from the volume of the last non-recovery, non-limited-period week before the limited period began.

**Validates: Requirements 5.6**

### Property 16: Recovery weeks contain no high-intensity sessions

*For any* recovery week in the generated plan, there SHALL be zero sessions of type 'interval', 'tempo', or 'threshold'. All running sessions SHALL be of type 'easy_run', 'recovery_run', or 'long_run'.

**Validates: Requirements 7.1**

### Property 17: Recovery week after peak includes recovery run

*For any* recovery week that immediately follows a non-recovery week in the peak training block, the plan SHALL include at least one session of type 'recovery_run' with estimatedDistanceKm less than 10 km.

**Validates: Requirements 7.5**

### Property 18: Monotonic difficulty within training blocks

*For any* two consecutive non-recovery weeks within the same training block (excluding limited period), the later week's total running volume (sum of all running session estimatedDistanceKm) SHALL be greater than or equal to the earlier week's total running volume.

**Validates: Requirements 6.6**

## Error Handling

The plan generator is a pure function that takes a `PlanConfig` and returns a `TrainingPlan`. Error conditions are minimal:

| Error Condition | Handling Strategy |
|---|---|
| Volume exceeds 95km cap | Clamp to 95km silently |
| Long run exceeds 30km cap | Clamp to 30km silently |
| Interval progression cannot advance (already at max reps + max distance + fastest pace) | Hold at current level for remaining weeks in block |
| Limited period spans entire block | Apply limited period rules; resume from pre-limited state when period ends |
| Recovery week is first week | Use initial volume × 0.75 as recovery volume |

No user-facing errors are introduced by this feature. The generator always produces a valid plan — constraints are enforced by clamping rather than throwing.

## Testing Strategy

### Testing Framework

- **Unit Tests**: Vitest (existing setup)
- **Property-Based Tests**: fast-check via `@fast-check/vitest` (existing setup)

### Property-Based Tests

Property-based tests validate the 18 correctness properties defined above. Each property test:
- Runs a minimum of 100 iterations with randomly generated inputs
- Is tagged with a comment referencing the design property
- Tag format: `// Feature: training-plan-intensity, Property {N}: {title}`

Since the plan generator is deterministic for a given `PlanConfig`, the PBT approach generates **variations of PlanConfig** (varying `initialWeeklyVolumeKm` within [60, 80], `startDate` within a reasonable range, `limitedPeriod` dates) and verifies that all properties hold regardless of configuration.

Key generators:
- `arbitraryPlanConfig()` — generates valid PlanConfig objects with realistic parameter ranges
- The generated plan from each config is then checked against all properties

### Unit Tests

Focused on specific examples and edge cases:
- First week interval is exactly 8x800m @ 3:40/km
- First week long run is exactly 18km
- First standard week volume is exactly 65km
- Tempo/threshold alternation pattern across specific weeks
- Limited period boundary weeks (first and last week of limited period)
- Transition from base to build block (volume jump verification)
- Edge case: recovery week as week 1

### Test Organization

```
src/services/
  planGenerator.intensity.pbt.test.ts    # Property-based tests for all 18 properties
  planGenerator.intensity.test.ts         # Unit tests for specific examples and edge cases
```

### Property Test Configuration

```typescript
import { fc } from '@fast-check/vitest';
import { test, expect } from 'vitest';
import { generatePlan } from './planGenerator';
import type { PlanConfig } from '../types';

const arbitraryPlanConfig = (): fc.Arbitrary<PlanConfig> =>
  fc.record({
    raceDate: fc.constant('2026-09-19'),
    startDate: fc.constant('2026-05-12'),
    racePaceSecondsPerKm: fc.record({
      min: fc.integer({ min: 230, max: 240 }),
      max: fc.integer({ min: 235, max: 245 }),
    }),
    runDaysPerWeek: fc.constant(6),
    restDay: fc.constant(1),
    swimSessionsPerWeek: fc.constant(2),
    strengthSessionsPerWeek: fc.integer({ min: 2, max: 3 }),
    limitedPeriod: fc.constant({ start: '2026-07-15', end: '2026-08-05' }),
    initialWeeklyVolumeKm: fc.integer({ min: 60, max: 80 }),
  });

// Feature: training-plan-intensity, Property 1: Easy run distance bounds by week context
test.prop([arbitraryPlanConfig()])('easy runs meet distance minimums per context', (config) => {
  const plan = generatePlan(config);
  for (const week of plan.weeks) {
    const easyRuns = week.sessions.filter(s => s.type === 'easy_run');
    for (const run of easyRuns) {
      if (!week.isRecoveryWeek && !week.isLimitedPeriod && week.trainingBlock !== 'taper') {
        expect(run.estimatedDistanceKm).toBeGreaterThanOrEqual(14.0);
        expect(run.durationMinutes).toBeGreaterThanOrEqual(67);
      } else if (week.isRecoveryWeek || week.isLimitedPeriod) {
        expect(run.estimatedDistanceKm).toBeGreaterThanOrEqual(10.0);
        expect(run.estimatedDistanceKm).toBeLessThanOrEqual(12.0);
      } else if (week.trainingBlock === 'taper') {
        expect(run.estimatedDistanceKm).toBeGreaterThanOrEqual(10.0);
        expect(run.estimatedDistanceKm).toBeLessThanOrEqual(14.0);
      }
    }
  }
});
```

