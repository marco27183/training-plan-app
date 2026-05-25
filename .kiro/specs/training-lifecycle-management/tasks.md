# Implementation Plan: Training Lifecycle Management

## Overview

This plan implements schedule flexibility, training intelligence, post-session feedback, health signal tracking, and quality-of-life features for the half-marathon training planner PWA. Implementation proceeds incrementally: types and storage first, then pure service logic, then state management integration, then UI components, and finally wiring everything together.

## Tasks

- [x] 1. Extend types and IndexedDB storage layer
  - [x] 1.1 Add new PlanAction types, PlanState fields, and UndoStack type to `src/types/index.ts`
    - Add the 17 new action types to the `PlanAction` union (SKIP_WEEK, ACTIVATE_INJURY_MODE, DEACTIVATE_INJURY_MODE, SET_LIMITED_PERIOD, REMOVE_LIMITED_PERIOD, RECALCULATE_PLAN, SAVE_SURVEY, LOAD_SURVEYS, SAVE_WEEKLY_NOTE, LOAD_WEEKLY_NOTES, SAVE_HEALTH_ENTRY, LOAD_HEALTH_ENTRIES, SAVE_ADJUSTMENT, LOAD_ADJUSTMENTS, UNDO, ACCEPT_RESCHEDULE, DECLINE_RESCHEDULE, SET_WEIGHT_TRACKING_ENABLED)
    - Add `UndoableActionType`, `UndoEntry`, and `UndoStack` types
    - Extend `PlanState` with `surveys`, `weeklyNotes`, `healthEntries`, `adjustments`, `undoStack`, `injuryMode`, and `weightTrackingEnabled` fields
    - Extend `StorageService` interface with new methods for surveys, weekly notes, health entries, and adjustments
    - _Requirements: 1.4, 2.6, 3.1, 7.5, 8.3, 9.2, 11.1, 13.4, 14.3_

  - [x] 1.2 Upgrade IndexedDB schema to version 4 with new stores in `src/services/storage.ts`
    - Bump `DB_VERSION` from 3 to 4
    - Add `surveys` store with indexes on `sessionId` and `recordedDate`
    - Add `weeklyNotes` store with indexes on `weekNumber` and `planId`
    - Add `healthEntries` store with index on `date`
    - Add `adjustments` store with indexes on `planId` and `date`
    - Implement `saveSurvey`, `getSurveys`, `getSurveyForSession` methods
    - Implement `saveWeeklyNote`, `getWeeklyNotes` methods
    - Implement `saveHealthEntry`, `getHealthEntries` methods
    - Implement `saveAdjustment`, `getAdjustments` methods
    - Ensure upgrade path preserves existing data (migration from v3 to v4)
    - _Requirements: 8.3, 9.2, 13.4, 14.3, 1.4, 2.6_

  - [x] 1.3 Write unit tests for IndexedDB migration (v3 → v4)
    - Test that existing stores and data are preserved after upgrade
    - Test that new stores are created with correct indexes
    - Test CRUD operations on all new stores
    - _Requirements: 8.3, 9.2, 13.4, 14.3_

