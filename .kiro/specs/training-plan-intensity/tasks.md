# Implementation Plan: Training Plan Intensity

## Overview

This implementation modifies `src/services/planGenerator.ts` to produce a progressive training plan calibrated for an experienced runner targeting a sub-4:00 min/km half marathon. All changes are internal to the plan generator — no new files or external dependencies are introduced (except test files). The implementation follows the block-aware progression model defined in the design, updating constants, modifying session generators to be block-relative, and adding state tracking for interval and long run progression.

## Tasks

- [x] 1. Update constants and add progression state interfaces
  - [x] 1.1 Add DISTANCE_LADDER constant and INTERVAL_BLOCK_CONFIG
    - Define `DISTANCE_LADDER = [600, 800, 1000, 1200, 1600] as const`
    - Add `INTERVAL_BLOCK_CONFIG` record with block-specific starting reps, distance index, pace ranges, and rest durations per the design
    - Add `IntervalProgression` interface to track previous session parameters (repetitions, distanceMeters, paceSecondsPerKm, restSeconds)
    - _Requirements: 2.1, 2.2, 2.3, 2.7, 6.1_

  - [x] 1.2 Add tempo/threshold and easy run constants
    - Update `TEMPO_PACE` to `{ minPaceSecondsPerKm: 235, maxPaceSecondsPerKm: 240 }`
    - Add `THRESHOLD_PACE` constant `{ minPaceSecondsPerKm: 228, maxPaceSecondsPerKm: 235 }`
    - Add `TEMPO_BLOCK_DISTANCE` record with start/end distances per block (base: 8-10, build: 10-12, peak: 10-12, taper: 6-8)
    - Add `EASY_RUN_DISTANCE` constant with standard (14.0), recovery (10-12), limited (10-12), taper (10-14) ranges
    - Add `EASY_PACE_MIDPOINT = 285` constant
    - _Requirements: 1.1, 1.2, 1.3, 1.5, 3.1, 3.2, 3.3, 3.4, 3.5_

  - [x] 1.3 Add long run configuration and volume constants
    - Add `LONG_RUN_CONFIG` constant with startDistanceKm: 18, maxDistanceKm: 30, weeklyIncrementKm: {min: 1, max: 2}, recoveryReduction: {min: 0.70, max: 0.80}, taperReductionPerWeek: {min: 0.70, max: 0.80}, limitedReduction: {min: 0.50, max: 0.70}, minimumPeakDistanceKm: 28
    - Add `LongRunProgression` interface with lastNonRecoveryDistanceKm and lastPreLimitedDistanceKm
    - Update `DEFAULT_CONFIG.initialWeeklyVolumeKm` from 60 to 65
    - _Requirements: 4.1, 4.2, 4.3, 4.4, 4.7, 4.8, 5.1_

- [x] 2. Implement block-aware interval generation
  - [x] 2.1 Modify generateIntervalSteps() to accept block parameters and implement distance ladder progression
    - Update function signature to `generateIntervalSteps(weekNumber, trainingBlock, weekIndexInBlock, previousInterval?: IntervalProgression)`
    - Use `INTERVAL_BLOCK_CONFIG[trainingBlock]` to determine starting reps and distance index
    - Implement one-variable-at-a-time progression: advance reps OR distance OR pace per session within a block
    - Start base block at 8x800m @ 3:40/km matching current fitness baseline
    - Ensure repetitions stay within 6-12 range, distances from DISTANCE_LADDER only
    - _Requirements: 2.1, 2.2, 2.3, 2.4, 2.8, 6.1, 6.4_

  - [x] 2.2 Implement cross-block interval volume increases
    - Ensure build block first session has total volume (reps × distance) at least 10% greater than last base block session
    - Ensure peak block sessions have pace targets at or faster than 3:42/km (maxPaceSecondsPerKm <= 222)
    - Ensure peak block total volume >= highest build block interval volume
    - Apply pace ranges per block from INTERVAL_BLOCK_CONFIG (build: 3:35-3:40 for ≤1000m, 3:40-3:45 for ≥1200m)
    - _Requirements: 2.5, 2.6_

  - [x] 2.3 Implement interval rest duration logic
    - Set rest between 60-90 seconds for work distances ≤ 1000m
    - Set rest between 90-120 seconds for work distances ≥ 1200m
    - Use `restSecondsShort` and `restSecondsLong` from INTERVAL_BLOCK_CONFIG
    - _Requirements: 2.7_

  - [x] 2.4 Write property test for interval parameter ranges (Property 2)
    - **Property 2: Interval session parameters within allowed ranges**
    - **Validates: Requirements 2.1, 2.2, 2.3**

  - [x] 2.5 Write property test for interval progressive overload (Property 3)
    - **Property 3: Interval progressive overload — one variable at a time**
    - **Validates: Requirements 2.4, 2.8, 6.4**

  - [x] 2.6 Write property test for interval volume across blocks (Property 4)
    - **Property 4: Interval volume increases across blocks**
    - **Validates: Requirements 2.5, 2.6**

  - [x] 2.7 Write property test for interval rest duration (Property 5)
    - **Property 5: Interval rest duration matches distance rule**
    - **Validates: Requirements 2.7**

