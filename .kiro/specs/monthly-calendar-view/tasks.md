# Implementation Plan: Monthly Calendar View

## Overview

Add an Outlook-style monthly calendar grid to the existing Half Marathon Training Planner PWA. The implementation extends the existing PlanContext with new actions, creates calendar utility functions, builds new React components (MonthView, CalendarGrid, DayCell, SessionIndicator, DayDetailPanel, MonthNavigation, ViewToggle), integrates drag-and-drop via the existing @dnd-kit infrastructure, and persists view preference in IndexedDB. All code is TypeScript + React with Vite.

## Tasks

- [x] 1. Extend types and state management
  - [x] 1.1 Add new action types and state fields to PlanContext
    - Add `SET_CURRENT_MONTH`, `SET_VIEW_MODE`, and `SET_SELECTED_DAY` actions to the `PlanAction` union type in `src/types/index.ts`
    - Add `currentMonth: { year: number; month: number }`, `viewMode: 'month' | 'week'`, and `selectedDay: string | null` fields to `PlanState` in `src/types/index.ts`
    - Update `planReducer` in `src/context/PlanContext.tsx` to handle the three new actions
    - Update `initialState` to set `viewMode: 'week'`, `selectedDay: null`, and `currentMonth` to the current month
    - _Requirements: 4.2, 4.3, 7.1, 7.5_

  - [x] 1.2 Add view preference persistence to storage layer
    - Add `getViewPreference(): Promise<'month' | 'week' | null>` and `setViewPreference(mode: 'month' | 'week'): Promise<void>` methods to the `StorageService` interface in `src/types/index.ts`
    - Implement these methods in `src/services/storage.ts` using the existing `metadata` object store with key `viewPreference`
    - Implement fallback versions in `src/services/localStorageFallback.ts`
    - Update `src/services/storageFactory.ts` to expose the new methods
    - Load persisted view preference during `PlanProvider` initialization and dispatch `SET_VIEW_MODE` if a preference exists
    - _Requirements: 7.5, 7.6_

- [x] 2. Implement calendar utility functions
  - [x] 2.1 Create `src/utils/calendarUtils.ts` with core utility functions
    - Implement `getCalendarDays(year, month, planStart, planEnd): CalendarDay[]` — computes the full grid of 35 or 42 days starting on Monday, with `isCurrentMonth`, `isToday`, and `isWithinPlan` flags
    - Implement `buildSessionMap(sessions: Session[]): Map<string, Session[]>` — groups sessions by `scheduledDate` for O(1) lookup
    - Implement `getMonthRange(planStart, planEnd): { minMonth, maxMonth }` — returns the navigable month boundaries
    - Implement `sortSessionsByType(sessions: Session[]): Session[]` — sorts by type priority (running types first, then swim, then strength)
    - Implement `isValidDropTarget(date, planStart, planEnd): boolean` — returns true if date is within plan range
    - Implement `formatDayDetailDate(isoDate: string): string` — formats as "Monday, May 18, 2026"
    - Implement `getSessionColorCategory(type: SessionType): 'running' | 'swim' | 'strength'` — maps session types to color categories
    - Export the `CalendarDay` interface and `SESSION_COLORS` constant
    - _Requirements: 1.1, 1.2, 1.6, 2.1, 5.1, 5.3, 6.3, 8.1_

  - [x] 2.2 Write property test: Calendar grid structural correctness (Property 1)
    - **Property 1: Calendar grid structural correctness**
    - **Validates: Requirements 1.1, 1.2, 1.3, 1.6**
    - Test that for any valid year/month, `getCalendarDays` returns an array of length 35 or 42, first element is a Monday, every day of the target month appears exactly once with `isCurrentMonth === true`, and all other days have `isCurrentMonth === false`

  - [x] 2.3 Write property test: Session grouping by date (Property 2)
    - **Property 2: Session grouping by date**
    - **Validates: Requirements 2.1, 2.6**
    - Test that for any array of sessions, `buildSessionMap` produces a Map where sessions for each date key match those with that `scheduledDate`, and total count equals input length

  - [x] 2.4 Write property test: Today highlighting correctness (Property 4)
    - **Property 4: Today highlighting correctness**
    - **Validates: Requirements 3.1, 3.2**
    - Test that exactly one day has `isToday === true` iff the current date falls within the grid's date range, otherwise all are false

  - [x] 2.5 Write property test: Month navigation arithmetic (Property 5)
    - **Property 5: Month navigation arithmetic**
    - **Validates: Requirements 4.2, 4.3**
    - Test that navigating forward produces next month (wrapping Dec→Jan of next year), backward produces previous month (wrapping Jan→Dec of previous year), and forward+backward is identity

  - [x] 2.6 Write property test: Navigation boundary constraint (Property 6)
    - **Property 6: Navigation boundary constraint**
    - **Validates: Requirements 4.6, 4.7**
    - Test that `getMonthRange` returns min/max months such that all months between them overlap with the plan range, and months outside do not

  - [x] 2.7 Write property test: Session type sort ordering (Property 7)
    - **Property 7: Session type sort ordering**
    - **Validates: Requirements 5.1**
    - Test that `sortSessionsByType` places all running types before swim, and swim before strength, preserving relative order within categories

  - [x] 2.8 Write property test: Date formatting round-trip (Property 8)
    - **Property 8: Date formatting round-trip**
    - **Validates: Requirements 5.3**
    - Test that `formatDayDetailDate` produces a string containing the correct day-of-week, month name, day number, and year for any valid ISO date

  - [x] 2.9 Write property test: Drop target validation (Property 9)
    - **Property 9: Drop target validation**
    - **Validates: Requirements 6.3, 6.5, 6.6, 8.1, 8.2, 8.3**
    - Test that `isValidDropTarget` returns true iff date >= planStart and date <= planEnd

  - [x] 2.10 Write property test: Overflow indicator logic (Property 3)
    - **Property 3: Overflow indicator logic**
    - **Validates: Requirements 2.4**
    - Test that for N sessions, `min(N, 3)` indicators are shown and overflow label shows `N - 3` only when N > 3

