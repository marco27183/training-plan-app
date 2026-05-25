# Implementation Plan: Half Marathon Training Planner

## Overview

This plan implements a client-side PWA training planner for half marathon preparation using React + TypeScript with Vite. The implementation proceeds from project scaffolding and core data models through the plan generation engine, storage layer, UI components, drag-and-drop, Garmin FIT export, and PWA/offline support. Each task builds incrementally on previous work, ensuring no orphaned code.

## Tasks

- [x] 1. Set up project structure and core interfaces
  - [x] 1.1 Initialize Vite + React + TypeScript project with dependencies
    - Initialize project with `npm create vite@latest` using react-ts template
    - Install dependencies: `idb`, `@dnd-kit/core`, `@dnd-kit/sortable`, `@dnd-kit/utilities`, `@garmin/fitsdk`, `react-router-dom`, `uuid`
    - Install dev dependencies: `vitest`, `@testing-library/react`, `@testing-library/jest-dom`, `jsdom`, `@fast-check/vitest`, `fast-check`, `vite-plugin-pwa`, `workbox-precaching`
    - Configure `vitest.config.ts` with jsdom environment and coverage settings
    - Create directory structure: `src/types/`, `src/services/`, `src/components/`, `src/context/`, `src/hooks/`, `src/test/`, `src/utils/`
    - _Requirements: 1.1, 1.2_

  - [x] 1.2 Define core TypeScript interfaces and domain types
    - Create `src/types/index.ts` with all interfaces: `Session`, `WeekPlan`, `TrainingPlan`, `PlanConfig`, `PaceTarget`, `IntervalStep`
    - Define type aliases: `SessionType`, `TrainingBlock`
    - Define `StorageService`, `PlanGenerator`, and `FitExportService` interfaces
    - Define state management types: `PlanAction`, `PlanState`
    - _Requirements: 2.1, 6.1, 6.2_

- [x] 2. Implement plan generation engine
  - [x] 2.1 Implement training block allocation and week structure
    - Create `src/services/planGenerator.ts`
    - Implement `allocateBlocks()` to divide 19 weeks into base (5 weeks), build (6 weeks), peak (4 weeks), taper (3 weeks) with recovery weeks every 3rd-4th week
    - Implement `createWeekPlan()` to generate `WeekPlan` objects with correct dates, block assignment, and recovery week flags
    - Implement `calculateVolume()` for progressive overload (max 10% increase), recovery weeks (70-80% of preceding), limited period (50-70%), and taper (60-80% reduction per week)
    - _Requirements: 6.1, 6.2, 6.3, 6.4, 6.5_

  - [x] 2.2 Write property tests for training block structure
    - **Property 9: Training blocks are correctly ordered**
    - **Property 10: Volume progression within blocks**
    - **Property 11: Taper volume reduction**
    - **Property 12: Limited period volume reduction**
    - **Validates: Requirements 6.2, 6.3, 6.4, 6.5**

  - [x] 2.3 Implement running session scheduling
    - Implement `scheduleRunningSessions()` to place 6 running sessions per week, avoiding Tuesdays
    - Implement session type distribution: 3+ easy/recovery runs, 1 interval, 1 tempo/threshold, 1 long run
    - Implement pace target assignment per session type (easy: 270-300 s/km, interval work: 210-230 s/km, tempo: 235-250 s/km, long: 280-310 s/km)
    - Implement interval step generation with repetitions (4-10), distances (400-1600m), and rest intervals (60-120s)
    - Implement strides inclusion (4-8 strides of 80-100m on at least 2 easy runs per week)
    - Implement long run progression (90 min to 120 min, max +10 min/week)
    - Implement recovery week logic: replace intervals/tempo with easy runs, reduce volume 20-30%
    - _Requirements: 6.6, 6.7, 6.8, 7.1, 7.2, 7.3, 7.4, 7.5, 7.6_

  - [ ] 2.4 Write property tests for running session scheduling
    - **Property 13: Six running sessions per standard week**
    - **Property 14: No running sessions on Tuesdays**
    - **Property 15: Race pace targets within range**
    - **Property 16: Easy run count and pace**
    - **Property 17: Interval session parameters**
    - **Property 18: Tempo session parameters**
    - **Property 19: Long run progression**
    - **Property 20: Strides inclusion**
    - **Property 21: Recovery week constraints**
    - **Validates: Requirements 6.6, 6.7, 6.8, 7.1, 7.2, 7.3, 7.4, 7.5, 7.6**

  - [x] 2.5 Implement swim and strength session scheduling
    - Implement `scheduleSwimSessions()` to place 2 swim sessions per week on Tuesdays and Thursdays (40-50 min each)
    - Implement swim conflict resolution: reschedule to nearest available weekday if day conflicts with higher-priority session
    - Implement `scheduleStrengthSessions()` to place 2-3 strength sessions per week (30-45 min each) on days without interval/tempo runs
    - Implement taper strength reduction (duration 50-70% of normal)
    - Implement limited period strength reduction (1-2 sessions per week)
    - _Requirements: 8.1, 8.2, 8.3, 9.1, 9.2, 9.4, 9.5_

  - [x] 2.6 Write property tests for swim and strength scheduling
    - **Property 22: Swim session scheduling**
    - **Property 23: Swim conflict resolution**
    - **Property 24: Strength session count and duration**
    - **Property 25: Strength sessions avoid interval/tempo days**
    - **Property 26: Taper strength reduction**
    - **Property 27: Limited period strength reduction**
    - **Validates: Requirements 8.1, 8.2, 8.3, 9.1, 9.2, 9.4, 9.5**

  - [x] 2.7 Implement top-level plan generator and wire together
    - Implement `PlanGenerator.generate(config)` that orchestrates block allocation, volume calculation, and session scheduling
    - Ensure all generated sessions have `isCompleted: false`, unique UUIDs, and correct `originalDate`/`scheduledDate`
    - Create default `PlanConfig` with hardcoded race date (2026-09-19), start date (2026-05-12), rest day (Tuesday), and pace targets
    - _Requirements: 4.5, 6.1_

  - [x] 2.8 Write property test for generated sessions default state
    - **Property 6: Generated sessions default to not-completed**
    - **Validates: Requirements 4.5**