- [x] 3. Implement block-aware tempo/threshold generation
  - [x] 3.1 Modify generateTempoSession() with block-specific distance progression and tempo/threshold alternation
    - Update function signature to `generateTempoSession(weekNumber, trainingBlock, weekIndexInBlock)`
    - Return `{ type: 'tempo' | 'threshold', distanceKm, paceTarget }` instead of just duration
    - Implement distance progression using `TEMPO_BLOCK_DISTANCE[trainingBlock]` (base: 8→10km, build: 10→12km, peak: 10-12km)
    - Alternate between tempo and threshold based on week parity (even weeks = tempo, odd weeks = threshold)
    - Apply TEMPO_PACE for tempo sessions and THRESHOLD_PACE for threshold sessions
    - _Requirements: 3.1, 3.2, 3.3, 3.4, 3.5, 3.6, 6.5_

  - [x] 3.2 Write property test for tempo/threshold pace targets (Property 6)
    - **Property 6: Tempo and threshold pace targets**
    - **Validates: Requirements 3.1, 3.2**

  - [x] 3.3 Write property test for tempo distance progression (Property 7)
    - **Property 7: Tempo distance progression per block**
    - **Validates: Requirements 3.3, 3.4, 3.5**

  - [x] 3.4 Write property test for tempo/threshold alternation (Property 8)
    - **Property 8: Tempo/threshold alternation**
    - **Validates: Requirements 3.6**

- [x] 4. Checkpoint - Ensure all tests pass
  - Ensure all tests pass, ask the user if questions arise.

- [x] 5. Implement long run progression
  - [x] 5.1 Modify calculateLongRunDistance() with distance-based progression starting at 18km
    - Update function signature to `calculateLongRunDistance(weekNumber, trainingBlock, isRecoveryWeek, isLimitedPeriod, previousLongRunDistanceKm)`
    - Start at 18km (LONG_RUN_CONFIG.startDistanceKm) for first week
    - Progress by 1-2km per non-recovery, non-taper, non-limited week
    - Cap at 30km maximum (LONG_RUN_CONFIG.maxDistanceKm)
    - Reduce to 70-80% in recovery weeks
    - Reduce to 50-70% during limited period, resume from pre-limited distance after
    - Reduce by 20-30% per week during taper relative to final peak week distance
    - Track LongRunProgression state (lastNonRecoveryDistanceKm, lastPreLimitedDistanceKm)
    - Set long run pace target to 4:40-5:10 min/km (280-310 seconds/km)
    - _Requirements: 4.1, 4.2, 4.3, 4.4, 4.5, 4.6, 4.7, 4.8, 6.3_

  - [x] 5.2 Write property test for long run progressive increase (Property 9)
    - **Property 9: Long run progressive increase**
    - **Validates: Requirements 4.2**

  - [x] 5.3 Write property test for long run distance cap (Property 10)
    - **Property 10: Long run distance cap at 30km**
    - **Validates: Requirements 4.3**

  - [x] 5.4 Write property test for long run recovery week reduction (Property 11)
    - **Property 11: Long run recovery week reduction**
    - **Validates: Requirements 4.4**

  - [x] 5.5 Write property test for long run reaching 28km by peak (Property 12)
    - **Property 12: Long run reaches 28km by end of peak block**
    - **Validates: Requirements 4.7**

  - [x] 5.6 Write property test for long run limited period handling (Property 13)
    - **Property 13: Long run limited period reduction and resumption**
    - **Validates: Requirements 4.8**

- [x] 6. Implement easy run duration and volume calculation updates
  - [x] 6.1 Modify calculateEasyRunDuration() for minimum 14km in standard weeks
    - Update function signature to `calculateEasyRunDuration(trainingBlock, isRecoveryWeek, isLimitedPeriod)`
    - Standard weeks: minimum 67 minutes (14km ÷ 285s/km × 1000 / 60 ≈ 67 min)
    - Recovery weeks: duration yielding 10-12km at easy pace
    - Limited period: duration yielding 10-12km at easy pace
    - Taper weeks: duration yielding 10-14km at easy pace
    - _Requirements: 1.1, 1.2, 1.3, 1.4, 1.5, 6.2_

  - [x] 6.2 Modify calculateVolume() with 65km baseline, 95km cap, and peak target
    - Set initial volume to `config.initialWeeklyVolumeKm` (default 65km)
    - Enforce hard cap at 95km for any week
    - Target 80-95km for non-recovery, non-limited peak block weeks
    - Maintain max 10% increase per standard week relative to most recent non-recovery, non-limited week
    - Recovery weeks: 70-80% of preceding week's volume
    - Limited period: 50-70% of last non-recovery, non-limited week's volume
    - Resume from pre-limited volume after limited period ends
    - _Requirements: 5.1, 5.2, 5.3, 5.4, 5.5, 5.6_

  - [x] 6.3 Write property test for easy run distance bounds (Property 1)
    - **Property 1: Easy run distance bounds by week context**
    - **Validates: Requirements 1.1, 1.2, 1.3, 1.4, 1.5**

  - [x] 6.4 Write property test for weekly volume progression and cap (Property 14)
    - **Property 14: Weekly volume progression and cap**
    - **Validates: Requirements 5.2, 5.3**

  - [x] 6.5 Write property test for volume resumption after limited period (Property 15)
    - **Property 15: Volume resumption after limited period**
    - **Validates: Requirements 5.6**

