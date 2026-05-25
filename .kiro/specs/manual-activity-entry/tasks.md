# Implementation Plan: Manual Activity Entry

## Overview

Extend the training planner PWA with session-type-specific manual activity entry forms, auto-computation of duration from pace and distance, a "manual only" protection flag, and temperature recording. Implementation proceeds from types and pure services outward to UI components and integration wiring.

## Tasks

- [x] 1. Extend data model and types
  - [x] 1.1 Add new fields to ActivityData type
    - Add `manualOnly?: boolean`, `temperature?: number`, `workPaceSecondsPerKm?: number`, `restPaceSecondsPerKm?: number`, `repetitions?: number` to the `ActivityData` interface in `src/types/index.ts`
    - All fields are optional for backward compatibility
    - _Requirements: 3.2, 3.3, 6.2, 7.1, 7.2_

- [x] 2. Implement FieldConfig service
  - [x] 2.1 Create field configuration map and lookup function
    - Create `src/services/fieldConfig.ts` with `FormFieldId` type, `FieldDefinition` interface, `SessionFieldConfig` type, and `getFieldsForSessionType` function
    - Map each session type to its required fields per the design: easy_run, long_run, interval, tempo, threshold, recovery_run
    - Export the `FIELD_CONFIG` constant and the lookup function
    - _Requirements: 1.1, 1.2, 1.3, 1.4, 1.5_

  - [x] 2.2 Write unit tests for FieldConfig
    - Create `src/services/fieldConfig.test.ts`
    - Verify each session type returns the correct field set
    - Verify interval type includes workPace, restPace, repetitions
    - Verify recovery_run excludes temperature
    - _Requirements: 1.1, 1.2, 1.3, 1.4, 1.5_

- [x] 3. Implement TimeCalculator service
  - [x] 3.1 Create computeDuration pure function
    - Create `src/services/timeCalculator.ts` with `DurationInput` interface, `DurationResult` interface, and `computeDuration` function
    - Standard run: `(averagePaceSecondsPerKm × distanceKm) / 60`
    - Interval (full data): `((workPace × workDist) + (restPace × restDist)) × repetitions / 60`
    - Interval (fallback): `(averagePaceSecondsPerKm × distanceKm) / 60`
    - Return `null` if required inputs are missing or zero
    - _Requirements: 2.1, 7.3, 7.4_

  - [x] 3.2 Write property test for standard duration computation
    - **Property 1: Standard Duration Computation**
    - Create `src/services/timeCalculator.pbt.test.ts`
    - For any valid average pace (1–1200 s/km) and distance (0.1–100 km), result equals `(pace × distance) / 60`
    - **Validates: Requirements 2.1, 7.4**

  - [x] 3.3 Write property test for interval duration computation
    - **Property 2: Interval Duration Computation**
    - Add to `src/services/timeCalculator.pbt.test.ts`
    - For any valid work pace, rest pace, total distance, and repetitions (≥1), result equals `((workPace × workDist) + (restPace × restDist)) × repetitions / 60`
    - **Validates: Requirements 7.3**

  - [x] 3.4 Write unit tests for TimeCalculator edge cases
    - Create `src/services/timeCalculator.test.ts`
    - Test zero pace returns null, zero distance returns null
    - Test manual override behavior (function returns null when inputs missing)
    - _Requirements: 2.2, 2.3, 2.4_

- [x] 4. Implement OverwriteGuard service
  - [x] 4.1 Create applyOverwriteGuard filter function
    - Create `src/services/overwriteGuard.ts` with `OverwriteResult` interface and `applyOverwriteGuard` function
    - Filter parsed Garmin activities against existing activities: skip those with `manualOnly === true`
    - Include activities with no match or with `manualOnly` false/undefined
    - Return `activitiesToSave`, `skippedCount`, and `skippedSessionIds`
    - _Requirements: 4.1, 4.2, 4.3, 4.4_

  - [x] 4.2 Write property test for OverwriteGuard correctness
    - **Property 3: Overwrite Guard Correctness**
    - Create `src/services/overwriteGuard.pbt.test.ts`
    - For any set of parsed and existing activities with arbitrary manualOnly flags, verify: protected activities excluded, unprotected included, new activities included, skippedCount correct
    - **Validates: Requirements 4.1, 4.2, 4.3, 4.4**

  - [x] 4.3 Write unit tests for OverwriteGuard
    - Create `src/services/overwriteGuard.test.ts`
    - Test specific scenarios: all protected, none protected, mixed, no existing activities
    - _Requirements: 4.1, 4.2, 4.3, 4.4_

- [x] 5. Checkpoint - Core services complete
  - Ensure all tests pass, ask the user if questions arise.