- [x] 2. Implement ScheduleAdjuster service
  - [x] 2.1 Create `src/services/scheduleAdjuster.ts` with skip week and shift logic
    - Implement `skipWeek` function that marks all sessions in a week as skipped and produces a PlanAdjustment
    - Implement `shiftSessionsForward` that moves all sessions after a date forward by N days
    - Handle `shiftRemaining` flag: shift subsequent weeks by 7 days when true
    - Generate race date conflict warning when shifted sessions exceed raceDate
    - _Requirements: 1.1, 1.2, 1.3, 1.4, 1.5_

  - [x] 2.2 Add limited period and injury mode logic to `src/services/scheduleAdjuster.ts`
    - Implement `setLimitedPeriod` that sets `isLimitedPeriod` on affected weeks and restricts session types to easy_run/recovery_run
    - Implement `removeLimitedPeriod` that clears flags and restores original sessions
    - Implement `activateInjuryMode` that pauses the plan and shifts sessions forward
    - Implement `generateRampBack` that produces 50%/75% volume weeks
    - Generate warning when limited period overlaps race week
    - _Requirements: 2.1, 2.3, 2.4, 2.5, 2.6, 3.1, 3.2, 3.3, 3.5_

  - [x] 2.3 Write property tests for ScheduleAdjuster (`src/services/scheduleAdjuster.pbt.test.ts`)
    - **Property 1: Skip week marks all sessions as skipped**
    - **Validates: Requirements 1.1, 1.4**

  - [x] 2.4 Write property tests for shift logic
    - **Property 2: Shift after skip moves all subsequent sessions forward by 7 days**
    - **Validates: Requirements 1.2**

  - [x] 2.5 Write property tests for skip without shift
    - **Property 3: Skip without shift preserves subsequent session dates**
    - **Validates: Requirements 1.3**

  - [x] 2.6 Write property tests for race date conflict warning
    - **Property 4: Race date conflict warning on shift overflow**
    - **Validates: Requirements 1.5**

  - [x] 2.7 Write property tests for injury mode shift
    - **Property 6: Injury mode shifts sessions by pause duration**
    - **Validates: Requirements 2.4, 2.6**

  - [x] 2.8 Write property tests for limited period restrictions
    - **Property 7: Limited period restricts session types**
    - **Validates: Requirements 3.1, 3.2**

  - [x] 2.9 Write property tests for limited period round-trip
    - **Property 8: Limited period round-trip restores original plan**
    - **Validates: Requirements 3.3**

  - [x] 2.10 Write property tests for limited period race week warning
    - **Property 9: Limited period race week warning**
    - **Validates: Requirements 3.5**

  - [x] 2.11 Write property tests for ramp-back protocol
    - **Property 5: Ramp-back protocol produces correct volume percentages**
    - **Validates: Requirements 2.3, 2.5**

- [x] 3. Checkpoint - Ensure all tests pass
  - Ensure all tests pass, ask the user if questions arise.

- [x] 4. Implement LoadCalculator and VolumeTracker services
  - [x] 4.1 Create `src/services/loadCalculator.ts`
    - Implement `calculateACWR` that computes 7-day acute load and 28-day chronic load from activity data
    - Implement `getACWRZone` that classifies ACWR into green/amber/red zones
    - Suppress low-ACWR warning during taper block
    - Return appropriate warning messages for high/low ACWR
    - _Requirements: 6.1, 6.2, 6.3, 6.4, 6.5_

  - [x] 4.2 Create `src/services/volumeTracker.ts`
    - Implement `computeWeeklyVolume` that sums actualDistanceKm from activities within a week's date range
    - Implement `computeVolumeHistory` that returns planned vs actual for past N weeks
    - Apply over-training warning when actual > planned × 1.2
    - Apply under-training warning when actual < planned × 0.7
    - _Requirements: 5.1, 5.2, 5.3, 5.4, 5.5_

  - [x] 4.3 Write property tests for LoadCalculator (`src/services/loadCalculator.pbt.test.ts`)
    - **Property 13: ACWR zone classification**
    - **Validates: Requirements 6.2, 6.3, 6.4, 6.5**

  - [x] 4.4 Write property tests for ACWR formula
    - **Property 14: ACWR formula correctness**
    - **Validates: Requirements 6.1**

  - [x] 4.5 Write property tests for VolumeTracker (`src/services/volumeTracker.pbt.test.ts`)
    - **Property 11: Weekly volume computation is correct sum**
    - **Validates: Requirements 5.1**

  - [x] 4.6 Write property tests for volume warning thresholds
    - **Property 12: Volume warning thresholds**
    - **Validates: Requirements 5.3, 5.4**

- [x] 5. Implement SessionAdvisor and CalendarExporter services
  - [x] 5.1 Create `src/services/sessionAdvisor.ts`
    - Implement `isKeyWorkout` that identifies long_run, interval, tempo, threshold sessions
    - Implement `generateRescheduleSuggestions` that finds candidate days within 3 days without key workout conflicts
    - Evaluate conflict levels for each candidate day
    - _Requirements: 4.1, 4.2, 4.5_

  - [x] 5.2 Create `src/services/calendarExporter.ts`
    - Implement `sessionToICSEvent` that converts a Session to an ICS event object
    - Implement `generateICS` that produces a valid RFC 5545 VCALENDAR string with VEVENT blocks for future sessions
    - Implement `downloadICSFile` that triggers browser file download
    - Include SUMMARY, DTSTART, DURATION, DESCRIPTION fields per event
    - _Requirements: 12.1, 12.2, 12.3, 12.4, 12.5_

  - [x] 5.3 Write property tests for SessionAdvisor (`src/services/sessionAdvisor.pbt.test.ts`)
    - **Property 10: Reschedule suggestions are within 3 days and conflict-free**
    - **Validates: Requirements 4.1, 4.2, 4.5**

  - [x] 5.4 Write property tests for CalendarExporter (`src/services/calendarExporter.pbt.test.ts`)
    - **Property 20: ICS export produces valid RFC 5545 output**
    - **Validates: Requirements 12.1, 12.2, 12.3, 12.5**

