# Implementation Plan: Dashboard Home Page

## Overview

This plan implements a dashboard home page as the default landing page for the training planner PWA. The implementation restructures routing (/ → dashboard, /week → week view), adds pure utility functions for computing dashboard data from the existing PlanContext, builds new React components for the three dashboard sections (Today, Progress, Upcoming), and adds a bottom navigation bar. Property-based tests validate the 12 correctness properties defined in the design.

## Tasks

- [x] 1. Create dashboard utility functions and types
  - [x] 1.1 Create `src/utils/dashboardUtils.ts` with pure utility functions
    - Implement `SESSION_TYPE_PRIORITY` constant mapping each SessionType to a numeric priority (running types 1-6, swim 7, strength 8)
    - Implement `isRunningSession(type: SessionType): boolean` — returns true for easy_run, long_run, interval, tempo, threshold, recovery_run
    - Implement `sortSessionsByTypePriority(sessions: Session[]): Session[]` — sorts sessions by type priority
    - Implement `getSessionsForDate(plan: TrainingPlan, date: string): Session[]` — filters all sessions across all weeks to those matching the given date, sorted by type priority
    - Implement `formatPaceRange(paceTarget: PaceTarget): string` — formats min/max pace as "M:SS - M:SS /km"
    - Implement `computeProgressSummary(plan: TrainingPlan, today: string): DashboardProgress` — computes currentBlock, weekNumber, totalWeeks, completionPercentage, elapsedProportion, daysUntilRace, isFullAdherence
    - Implement `getUpcomingDays(plan: TrainingPlan, today: string, count: number): UpcomingDayGroup[]` — returns grouped sessions for the next N days after today, capped at race date
    - Export the `DashboardProgress` and `UpcomingDayGroup` interfaces
    - _Requirements: 1.1, 2.1, 2.4, 3.1, 3.2, 3.3, 3.4, 3.5, 3.6, 3.7, 4.1, 4.2, 4.3, 4.6_

  - [x] 1.2 Write property test: Session date filtering correctness
    - **Property 1: Session date filtering correctness**
    - **Validates: Requirements 1.1**
    - Create `src/utils/dashboardUtils.pbt.test.ts`
    - Generate arbitrary TrainingPlan and date within plan range
    - Assert `getSessionsForDate(plan, date)` returns exactly sessions with `scheduledDate === date`

  - [x] 1.3 Write property test: Session type priority sorting
    - **Property 2: Session type priority sorting**
    - **Validates: Requirements 2.1**
    - Generate arrays of sessions with mixed types
    - Assert all running types appear before swim, and swim before strength in sorted output

  - [x] 1.4 Write property test: Pace range formatting round-trip
    - **Property 3: Pace range formatting round-trip**
    - **Validates: Requirements 2.4**
    - Generate valid PaceTarget objects (positive integers for min/max seconds per km)
    - Assert formatted string contains two "M:SS" values that parse back to original values

  - [x] 1.5 Write property test: Current week and block detection
    - **Property 4: Current week and block detection**
    - **Validates: Requirements 3.1, 3.2**
    - Generate plan and date within plan range
    - Assert returned weekNumber/currentBlock match the week containing that date

  - [x] 1.6 Write property test: Completion percentage accuracy
    - **Property 5: Completion percentage accuracy**
    - **Validates: Requirements 3.3**
    - Generate plan with arbitrary completion states and date within range
    - Assert completionPercentage equals Math.round(completedCount / totalCount * 100)

  - [x] 1.7 Write property test: Elapsed proportion bounds and monotonicity
    - **Property 6: Elapsed proportion bounds and monotonicity**
    - **Validates: Requirements 3.4**
    - Generate plan and two dates d1 <= d2 within range
    - Assert elapsedProportion(d1) <= elapsedProportion(d2) and both in [0, 1]

  - [x] 1.8 Write property test: Days until race correctness
    - **Property 7: Days until race correctness**
    - **Validates: Requirements 3.5**
    - Generate plan and date
    - Assert daysUntilRace equals calendar days from date to raceDate, min 0

  - [x] 1.9 Write property test: Full adherence equivalence
    - **Property 8: Full adherence equivalence**
    - **Validates: Requirements 3.6, 3.7**
    - Generate plan with various completion states and date
    - Assert isFullAdherence is true iff all sessions with scheduledDate <= date are completed

  - [x] 1.10 Write property test: Upcoming days generation respects bounds
    - **Property 9: Upcoming days generation respects bounds**
    - **Validates: Requirements 4.1, 4.6**
    - Generate plan and date within range
    - Assert all returned dates are after input date, in ascending order, none exceed raceDate, count is min(3, remaining days)

  - [x] 1.11 Write property test: Weekday name correctness
    - **Property 10: Weekday name correctness**
    - **Validates: Requirements 4.2**
    - Generate ISO date strings
    - Assert weekdayName matches actual day of week for that date

  - [x] 1.12 Write property test: Rest day detection
    - **Property 11: Rest day detection**
    - **Validates: Requirements 4.3**
    - Generate plan and upcoming days
    - Assert isRestDay is true iff sessions array is empty for that day

  - [x] 1.13 Write property test: Session type visual uniqueness
    - **Property 12: Session type visual uniqueness**
    - **Validates: Requirements 6.1**
    - Enumerate all pairs of distinct SessionType values
    - Assert their SESSION_STYLES entries differ in at least one of color, backgroundColor, or icon