- [x] 3. Checkpoint - Plan generation engine
  - Ensure all tests pass, ask the user if questions arise.

- [x] 4. Implement storage layer
  - [x] 4.1 Implement IndexedDB storage service
    - Create `src/services/storage.ts` implementing `StorageService` interface
    - Implement database initialization with `idb`: database name `training-planner-db`, version 1
    - Create object stores: `plans` (keyPath: `id`), `sessions` (keyPath: `id`, indexes: `scheduledDate`, `weekNumber`, `type`), `metadata` (keyPath: `key`)
    - Implement `getPlan()`: load full plan from `plans` store
    - Implement `savePlan()`: write plan to `plans` store and individual sessions to `sessions` store
    - Implement `updateSession()`: update session in both `sessions` store and within plan's `weeks[].sessions[]`
    - Implement `moveSession()`: update `scheduledDate` on session, persist to both stores
    - Implement retry logic: up to 3 retries with exponential backoff (100ms, 200ms, 400ms) on write failures
    - _Requirements: 2.1, 2.2, 2.3, 2.4, 2.6_

  - [x] 4.2 Implement localStorage fallback
    - Implement `isAvailable()` check for IndexedDB availability
    - Implement localStorage-based `StorageService` that serializes plan as JSON under key `training-plan-data`
    - Implement 4MB size check before writes (`JSON.stringify(plan).length`)
    - Implement `getStorageType()` to report which backend is active
    - _Requirements: 2.5, 2.7_

  - [x] 4.3 Write property tests for storage round-trip
    - **Property 1: Persistence round-trip**
    - **Validates: Requirements 2.1, 2.2, 2.3**

  - [x] 4.4 Write unit tests for storage edge cases
    - Test IndexedDB unavailability triggers localStorage fallback
    - Test retry logic with sequential failures
    - Test localStorage 4MB limit enforcement
    - Test session update propagates to both stores
    - _Requirements: 2.5, 2.6, 2.7_

- [x] 5. Implement state management and context
  - [x] 5.1 Create plan context and reducer
    - Create `src/context/PlanContext.tsx` with React Context and `useReducer`
    - Implement reducer handling all `PlanAction` types: `LOAD_PLAN`, `MOVE_SESSION`, `TOGGLE_COMPLETION`, `SET_CURRENT_WEEK`, `STORAGE_ERROR`, `STORAGE_WARNING`
    - Implement `PlanProvider` component that loads plan from storage on mount, generates plan if none exists, and provides dispatch + state to children
    - Create `usePlan()` custom hook for consuming context
    - Wire storage persistence into dispatch side effects (persist on `MOVE_SESSION` and `TOGGLE_COMPLETION`)
    - _Requirements: 2.2, 2.3, 2.4, 3.4, 4.3_

  - [x] 5.2 Write property tests for state operations
    - **Property 2: Move session updates scheduled date**
    - **Property 4: Completion toggle is involution**
    - **Property 5: Weekly summary accuracy**
    - **Validates: Requirements 3.2, 3.6, 4.1, 4.4**