- [x] 3. Checkpoint - Core utilities verified
  - Ensure all tests pass, ask the user if questions arise.

- [x] 4. Build MonthView components
  - [x] 4.1 Create `src/components/MonthNavigation.tsx`
    - Render month/year header label (e.g., "May 2026")
    - Render previous/next navigation buttons with `canGoBack`/`canGoForward` props controlling disabled state
    - Accept `onPrevious` and `onNext` callbacks
    - Style with CSS for mobile viewport (centered label, buttons on sides)
    - _Requirements: 4.1, 4.6, 4.7_

  - [x] 4.2 Create `src/components/SessionIndicator.tsx`
    - Render a compact colored dot using `SESSION_COLORS` mapped via `getSessionColorCategory`
    - Apply reduced opacity or checkmark overlay when `session.isCompleted` is true
    - Register as a draggable source using `useDraggable` from @dnd-kit with session ID
    - Accept `SessionIndicatorProps` interface
    - _Requirements: 2.1, 2.2, 2.3, 2.5_

  - [x] 4.3 Create `src/components/DayCell.tsx`
    - Render day number, up to 3 `SessionIndicator` components, and overflow label ("+N") when sessions exceed 3
    - Apply visual states: `isCurrentMonth` (full vs reduced opacity 0.4-0.6), `isToday` (highlighted background/border), `isWithinPlan` (active vs muted/disabled), `isSelected` (selected border)
    - Register as a droppable target using `useDroppable` from @dnd-kit with ISO date as ID
    - Only accept drops when `isWithinPlan` is true
    - Call `onTap` with date on click/tap
    - Ensure minimum 44x44px tap target
    - _Requirements: 1.3, 1.4, 1.6, 2.1, 2.4, 3.1, 6.1, 6.2, 8.2, 8.3_

  - [x] 4.4 Create `src/components/CalendarGrid.tsx`
    - Render day-of-week column headers (Mon, Tue, Wed, Thu, Fri, Sat, Sun)
    - Use CSS Grid with 7 columns (`grid-template-columns: repeat(7, 1fr)`)
    - Call `getCalendarDays` to compute grid days for the given year/month
    - Call `buildSessionMap` to map sessions to dates
    - Render a `DayCell` for each grid day, passing appropriate props
    - Support swipe gestures (left = next month, right = previous month) via touch event handlers
    - _Requirements: 1.1, 1.2, 1.4, 1.5, 4.4, 4.5_

  - [x] 4.5 Create `src/components/DayDetailPanel.tsx`
    - Render as a bottom-sheet style slide-up panel with CSS transition
    - Display formatted date header using `formatDayDetailDate`
    - Render sorted sessions (via `sortSessionsByType`) as existing `WorkoutCard` components
    - Show empty state message when no sessions exist for the selected day
    - Include close button and swipe-down dismiss (track touch delta, dismiss at ≥80px)
    - Allow completion toggle on WorkoutCards, dispatching `TOGGLE_COMPLETION`
    - _Requirements: 5.1, 5.2, 5.3, 5.4, 5.5, 5.6_

  - [x] 4.6 Create `src/components/MonthView.tsx`
    - Top-level container reading from PlanContext (`plan`, `currentMonth`, `selectedDay`)
    - Render `MonthNavigation`, `CalendarGrid`, and `DayDetailPanel`
    - Wrap grid area with `DndProvider` for drag-and-drop support
    - Handle day tap: set `selectedDay` via dispatch, open `DayDetailPanel`
    - Handle month navigation: dispatch `SET_CURRENT_MONTH`, dismiss `DayDetailPanel` on month change
    - Validate drops with `isValidDropTarget` before dispatching `MOVE_SESSION`
    - Initialize `currentMonth` to the month containing today on first render
    - _Requirements: 1.7, 5.7, 6.3, 6.4, 6.5, 6.6_

- [x] 5. Checkpoint - MonthView components built
  - Ensure all tests pass, ask the user if questions arise.