- [x] 2. Checkpoint - Verify utility functions
  - Ensure all tests pass, ask the user if questions arise.

- [x] 3. Build dashboard components
  - [x] 3.1 Create `src/components/ProgressBar.tsx`
    - Implement a visual progress bar component accepting `proportion` (0-1) and optional `label`
    - Use a filled div within a track div, width set to `proportion * 100%`
    - Add appropriate ARIA attributes (role="progressbar", aria-valuenow, aria-valuemin, aria-valuemax)
    - Add CSS styles inline or in a new `Dashboard.css` file
    - _Requirements: 3.4_

  - [x] 3.2 Create `src/components/DashboardSessionCard.tsx`
    - Import SESSION_STYLES from WorkoutCard.tsx (refactor to export it) or duplicate the mapping
    - Accept props: `session`, `showPace`, `showCompletion`
    - Render session with type-specific border color, background color, and icon from SESSION_STYLES
    - Show title, duration, and type label
    - When `showPace` is true and session has paceTarget, display formatted pace range using `formatPaceRange`
    - When `showCompletion` is true, render a completion toggle button (filled checkmark when completed, unfilled circle when not)
    - On completion toggle click, dispatch `TOGGLE_COMPLETION` via `usePlan()`
    - On card click, navigate to `/detail/${session.id}`
    - Apply reduced opacity and strikethrough on title when session is completed
    - Ensure minimum 44x44px tap targets for interactive elements
    - _Requirements: 2.2, 2.4, 2.5, 2.6, 2.7, 5.3, 6.1, 6.2, 6.3, 6.4_

  - [x] 3.3 Create `src/components/TodaySection.tsx`
    - Accept props: `sessions` (filtered and sorted for today), `hasNoSessions`
    - Render a section header "Today"
    - When `hasNoSessions` is true, display "Rest day — no training planned for today" message
    - When sessions exist, render a `DashboardSessionCard` for each with `showPace={isRunningSession(s.type) && !!s.paceTarget}` and `showCompletion={true}`
    - _Requirements: 1.3, 2.1, 2.2, 2.3_

  - [x] 3.4 Create `src/components/ProgressSummary.tsx`
    - Accept props matching `DashboardProgress` interface (currentBlock, weekNumber, totalWeeks, completionPercentage, elapsedProportion, daysUntilRace, isFullAdherence)
    - Display training block name (capitalized)
    - Display "Week X of Y" text
    - Display completion percentage with "%" suffix
    - Render `ProgressBar` with `elapsedProportion`
    - Display days until race with "days to race day" label
    - When `isFullAdherence` is true, display a visual indicator (e.g., "🎯 On track!" badge)
    - When `isFullAdherence` is false, hide the adherence indicator
    - _Requirements: 3.1, 3.2, 3.3, 3.4, 3.5, 3.6, 3.7_

  - [x] 3.5 Create `src/components/UpcomingSection.tsx`
    - Accept props: `days` (array of `UpcomingDayGroup`)
    - Render a section header "Upcoming"
    - For each day group, render a date label showing weekday name and display date (e.g., "Monday, Jun 15")
    - When a day `isRestDay`, display a rest day indicator with distinct styling
    - When a day has sessions, render `DashboardSessionCard` for each with `showPace={false}` and `showCompletion={false}`
    - On session card click, navigate to detail view
    - _Requirements: 4.1, 4.2, 4.3, 4.4, 4.5_

  - [x] 3.6 Create `src/components/DashboardView.tsx`
    - Import and use `usePlan()` to get plan state
    - Compute `today` as ISO date string from `new Date()`
    - Call `getSessionsForDate(plan, today)` for today's sessions
    - Call `computeProgressSummary(plan, today)` for progress data
    - Call `getUpcomingDays(plan, today, 3)` for upcoming days
    - Render `TodaySection`, `ProgressSummary`, and `UpcomingSection` in vertical stack
    - Handle loading state: show loading spinner when `isLoading` is true
    - Handle null plan: show "No training plan found" message
    - Handle today outside plan range: show appropriate message
    - Ensure single-column scrollable layout
    - _Requirements: 1.1, 5.1, 5.2, 5.4, 5.5_

  - [x] 3.7 Write unit tests for dashboard components
    - Create `src/components/DashboardView.test.tsx`
    - Test DashboardView renders all three sections with a valid plan
    - Test loading state renders spinner
    - Test null plan renders empty state message
    - Test TodaySection displays rest day message when no sessions
    - Test TodaySection displays sessions in correct order
    - Test ProgressSummary shows all required metrics
    - Test UpcomingSection groups sessions by day with correct labels
    - Test DashboardSessionCard shows pace for running sessions with pace targets
    - Test DashboardSessionCard hides pace for swim/strength sessions
    - Test completion toggle dispatches TOGGLE_COMPLETION action
    - Test card click navigates to detail view
    - _Requirements: 1.1, 1.3, 2.1, 2.2, 2.3, 3.1, 3.2, 3.3, 4.1, 4.2, 4.3_