- [x] 6. Refactor ActivityEntry component
  - [x] 6.1 Refactor ActivityEntry to use FieldConfig for dynamic form rendering
    - Modify `src/components/ActivityEntry.tsx` to import `getFieldsForSessionType` and render fields dynamically based on session type
    - Add temperature input field (number, °C)
    - Add workPace, restPace, repetitions fields for interval sessions
    - Add manualOnly toggle (defaults to off)
    - Pre-populate distance from `session.estimatedDistanceKm`
    - _Requirements: 1.1, 1.2, 1.3, 1.4, 1.5, 1.6, 3.1, 6.1_

  - [x] 6.2 Integrate TimeCalculator into ActivityEntry
    - Call `computeDuration` when pace and distance change
    - Auto-fill time field with computed result
    - Stop auto-computation when user manually edits time
    - Resume auto-computation when user clears manual time
    - _Requirements: 2.1, 2.2, 2.3, 2.4_

  - [x] 6.3 Update form submission to persist new fields
    - Include `manualOnly`, `temperature`, `workPaceSecondsPerKm`, `restPaceSecondsPerKm`, `repetitions` in the `ActivityData` object dispatched via `SAVE_ACTIVITY`
    - Mark session as completed on successful submission
    - _Requirements: 1.7, 3.2, 6.2, 7.1, 7.2_

  - [x] 6.4 Write component tests for ActivityEntry
    - Create `src/components/ActivityEntry.test.tsx`
    - Test that correct fields render for each session type
    - Test pre-population of distance
    - Test auto-computation triggers and manual override
    - Test manualOnly toggle and temperature field
    - _Requirements: 1.6, 1.7, 3.1, 3.4, 6.1, 6.3_

- [x] 7. Add ManualOnly toggle to DetailView
  - [x] 7.1 Add manualOnly toggle and visual indicator to RunningDetail
    - Modify `src/components/RunningDetail.tsx` (or the relevant detail sub-component) to display a toggle for the `manualOnly` flag on existing activities
    - Show a badge/icon when `manualOnly` is true
    - Display confirmation dialog before disabling the flag
    - Dispatch `SAVE_ACTIVITY` with updated flag on toggle
    - _Requirements: 5.1, 5.2, 5.3, 5.4, 3.4_

  - [x] 7.2 Write tests for DetailView manualOnly toggle
    - Create `src/components/DetailView.manualOnly.test.tsx`
    - Test toggle renders for activities with manualOnly flag
    - Test confirmation dialog appears when disabling
    - Test flag persists on toggle
    - _Requirements: 5.1, 5.4_

- [x] 8. Checkpoint - UI components complete
  - Ensure all tests pass, ask the user if questions arise.

- [x] 9. Integrate OverwriteGuard into GarminImport
  - [x] 9.1 Wire OverwriteGuard into GarminImport component
    - Modify `src/components/GarminImport.tsx` to import and call `applyOverwriteGuard` after `parseGarminCsv`
    - Only dispatch `SAVE_ACTIVITY` for activities in `activitiesToSave`
    - Display skipped count in the result summary message (e.g., "Imported 5 activities, 2 skipped (manual-only protected)")
    - _Requirements: 4.1, 4.2, 4.3, 4.4_

  - [x] 9.2 Write integration test for Garmin import with OverwriteGuard
    - Create `src/services/overwriteGuard.integration.test.ts`
    - Test end-to-end flow: parse CSV → apply guard → verify protected activities preserved
    - Test manualOnly flag persists through full save/load cycle using `fake-indexeddb`
    - _Requirements: 3.3, 4.1, 4.2, 5.2, 5.3_

- [x] 10. Property test for data field preservation
  - [x] 10.1 Write property test for ActivityData field preservation
    - **Property 4: Activity Data Field Preservation**
    - Create `src/context/PlanContext.manualActivity.pbt.test.ts`
    - For any valid ActivityData with manualOnly, temperature, workPaceSecondsPerKm, restPaceSecondsPerKm, and repetitions, saving via SAVE_ACTIVITY and retrieving preserves all field values
    - **Validates: Requirements 3.2, 6.2, 7.1, 7.2**

- [x] 11. Final checkpoint - All integration complete
  - Ensure all tests pass, ask the user if questions arise.

## Notes

- Tasks marked with `*` are optional and can be skipped for faster MVP
- Each task references specific requirements for traceability
- Checkpoints ensure incremental validation
- Property tests validate universal correctness properties from the design document
- Unit tests validate specific examples and edge cases
- The design uses TypeScript throughout; all implementations use TypeScript
- All new fields on ActivityData are optional for backward compatibility with existing stored records

## Task Dependency Graph

```json
{
  "waves": [
    { "id": 0, "tasks": ["1.1"] },
    { "id": 1, "tasks": ["2.1", "3.1", "4.1"] },
    { "id": 2, "tasks": ["2.2", "3.2", "3.3", "3.4", "4.2", "4.3"] },
    { "id": 3, "tasks": ["6.1"] },
    { "id": 4, "tasks": ["6.2", "6.3", "7.1"] },
    { "id": 5, "tasks": ["6.4", "7.2", "9.1"] },
    { "id": 6, "tasks": ["9.2", "10.1"] }
  ]
}
```