- [x] 6. Implement UndoManager and HealthMonitor services
  - [x] 6.1 Create `src/services/undoManager.ts`
    - Implement `createUndoStack`, `pushUndo`, `popUndo`, `canUndo` functions
    - Implement `buildInverseAction` that creates inverse PlanActions for DELETE_SESSION, TOGGLE_COMPLETION, MOVE_SESSION, SKIP_WEEK, DELETE_ACTIVITY
    - Enforce max stack size of 10 entries (FIFO eviction)
    - _Requirements: 11.1, 11.2, 11.3, 11.4, 11.5_

  - [x] 6.2 Create `src/services/healthMonitor.ts`
    - Implement `computeHRTrend` that calculates 7-day rolling average and detects elevation > 7 bpm
    - Implement `computeWeightTrend` that returns weight entries and change from start
    - Implement `isHRAlertTriggered` for elevated HR detection
    - _Requirements: 13.1, 13.2, 13.3, 13.5, 14.1, 14.2_

  - [x] 6.3 Write property tests for UndoManager (`src/services/undoManager.pbt.test.ts`)
    - **Property 18: Undo stack bounded size and round-trip**
    - **Validates: Requirements 11.1, 11.2, 11.3**

  - [x] 6.4 Write property tests for undo availability
    - **Property 19: Undo availability reflects stack state**
    - **Validates: Requirements 11.5**

  - [x] 6.5 Write property tests for HealthMonitor (`src/services/healthMonitor.pbt.test.ts`)
    - **Property 21: HR alert threshold detection**
    - **Validates: Requirements 13.3**

  - [x] 6.6 Write property tests for HR rolling average
    - **Property 22: HR rolling average correctness**
    - **Validates: Requirements 13.5**

- [x] 7. Checkpoint - Ensure all tests pass
  - Ensure all tests pass, ask the user if questions arise.

- [x] 8. Integrate services into PlanContext reducer and provider
  - [x] 8.1 Extend `planReducer` in `src/context/PlanContext.tsx` with new action handlers
    - Add cases for SKIP_WEEK, ACTIVATE_INJURY_MODE, DEACTIVATE_INJURY_MODE, SET_LIMITED_PERIOD, REMOVE_LIMITED_PERIOD
    - Add cases for RECALCULATE_PLAN, SAVE_SURVEY, LOAD_SURVEYS, SAVE_WEEKLY_NOTE, LOAD_WEEKLY_NOTES
    - Add cases for SAVE_HEALTH_ENTRY, LOAD_HEALTH_ENTRIES, SAVE_ADJUSTMENT, LOAD_ADJUSTMENTS
    - Add cases for UNDO, ACCEPT_RESCHEDULE, DECLINE_RESCHEDULE, SET_WEIGHT_TRACKING_ENABLED
    - Initialize new state fields in `initialState`
    - _Requirements: 1.1, 2.1, 3.1, 7.1, 8.3, 9.2, 11.2, 13.4, 14.4_

  - [x] 8.2 Add persistence side-effects in PlanProvider for new actions
    - Wire SKIP_WEEK to call `scheduleAdjuster.skipWeek` and persist via `saveAdjustment` + `savePlanEntry`
    - Wire ACTIVATE_INJURY_MODE / DEACTIVATE_INJURY_MODE to ScheduleAdjuster and persist
    - Wire SET_LIMITED_PERIOD / REMOVE_LIMITED_PERIOD to ScheduleAdjuster and persist
    - Wire SAVE_SURVEY, SAVE_WEEKLY_NOTE, SAVE_HEALTH_ENTRY, SAVE_ADJUSTMENT to storage
    - Wire UNDO to UndoManager.popUndo and dispatch inverse action
    - Integrate UndoManager.buildInverseAction before dispatching undoable actions (DELETE_SESSION, TOGGLE_COMPLETION, MOVE_SESSION, SKIP_WEEK, DELETE_ACTIVITY)
    - Load surveys, weekly notes, health entries, and adjustments on initialization
    - _Requirements: 1.4, 2.6, 8.3, 9.2, 11.2, 11.4, 13.4_

  - [x] 8.3 Write property tests for plan recalculation preservation (`src/services/recalculation.pbt.test.ts`)
    - **Property 15: Recalculation preserves completed sessions**
    - **Validates: Requirements 7.2, 7.3**

  - [x] 8.4 Write unit tests for new reducer actions
    - Test SKIP_WEEK updates plan state correctly
    - Test UNDO restores previous state
    - Test SAVE_SURVEY appends to surveys array
    - Test LOAD_HEALTH_ENTRIES populates healthEntries
    - _Requirements: 1.1, 11.2, 8.3, 13.4_