- [x] 6. Implement UI components - Week View
  - [x] 6.1 Create app layout and routing
    - Create `src/components/Layout.tsx` with navigation structure
    - Set up React Router with routes: `/` (Week View), `/detail/:sessionId` (Detail View)
    - Create `src/components/OfflineBanner.tsx` for storage warnings and offline status
    - Create `src/App.tsx` wiring PlanProvider, Router, and Layout
    - _Requirements: 10.1, 2.5_

  - [x] 6.2 Implement WeekView and navigation
    - Create `src/components/WeekView.tsx` displaying 7 day columns (Monday-Sunday)
    - Create `src/components/WeekHeader.tsx` with week number, date range, and navigation controls
    - Create `src/components/WeekNavigation.tsx` with forward/back buttons
    - Implement swipe gesture detection for week navigation (left = next, right = previous)
    - Highlight current day when displayed week contains today
    - Create `src/components/WeeklySummary.tsx` showing completed/total session count
    - _Requirements: 10.1, 10.2, 10.3, 10.4, 10.5, 4.4_

  - [x] 6.3 Implement WorkoutCard and DayColumn
    - Create `src/components/DayColumn.tsx` as a container for a day's sessions
    - Create `src/components/WorkoutCard.tsx` displaying session type, title, duration, and completion state
    - Apply distinct visual styles per session type (running, swim, strength) with unique colors/icons
    - Implement `CompletionToggle` control on each card for marking sessions complete/incomplete
    - Wire completion toggle to dispatch `TOGGLE_COMPLETION` action
    - _Requirements: 3.1, 4.1, 4.2, 8.4, 9.3_

  - [x] 6.4 Write unit tests for WeekView components
    - Test week navigation forward/back updates displayed week
    - Test current day highlighting
    - Test weekly summary count accuracy
    - Test completion toggle UI state change
    - _Requirements: 10.2, 10.3, 10.4, 4.2, 4.4_

- [x] 7. Implement workout detail view
  - [x] 7.1 Create DetailView and session-specific displays
    - Create `src/components/DetailView.tsx` as the detail route component
    - Create `src/components/RunningDetail.tsx` displaying pace targets (min/km format), estimated distance (km), total duration (min)
    - For interval sessions: display repetition count, per-rep distance/duration, target pace, rest duration
    - Create `src/components/SwimDetail.tsx` displaying session type, duration, and notes
    - Create `src/components/StrengthDetail.tsx` displaying session type, duration, and notes
    - Implement close/back control to return to Week View
    - _Requirements: 11.1, 11.2, 11.3, 11.4, 11.5, 11.6_

  - [x] 7.2 Implement pace formatting utility
    - Create `src/utils/paceFormat.ts` with `formatPace(secondsPerKm): string` returning "M:SS" format
    - Implement `parsePace(formatted: string): number` for reverse conversion
    - _Requirements: 11.3_

  - [x] 7.3 Write property test for pace formatting
    - **Property 28: Pace formatting correctness**
    - **Validates: Requirements 11.3**

  - [x] 7.4 Write property test for session detail completeness
    - **Property 29: Session detail completeness**
    - **Validates: Requirements 11.3, 11.4, 11.5, 11.6**

- [x] 8. Checkpoint - Core UI complete
  - Ensure all tests pass, ask the user if questions arise.

- [x] 9. Implement drag-and-drop session rearrangement
  - [x] 9.1 Set up @dnd-kit context and sensors
    - Create `src/components/DndProvider.tsx` wrapping `DndContext` from @dnd-kit
    - Configure `TouchSensor` with 500ms activation delay for long-press on mobile
    - Configure `PointerSensor` with 10px activation distance for desktop
    - Implement `DragOverlay` component for visual preview during drag
    - _Requirements: 3.3, 3.5_

  - [x] 9.2 Implement droppable day columns and draggable workout cards
    - Make each `DayColumn` a droppable container identified by ISO date string using `useDroppable`
    - Make each `WorkoutCard` a draggable item identified by session ID using `useDraggable`
    - Implement drop handler: on valid drop, dispatch `MOVE_SESSION` with session ID and target date
    - Implement cancel handler: on invalid drop or cancelled drag, return card to original position
    - Highlight valid drop targets during drag
    - Support cross-week moves by allowing drops on any visible day
    - _Requirements: 3.2, 3.4, 3.5, 3.6, 3.7_

  - [x] 9.3 Write property test for cancelled drag
    - **Property 3: Cancelled drag preserves state**
    - **Validates: Requirements 3.7**