- [x] 7. Checkpoint - Ensure all tests pass
  - Ensure all tests pass, ask the user if questions arise.

- [x] 8. Implement recovery week logic and wire everything together
  - [x] 8.1 Update scheduleRunningSessions() to use new block-aware generators with progression state
    - Pass `trainingBlock` and `weekIndexInBlock` to all session generators
    - Track `IntervalProgression` state across weeks (pass previous interval params to next week)
    - Track `LongRunProgression` state across weeks (pass previous long run distance to next week)
    - Wire `generateTempoSession()` return value into session creation (use distanceKm and type)
    - Wire `calculateEasyRunDuration()` with block/recovery/limited context
    - Wire `calculateLongRunDistance()` with progression state
    - Ensure `createRunningSession` correctly computes `estimatedDistanceKm` from updated durations and paces
    - _Requirements: 6.1, 6.2, 6.3, 6.4, 6.5, 6.6_

  - [x] 8.2 Update scheduleRecoveryWeekSessions() with intensity-appropriate recovery logic
    - Replace interval and tempo sessions with easy runs (10-12km)
    - Reduce long run to 70-80% of preceding week
    - Add recovery_run session (< 10km at very easy pace) when recovery follows a peak-intensity week
    - Ensure zero sessions of type 'interval', 'tempo', or 'threshold' in recovery weeks
    - _Requirements: 7.1, 7.2, 7.3, 7.4, 7.5_

  - [x] 8.3 Write property test for recovery weeks no high-intensity (Property 16)
    - **Property 16: Recovery weeks contain no high-intensity sessions**
    - **Validates: Requirements 7.1**

  - [x] 8.4 Write property test for recovery week after peak includes recovery run (Property 17)
    - **Property 17: Recovery week after peak includes recovery run**
    - **Validates: Requirements 7.5**

  - [x] 8.5 Write property test for monotonic difficulty within blocks (Property 18)
    - **Property 18: Monotonic difficulty within training blocks**
    - **Validates: Requirements 6.6**

- [x] 9. Write unit tests for specific examples and edge cases
  - [x] 9.1 Write unit tests verifying baseline values and block transitions
    - Test first week interval is exactly 8x800m @ 3:40/km
    - Test first week long run is exactly 18km
    - Test first standard week volume is exactly 65km
    - Test tempo/threshold alternation pattern across specific weeks
    - Test limited period boundary weeks (first and last week)
    - Test transition from base to build block (volume jump verification)
    - Test edge case: recovery week as week 1
    - Place tests in `src/services/planGenerator.intensity.test.ts`
    - _Requirements: 1.1, 2.4, 4.1, 5.1, 6.1, 6.2, 6.3_

- [x] 10. Final checkpoint - Ensure all tests pass
  - Ensure all tests pass, ask the user if questions arise.

## Notes

- Tasks marked with `*` are optional and can be skipped for faster MVP
- Each task references specific requirements for traceability
- Checkpoints ensure incremental validation
- Property tests validate universal correctness properties (18 total)
- Unit tests validate specific examples and edge cases
- All changes are internal to `src/services/planGenerator.ts` — no new services or external dependencies
- The plan generator remains a pure function; progression state is computed sequentially within `generatePlan`
- Property-based tests go in `src/services/planGenerator.intensity.pbt.test.ts`
- Unit tests go in `src/services/planGenerator.intensity.test.ts`

## Task Dependency Graph

```json
{
  "waves": [
    { "id": 0, "tasks": ["1.1", "1.2", "1.3"] },
    { "id": 1, "tasks": ["2.1", "3.1", "5.1", "6.1", "6.2"] },
    { "id": 2, "tasks": ["2.2", "2.3"] },
    { "id": 3, "tasks": ["2.4", "2.5", "2.6", "2.7", "3.2", "3.3", "3.4", "5.2", "5.3", "5.4", "5.5", "5.6", "6.3", "6.4", "6.5"] },
    { "id": 4, "tasks": ["8.1", "8.2"] },
    { "id": 5, "tasks": ["8.3", "8.4", "8.5", "9.1"] }
  ]
}
```