- [x] 9. Implement UI components — Schedule Management
  - [x] 9.1 Create `src/components/SkipWeekDialog.tsx`
    - Render dialog with week selection, reason input, and "Shift remaining weeks" checkbox
    - Dispatch SKIP_WEEK action on confirmation
    - Display race date conflict warning when returned by ScheduleAdjuster
    - _Requirements: 1.1, 1.2, 1.3, 1.5_

  - [x] 9.2 Create `src/components/InjuryModeDialog.tsx`
    - Render dialog with expected return date picker
    - Dispatch ACTIVATE_INJURY_MODE on activation
    - Support early return flow with DEACTIVATE_INJURY_MODE
    - Display paused status indicator on dashboard
    - _Requirements: 2.1, 2.2, 2.5_

  - [x] 9.3 Create `src/components/LimitedPeriodPicker.tsx`
    - Render date range picker for start/end dates
    - Validate start < end before dispatching
    - Dispatch SET_LIMITED_PERIOD / REMOVE_LIMITED_PERIOD
    - Display race week overlap warning
    - _Requirements: 3.1, 3.4, 3.5_

  - [x] 9.4 Create `src/components/MissedSessionAdvisor.tsx`
    - Display reschedule suggestion cards for missed key workouts
    - Show candidate dates with conflict levels
    - Dispatch ACCEPT_RESCHEDULE or DECLINE_RESCHEDULE on user action
    - _Requirements: 4.1, 4.2, 4.3, 4.4_

- [x] 10. Implement UI components — Training Intelligence
  - [x] 10.1 Create `src/components/VolumeChart.tsx`
    - Render 4-week bar chart showing planned vs actual volume
    - Display over-training and under-training warnings
    - Use VolumeTracker service for data computation
    - _Requirements: 5.2, 5.3, 5.4, 5.5_

  - [x] 10.2 Create `src/components/LoadIndicator.tsx`
    - Render ACWR badge with color-coded indicator (green/amber/red)
    - Display current ACWR value and warning text
    - Use LoadCalculator service for computation
    - _Requirements: 6.2, 6.3, 6.4, 6.5_

- [x] 11. Implement UI components — Feedback and Health
  - [x] 11.1 Create `src/components/SurveyCollector.tsx`
    - Render modal with feeling (1-5), pain (0-5), and perceived intensity (1-5) scales
    - Show pain location text input when pain > 0
    - Dispatch SAVE_SURVEY on submit
    - Allow dismissal without saving
    - Detect consecutive pain ≥ 3 and show intensity reduction suggestion
    - _Requirements: 8.1, 8.2, 8.3, 8.4, 8.5_

  - [x] 11.2 Write property tests for consecutive pain detection (`src/services/surveyCollector.pbt.test.ts`)
    - **Property 16: Consecutive pain detection**
    - **Validates: Requirements 8.4**

  - [x] 11.3 Create `src/components/WeeklyNotesPanel.tsx`
    - Render weekly notes form with free text, overall feeling, sleep quality, and stress level inputs
    - Dispatch SAVE_WEEKLY_NOTE on save
    - Display existing notes with edit capability
    - Show visual indicator when a note exists for the week
    - _Requirements: 9.1, 9.2, 9.3, 9.4_

  - [x] 11.4 Create `src/components/HealthInputPanel.tsx` with `src/components/HRTrendChart.tsx` and `src/components/WeightTrendChart.tsx`
    - Render daily HR input with validation (30-220 bpm range)
    - Render optional weight input with validation (20-300 kg range)
    - Display 28-day HR trend line chart with 7-day rolling average
    - Display 28-day weight trend line chart
    - Show elevated HR warning when triggered
    - Display current 7-day average HR on dashboard
    - Respect weightTrackingEnabled setting
    - _Requirements: 13.1, 13.2, 13.3, 13.5, 14.1, 14.2, 14.3, 14.4_