- [x] 4. Checkpoint - Verify components render correctly
  - Ensure all tests pass, ask the user if questions arise.

- [x] 5. Route restructuring and navigation
  - [x] 5.1 Update `src/App.tsx` to add dashboard route
    - Import `DashboardView`
    - Change root route `/` from `WeekView` to `DashboardView`
    - Add new route `/week` pointing to `WeekView`
    - Keep `/detail/:sessionId` route unchanged
    - _Requirements: 1.1, 1.2_

  - [x] 5.2 Update `src/components/Layout.tsx` with bottom navigation bar
    - Add a bottom navigation bar with two tabs: Dashboard (🏠) at `/` and Week (📅) at `/week`
    - Use `NavLink` from react-router-dom for active state styling
    - Highlight the active tab based on current route
    - Ensure nav bar is fixed at the bottom of the viewport
    - Ensure minimum 44x44px tap targets for nav items
    - Add appropriate ARIA labels for navigation
    - Adjust main content area to account for bottom nav height (add bottom padding)
    - _Requirements: 1.4, 5.3_

  - [x] 5.3 Export `SESSION_STYLES` from `src/components/WorkoutCard.tsx`
    - Add `export` keyword to the `SESSION_STYLES` constant
    - Export the `SessionStyle` interface
    - Export the `getSessionStyle` function
    - This allows `DashboardSessionCard` to reuse the same visual mapping
    - _Requirements: 6.2_

  - [x] 5.4 Write unit tests for routing and navigation
    - Create `src/components/Navigation.test.tsx`
    - Test that `/` renders DashboardView
    - Test that `/week` renders WeekView
    - Test that navigation links are present in both views
    - Test that clicking Week nav link navigates to `/week`
    - Test that clicking Dashboard nav link navigates to `/`
    - Test that navigating from Dashboard to Week shows current week
    - _Requirements: 1.2, 1.4, 1.5_

- [x] 6. Styling and responsive layout
  - [x] 6.1 Create `src/components/Dashboard.css` with responsive styles
    - Style the dashboard layout as a single scrollable column
    - Style TodaySection, ProgressSummary, and UpcomingSection with appropriate spacing
    - Style DashboardSessionCard with border-left color, background color, and type icon
    - Style completed sessions with reduced opacity and strikethrough title
    - Style completion toggle (filled checkmark vs unfilled circle)
    - Style the progress bar track and fill
    - Style the bottom navigation bar (fixed position, tab highlighting)
    - Style rest day indicators
    - Ensure all interactive elements have minimum 44x44px tap targets
    - Ensure content fits within 375-428px viewport width without horizontal scrolling
    - Ensure today's sessions and progress summary are visible without scrolling on 667px height viewports
    - _Requirements: 5.1, 5.2, 5.3, 5.4, 6.3, 6.4_

- [x] 7. Final checkpoint - Ensure all tests pass
  - Ensure all tests pass, ask the user if questions arise.

## Notes

- Tasks marked with `*` are optional and can be skipped for faster MVP
- Each task references specific requirements for traceability
- Checkpoints ensure incremental validation
- Property tests validate universal correctness properties from the design document
- Unit tests validate specific examples and edge cases
- The dashboard reuses existing `PlanContext` state — no new storage or data fetching is needed
- `SESSION_STYLES` is refactored to be exported from WorkoutCard.tsx for reuse in DashboardSessionCard
- All date computations use device-local date via `new Date()` for consistency with existing app behavior

## Task Dependency Graph

```json
{
  "waves": [
    { "id": 0, "tasks": ["1.1", "5.3"] },
    { "id": 1, "tasks": ["1.2", "1.3", "1.4", "1.5", "1.6", "1.7", "1.8", "1.9", "1.10", "1.11", "1.12", "1.13", "3.1"] },
    { "id": 2, "tasks": ["3.2", "3.3", "3.4", "3.5"] },
    { "id": 3, "tasks": ["3.6", "5.1", "5.2"] },
    { "id": 4, "tasks": ["3.7", "5.4", "6.1"] }
  ]
}
```