- [x] 10. Implement Garmin FIT export
  - [x] 10.1 Implement FIT export service
    - Create `src/services/fitExport.ts` implementing `FitExportService` interface
    - Implement `canExport(session)`: return true for running types with pace targets (interval, tempo, threshold, easy_run), false for swim/strength
    - Implement `exportWorkout(session)`: generate FIT binary using @garmin/fitsdk
    - Build FIT messages: File ID (type: workout), Workout (name, sport: running, valid steps count), Workout Steps (pace targets encoded as speed in mm/s: `1000000 / paceSecondsPerKm`)
    - Map interval sessions to repeat steps wrapping work + rest steps
    - Map tempo/threshold to single step with duration and target pace range
    - Map easy runs to single step with open pace range
    - Implement `downloadWorkout(session)`: create Blob, generate object URL, trigger download with filename `{session.title}.fit`
    - _Requirements: 5.1, 5.2, 5.3, 5.4, 5.6_

  - [x] 10.2 Wire export button into WorkoutCard and DetailView
    - Create `src/components/ExportButton.tsx` that calls `fitExport.downloadWorkout()`
    - Show export button only when `canExport(session)` returns true
    - Hide/disable export for swim and strength sessions
    - Display error toast on export failure
    - _Requirements: 5.3, 5.5, 5.6_

  - [x] 10.3 Write property tests for FIT export
    - **Property 7: FIT export preserves workout structure**
    - **Property 8: Export availability matches session type**
    - **Validates: Requirements 5.1, 5.2, 5.4, 5.5**

- [x] 11. Implement PWA and offline support
  - [x] 11.1 Configure vite-plugin-pwa and Service Worker
    - Configure `vite-plugin-pwa` in `vite.config.ts` with Workbox precaching for all app shell assets
    - Create Web App Manifest with: name, short_name, icons (192x192 and 512x512 PNG), start_url, display: standalone, theme_color, background_color
    - Add apple-touch-icon meta tags and apple-mobile-web-app-capable declaration in `index.html`
    - Implement Service Worker registration in `src/main.tsx`
    - Implement update notification: detect new SW waiting, show "Update available" prompt to user
    - _Requirements: 1.1, 1.2, 1.5, 1.6_

  - [x] 11.2 Implement offline detection and status UI
    - Create `src/hooks/useOnlineStatus.ts` hook using `navigator.onLine` and online/offline events
    - Update `OfflineBanner` to show offline indicator when network is unavailable
    - Ensure all app functionality works identically offline (no network-dependent code paths)
    - _Requirements: 1.3, 1.4, 1.6_

  - [x] 11.3 Write unit tests for PWA configuration
    - Test manifest contains required fields (name, icons, display, start_url)
    - Test Service Worker registration succeeds
    - Test offline banner appears when navigator.onLine is false
    - _Requirements: 1.1, 1.2, 1.3_

- [x] 12. Final checkpoint - Full integration
  - Ensure all tests pass, ask the user if questions arise.

## Notes

- Tasks marked with `*` are optional and can be skipped for faster MVP
- Each task references specific requirements for traceability
- Checkpoints ensure incremental validation
- Property tests validate universal correctness properties from the design document
- Unit tests validate specific examples and edge cases
- The tech stack is React + TypeScript with Vite, using idb, @dnd-kit, @garmin/fitsdk, and Workbox
- All code runs client-side with no backend server

## Task Dependency Graph

```json
{
  "waves": [
    { "id": 0, "tasks": ["1.1"] },
    { "id": 1, "tasks": ["1.2"] },
    { "id": 2, "tasks": ["2.1", "4.1"] },
    { "id": 3, "tasks": ["2.2", "2.3", "4.2"] },
    { "id": 4, "tasks": ["2.4", "2.5", "4.3", "4.4"] },
    { "id": 5, "tasks": ["2.6", "2.7"] },
    { "id": 6, "tasks": ["2.8", "5.1"] },
    { "id": 7, "tasks": ["5.2", "6.1"] },
    { "id": 8, "tasks": ["6.2", "6.3", "7.2"] },
    { "id": 9, "tasks": ["6.4", "7.1", "7.3"] },
    { "id": 10, "tasks": ["7.4", "9.1", "10.1"] },
    { "id": 11, "tasks": ["9.2", "10.2", "11.1"] },
    { "id": 12, "tasks": ["9.3", "10.3", "11.2"] },
    { "id": 13, "tasks": ["11.3"] }
  ]
}
```