- [x] 12. Implement UI components — Quality of Life
  - [x] 12.1 Create `src/components/UndoButton.tsx`
    - Render floating undo button
    - Disable when undo stack is empty
    - Dispatch UNDO action on click
    - Show description of last undoable action as tooltip
    - _Requirements: 11.1, 11.2, 11.5_

  - [x] 12.2 Create `src/components/CalendarExportButton.tsx`
    - Render export button that triggers ICS generation
    - Call CalendarExporter.generateICS and downloadICSFile
    - Use filename format "training-plan-{planId}.ics"
    - _Requirements: 12.1, 12.4_

  - [x] 12.3 Create `src/components/SessionNotesPreview.tsx`
    - Display truncated notes (first 50 chars) on session cards in calendar view
    - Show notes icon indicator on cards with notes
    - Display full notes in detail panel on tap
    - _Requirements: 10.1, 10.2, 10.3_

  - [x] 12.4 Write property tests for session notes truncation (`src/components/sessionNotesPreview.pbt.test.ts`)
    - **Property 17: Session notes truncation**
    - **Validates: Requirements 10.1**

- [x] 13. Checkpoint - Ensure all tests pass
  - Ensure all tests pass, ask the user if questions arise.

- [x] 14. Integration and wiring
  - [x] 14.1 Wire new components into existing views (DashboardView, WeekView, MonthView)
    - Add VolumeChart and LoadIndicator to DashboardView
    - Add MissedSessionAdvisor to DashboardView
    - Add injury mode status indicator to DashboardView
    - Add SkipWeekDialog trigger to WeekView
    - Add LimitedPeriodPicker to calendar view
    - Add SessionNotesPreview to session cards in DayCell/DayColumn
    - Add UndoButton as floating control in Layout
    - Add CalendarExportButton to plan settings/header area
    - Add SurveyCollector trigger on session completion toggle
    - Add WeeklyNotesPanel to WeekView
    - Add HealthInputPanel to DashboardView or settings
    - _Requirements: 5.2, 6.5, 4.1, 2.2, 1.1, 3.4, 10.1, 11.1, 12.1, 8.1, 9.1, 13.1_

  - [x] 14.2 Write integration tests for full undo flow
    - Test action → persist → undo → persist → verify state matches original
    - Test undo across session deletion, completion toggle, and move
    - _Requirements: 11.2, 11.3, 11.4_

- [x] 15. Final checkpoint - Ensure all tests pass
  - Ensure all tests pass, ask the user if questions arise.

## Notes

- Tasks marked with `*` are optional and can be skipped for faster MVP
- Each task references specific requirements for traceability
- Checkpoints ensure incremental validation
- Property tests validate universal correctness properties from the design document
- Unit tests validate specific examples and edge cases
- All services are pure functions, making them independently testable without UI
- The IndexedDB migration (1.2) must be implemented before any storage-dependent work
- The UndoManager integration (8.2) wraps existing dispatch, so it must come after services are built

## Task Dependency Graph

```json
{
  "waves": [
    { "id": 0, "tasks": ["1.1"] },
    { "id": 1, "tasks": ["1.2"] },
    { "id": 2, "tasks": ["1.3", "2.1", "4.1", "4.2", "5.1", "5.2", "6.1", "6.2"] },
    { "id": 3, "tasks": ["2.2", "2.3", "2.4", "2.5", "2.6", "4.3", "4.4", "4.5", "4.6", "5.3", "5.4", "6.3", "6.4", "6.5", "6.6"] },
    { "id": 4, "tasks": ["2.7", "2.8", "2.9", "2.10", "2.11"] },
    { "id": 5, "tasks": ["8.1"] },
    { "id": 6, "tasks": ["8.2", "8.3", "8.4"] },
    { "id": 7, "tasks": ["9.1", "9.2", "9.3", "9.4", "10.1", "10.2"] },
    { "id": 8, "tasks": ["11.1", "11.3", "11.4", "12.1", "12.2", "12.3"] },
    { "id": 9, "tasks": ["11.2", "12.4"] },
    { "id": 10, "tasks": ["14.1"] },
    { "id": 11, "tasks": ["14.2"] }
  ]
}
```