- [x] 6. Implement ViewToggle and integrate views
  - [x] 6.1 Create `src/components/ViewToggle.tsx`
    - Render a segmented control with "Week" and "Month" options
    - Highlight the currently active view
    - On toggle: dispatch `SET_VIEW_MODE`, persist preference via storage `setViewPreference`
    - Style for mobile viewport (compact, accessible tap targets)
    - _Requirements: 7.1, 7.5_

  - [x] 6.2 Integrate ViewToggle into Layout and wire view switching
    - Add `ViewToggle` to `src/components/Layout.tsx` or the app header area so it's visible in both views
    - Update `src/App.tsx` to conditionally render `WeekView` or `MonthView` based on `state.viewMode`
    - When switching month→week: navigate to the week containing `selectedDay` (or first day of current month if no day selected)
    - When switching week→month: display the month containing the current week's start date
    - _Requirements: 7.1, 7.2, 7.3, 7.4, 7.7_

  - [x] 6.3 Write property test: Week-to-month derivation (Property 10)
    - **Property 10: Week-to-month derivation**
    - **Validates: Requirements 7.2**
    - Test that for any valid week number, deriving the month from that week's start date produces a month whose calendar grid contains that start date

  - [x] 6.4 Write property test: Day-to-week derivation (Property 11)
    - **Property 11: Day-to-week derivation**
    - **Validates: Requirements 7.3, 7.7**
    - Test that for any date within the plan range, deriving the week number produces a week whose start ≤ date ≤ end

- [x] 7. Add CSS styles for monthly calendar view
  - [x] 7.1 Create `src/components/MonthView.css` with responsive styles
    - CSS Grid layout for CalendarGrid: `grid-template-columns: repeat(7, 1fr)` with `minmax()` for 44px minimum cell size
    - DayCell styles: current month vs adjacent month opacity (0.4-0.6 for adjacent), today highlight, selected state, within-plan vs outside-plan (muted/disabled)
    - SessionIndicator dot styles with session type colors
    - DayDetailPanel bottom-sheet styles: slide-up animation, backdrop, swipe-down dismiss
    - MonthNavigation header styles
    - ViewToggle segmented control styles
    - Responsive design for 375-428px viewport without horizontal scrolling
    - Overflow label styles
    - Drag-over highlight styles for DayCell
    - _Requirements: 1.3, 1.4, 2.2, 2.3, 3.1, 8.2_

- [x] 8. Final integration and wiring
  - [x] 8.1 Wire DndProvider drop validation for month view
    - Update `src/components/DndProvider.tsx` to support month view context: validate drop targets using `isValidDropTarget` when in month view mode
    - Ensure `DragOverlay` renders a compact `SessionIndicator` (dot + type label) when dragging in month view instead of full `WorkoutCard`
    - Handle drag cancel and invalid drop scenarios (return session to origin)
    - _Requirements: 6.1, 6.2, 6.3, 6.4, 6.5_

  - [x] 8.2 Load view preference on app startup and handle initial view
    - In `PlanProvider` initialization, load persisted view preference from IndexedDB and dispatch `SET_VIEW_MODE`
    - If no preference exists, default to `'week'`
    - When month view loads for the first time, set `currentMonth` to the month containing today
    - _Requirements: 7.5, 7.6, 1.7_

  - [x] 8.3 Write unit tests for MonthView integration
    - Test full month grid render with sessions from PlanContext
    - Test day cell tap opens DayDetailPanel with correct sessions
    - Test DayDetailPanel dismiss via close button
    - Test drag session between day cells updates state
    - Test drag to out-of-plan day is cancelled
    - Test view toggle switches between MonthView and WeekView
    - Test month navigation via buttons
    - Test completion toggle in DayDetailPanel updates grid indicator
    - _Requirements: 1.1, 2.1, 5.1, 5.4, 6.3, 6.5, 7.1_

- [x] 9. Final checkpoint - All features integrated
  - Ensure all tests pass, ask the user if questions arise.

## Notes

- Tasks marked with `*` are optional and can be skipped for faster MVP
- Each task references specific requirements for traceability
- Checkpoints ensure incremental validation
- Property tests validate the 11 universal correctness properties defined in the design document
- Unit tests validate specific examples and edge cases
- The existing `DndProvider`, `WorkoutCard`, and `PlanContext` are reused — no new dependencies needed
- All components target mobile viewports (375-428px) with CSS Grid responsive layout
- The `metadata` object store in IndexedDB already exists and is used for view preference persistence

## Task Dependency Graph

```json
{
  "waves": [
    { "id": 0, "tasks": ["1.1", "2.1"] },
    { "id": 1, "tasks": ["1.2", "2.2", "2.3", "2.4", "2.5", "2.6", "2.7", "2.8", "2.9", "2.10"] },
    { "id": 2, "tasks": ["4.1", "4.2", "4.3"] },
    { "id": 3, "tasks": ["4.4", "4.5"] },
    { "id": 4, "tasks": ["4.6", "6.1"] },
    { "id": 5, "tasks": ["6.2", "7.1"] },
    { "id": 6, "tasks": ["8.1", "8.2", "6.3", "6.4"] },
    { "id": 7, "tasks": ["8.3"] }
  ]
}
```
