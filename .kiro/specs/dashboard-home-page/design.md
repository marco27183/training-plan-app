# Design Document: Dashboard Home Page

## Overview

The Dashboard Home Page adds a new default landing page to the half marathon training planner PWA. It provides an at-a-glance view of the user's training status: today's sessions, progress through the plan, and upcoming sessions for the next 3 days. The dashboard integrates with the existing `PlanContext` state management and reuses the established session type visual system.

Key design decisions:
- **Reuse existing state**: The dashboard reads from the same `PlanContext` and `TrainingPlan` data structure — no new data fetching or storage is needed
- **Pure computation layer**: All dashboard-specific calculations (progress percentage, days until race, current block detection) are implemented as pure utility functions, making them independently testable
- **Route restructuring**: The root route (`/`) becomes the dashboard; the existing week view moves to `/week`
- **Shared visual system**: Session cards on the dashboard reuse the same `SESSION_STYLES` color/icon mapping from `WorkoutCard.tsx` for visual consistency

## Architecture

### Component Integration

```mermaid
graph TB
    subgraph "Routing Layer"
        Router[BrowserRouter]
        Router --> DashRoute["/ → DashboardView"]
        Router --> WeekRoute["/week → WeekView"]
        Router --> DetailRoute["/detail/:id → DetailView"]
    end

    subgraph "Dashboard Components"
        DashboardView --> TodaySection[TodaySection]
        DashboardView --> ProgressSummary[ProgressSummary]
        DashboardView --> UpcomingSection[UpcomingSection]
        TodaySection --> DashboardSessionCard[DashboardSessionCard]
        UpcomingSection --> DashboardSessionCard
    end

    subgraph "Shared"
        PlanContext[PlanContext]
        SessionStyles[SESSION_STYLES]
    end

    DashboardView --> PlanContext
    DashboardSessionCard --> SessionStyles
    DashboardSessionCard --> PlanContext
```

### Data Flow

```mermaid
sequenceDiagram
    participant User
    participant Dashboard as DashboardView
    participant Utils as dashboardUtils
    participant Context as PlanContext
    participant Storage as IndexedDB

    User->>Dashboard: Opens app (/)
    Dashboard->>Context: usePlan()
    Context-->>Dashboard: state.plan (TrainingPlan)
    Dashboard->>Utils: getTodaySessions(plan, today)
    Dashboard->>Utils: getProgressSummary(plan, today)
    Dashboard->>Utils: getUpcomingSessions(plan, today, 3)
    Utils-->>Dashboard: Computed view data
    Dashboard->>User: Render sections

    User->>Dashboard: Toggle session completion
    Dashboard->>Context: dispatch(TOGGLE_COMPLETION)
    Context->>Storage: persistToggle()
    Context-->>Dashboard: Updated state
    Dashboard->>User: Re-render with new completion state
```

### Architectural Principles

1. **No new state management**: The dashboard is a read-only view of existing `PlanContext` state, plus pure computations derived from the plan and current date
2. **Computation at render time**: Progress metrics are computed on each render from the plan data. Given the small data size (19 weeks × ~10 sessions = ~190 sessions), this is negligible cost
3. **Date-aware**: All date comparisons use the device's local date (via `new Date()`) to determine "today", matching the existing app behavior
4. **Offline-compatible**: Since all data comes from IndexedDB via PlanContext, the dashboard works fully offline with no changes to the storage layer

## Components and Interfaces

### New Component Hierarchy

```mermaid
graph TD
    DashboardView[DashboardView]
    DashboardView --> TodaySection[TodaySection]
    DashboardView --> ProgressSummary[ProgressSummary]
    DashboardView --> UpcomingSection[UpcomingSection]

    TodaySection --> DashboardSessionCard[DashboardSessionCard]
    UpcomingSection --> UpcomingDayGroup[UpcomingDayGroup]
    UpcomingDayGroup --> DashboardSessionCard

    ProgressSummary --> ProgressBar[ProgressBar]
```

### Component Specifications

#### DashboardView

Top-level page component rendered at `/`. Orchestrates the three sections.

```typescript
// src/components/DashboardView.tsx
interface DashboardViewProps {}
// Uses usePlan() hook internally
// Computes today's date once and passes to child components
```

#### TodaySection

Displays sessions for the current date, ordered by type priority.

```typescript
interface TodaySectionProps {
  sessions: Session[];  // Already filtered and sorted for today
  hasNoSessions: boolean;
}
```

#### ProgressSummary

Displays training progress metrics.

```typescript
interface ProgressSummaryProps {
  currentBlock: TrainingBlock;
  weekNumber: number;
  totalWeeks: number;
  completionPercentage: number;  // 0-100, rounded to nearest integer
  elapsedProportion: number;     // 0-1, for progress bar
  daysUntilRace: number;
  isFullAdherence: boolean;
}
```

#### UpcomingSection

Displays sessions grouped by day for the next 3 days.

```typescript
interface UpcomingDayGroup {
  date: string;          // ISO date string
  weekdayName: string;   // e.g., "Monday"
  displayDate: string;   // e.g., "Jun 15"
  sessions: Session[];   // Sessions for this day, in order
  isRestDay: boolean;
}

interface UpcomingSectionProps {
  days: UpcomingDayGroup[];
}
```

#### DashboardSessionCard

A session card tailored for the dashboard context. Simpler than `WorkoutCard` (no drag-and-drop) but shares the same visual style system.

```typescript
interface DashboardSessionCardProps {
  session: Session;
  showPace: boolean;      // true for running sessions with pace targets
  showCompletion: boolean; // true in TodaySection, false in UpcomingSection
}
```

#### ProgressBar

A visual indicator of elapsed plan time.

```typescript
interface ProgressBarProps {
  proportion: number;  // 0-1
  label?: string;
}
```

### Utility Functions (Pure)

```typescript
// src/utils/dashboardUtils.ts

/**
 * Returns sessions for a given date, sorted by type priority:
 * running types first, then swim, then strength.
 */
export function getSessionsForDate(plan: TrainingPlan, date: string): Session[];

/**
 * Computes the training progress summary for a given date.
 */
export function computeProgressSummary(plan: TrainingPlan, today: string): {
  currentBlock: TrainingBlock;
  weekNumber: number;
  totalWeeks: number;
  completionPercentage: number;
  elapsedProportion: number;
  daysUntilRace: number;
  isFullAdherence: boolean;
};

/**
 * Returns grouped sessions for the next N days after the given date.
 * Respects plan end date (race day).
 */
export function getUpcomingDays(plan: TrainingPlan, today: string, count: number): UpcomingDayGroup[];

/**
 * Sorts sessions by type priority: running > swim > strength.
 */
export function sortSessionsByTypePriority(sessions: Session[]): Session[];

/**
 * Determines if a session type is a running type.
 */
export function isRunningSession(type: SessionType): boolean;

/**
 * Formats a pace target as a range string (e.g., "3:55 - 4:00 /km").
 */
export function formatPaceRange(paceTarget: PaceTarget): string;
```

### Route Changes

```typescript
// Updated App.tsx routes
<Routes>
  <Route element={<Layout />}>
    <Route path="/" element={<DashboardView />} />
    <Route path="/week" element={<WeekView />} />
    <Route path="/detail/:sessionId" element={<DetailView />} />
  </Route>
</Routes>
```

### Navigation Updates

The `Layout` component will be updated to include a bottom navigation bar with two tabs:
- **Dashboard** (home icon) → `/`
- **Week View** (calendar icon) → `/week`

```typescript
// Updated Layout with navigation
interface NavItem {
  path: string;
  label: string;
  icon: string;
}

const NAV_ITEMS: NavItem[] = [
  { path: '/', label: 'Dashboard', icon: '🏠' },
  { path: '/week', label: 'Week', icon: '📅' },
];
```

## Data Models

### No New Persistent Data

The dashboard introduces no new data models or storage requirements. All information is derived from the existing `TrainingPlan` structure at render time.

### Computed View Models

These are transient structures computed from `TrainingPlan` for rendering:

```typescript
/** Computed progress metrics for the dashboard */
interface DashboardProgress {
  currentBlock: TrainingBlock;
  weekNumber: number;
  totalWeeks: number;
  completionPercentage: number;  // 0-100
  elapsedProportion: number;     // 0.0-1.0
  daysUntilRace: number;         // >= 0
  isFullAdherence: boolean;
}

/** A day grouping for the upcoming section */
interface UpcomingDayGroup {
  date: string;
  weekdayName: string;
  displayDate: string;
  sessions: Session[];
  isRestDay: boolean;
}

/** Session type priority for sorting */
const SESSION_TYPE_PRIORITY: Record<SessionType, number> = {
  easy_run: 1,
  long_run: 2,
  interval: 3,
  tempo: 4,
  threshold: 5,
  recovery_run: 6,
  swim: 7,
  strength: 8,
};
```

### Date Computation Logic

Key date operations needed:

1. **Current week detection**: Find the `WeekPlan` whose `startDate <= today <= endDate`
2. **Days until race**: `Math.max(0, differenceInDays(raceDate, today))`
3. **Elapsed proportion**: `Math.min(1, daysSinceStart / totalPlanDays)`
4. **Completion percentage**: `completedSessionsUpToToday / totalSessionsUpToToday * 100`
5. **Upcoming dates**: Generate the next 3 ISO date strings after today, capped at race date

## Correctness Properties

*A property is a characteristic or behavior that should hold true across all valid executions of a system — essentially, a formal statement about what the system should do. Properties serve as the bridge between human-readable specifications and machine-verifiable correctness guarantees.*

### Property 1: Session date filtering correctness

*For any* valid TrainingPlan and *for any* date string within the plan's date range, `getSessionsForDate(plan, date)` should return exactly the sessions whose `scheduledDate` equals the given date, and no others.

**Validates: Requirements 1.1**

### Property 2: Session type priority sorting

*For any* array of sessions with mixed types, `sortSessionsByTypePriority(sessions)` should produce an array where all running-type sessions (easy_run, long_run, interval, tempo, threshold, recovery_run) appear before all swim sessions, and all swim sessions appear before all strength sessions.

**Validates: Requirements 2.1**

### Property 3: Pace range formatting round-trip

*For any* valid PaceTarget (where minPaceSecondsPerKm and maxPaceSecondsPerKm are positive integers), `formatPaceRange(target)` should produce a string containing two pace values in "M:SS" format, and parsing each value back with `parsePace` should return the original seconds-per-km values.

**Validates: Requirements 2.4**

### Property 4: Current week and block detection

*For any* valid TrainingPlan and *for any* date that falls within the plan's start and end date range, `computeProgressSummary(plan, date)` should return a `weekNumber` and `currentBlock` such that the corresponding week's `startDate <= date <= endDate` and the block matches that week's `trainingBlock`.

**Validates: Requirements 3.1, 3.2**

### Property 5: Completion percentage accuracy

*For any* valid TrainingPlan with arbitrary completion states and *for any* date within the plan range, the `completionPercentage` should equal `Math.round(completedCount / totalCount * 100)` where `completedCount` is the number of sessions with `scheduledDate <= date` and `isCompleted === true`, and `totalCount` is the number of sessions with `scheduledDate <= date`. When `totalCount` is 0, the percentage should be 0.

**Validates: Requirements 3.3**

### Property 6: Elapsed proportion bounds and monotonicity

*For any* valid TrainingPlan and *for any* two dates d1 and d2 within the plan range where d1 <= d2, the `elapsedProportion` for d1 should be <= the `elapsedProportion` for d2. Additionally, the proportion should always be in the range [0, 1].

**Validates: Requirements 3.4**

### Property 7: Days until race correctness

*For any* valid TrainingPlan and *for any* date, `daysUntilRace` should equal the number of calendar days from the given date to the race date (inclusive of race day as day 0), with a minimum of 0. On race day itself, the value should be exactly 0.

**Validates: Requirements 3.5**

### Property 8: Full adherence equivalence

*For any* valid TrainingPlan and *for any* date within the plan range, `isFullAdherence` should be `true` if and only if every session with `scheduledDate <= date` has `isCompleted === true`. If there are no sessions up to that date, `isFullAdherence` should be `true`.

**Validates: Requirements 3.6, 3.7**

### Property 9: Upcoming days generation respects bounds

*For any* valid TrainingPlan and *for any* date within the plan range, `getUpcomingDays(plan, date, 3)` should return day groups where: (a) each group's date is strictly after the input date, (b) dates are in ascending order, (c) no date exceeds the plan's raceDate, and (d) the count is min(3, days remaining until raceDate).

**Validates: Requirements 4.1, 4.6**

### Property 10: Weekday name correctness

*For any* ISO date string, the computed `weekdayName` in an UpcomingDayGroup should match the actual day of the week for that date (e.g., "2026-06-15" → "Monday").

**Validates: Requirements 4.2**

### Property 11: Rest day detection

*For any* UpcomingDayGroup produced by `getUpcomingDays`, the `isRestDay` field should be `true` if and only if the `sessions` array for that day is empty.

**Validates: Requirements 4.3**

### Property 12: Session type visual uniqueness

*For any* two distinct SessionType values, their corresponding entries in the SESSION_STYLES mapping should differ in at least one of: color, backgroundColor, or icon.

**Validates: Requirements 6.1**

## Error Handling

### Dashboard-Specific Error Scenarios

| Error Condition | Handling Strategy | User Feedback |
|---|---|---|
| Plan not yet loaded (isLoading) | Show skeleton/loading state | Loading spinner with "Loading your plan..." text |
| Plan is null after loading | Show empty state | Message: "No training plan found. Generate one to get started." |
| Today's date falls outside plan range | Gracefully handle with empty today section | Show "Training hasn't started yet" or "Training plan complete!" based on whether today is before start or after race day |
| Date computation edge cases (timezone) | Use local date consistently via `new Date()` | No user-visible error — consistent behavior |

### Inherited Error Handling

The dashboard inherits all storage error handling from `PlanContext`:
- IndexedDB unavailability → localStorage fallback with warning banner
- Write failures on completion toggle → retry with error toast
- These are already implemented and require no dashboard-specific changes

## Testing Strategy

### Testing Framework

- **Unit & Property Tests**: Vitest + fast-check (existing setup)
- **Component Tests**: Vitest + React Testing Library (existing setup)
- **Property-Based Testing Library**: `@fast-check/vitest` (already installed)

### Property-Based Tests

Property-based tests validate the 12 correctness properties defined above. Each property test:
- Runs a minimum of 100 iterations with randomly generated inputs
- Is tagged with a comment referencing the design property
- Tag format: `// Feature: dashboard-home-page, Property {N}: {title}`

Key property test groups:
1. **Date filtering** (Property 1): Generate plans with sessions on various dates, verify filtering
2. **Sorting** (Property 2): Generate mixed-type session arrays, verify ordering invariant
3. **Pace formatting** (Property 3): Generate PaceTarget objects, verify format/parse round-trip
4. **Progress computation** (Properties 4-8): Generate plans with various completion states and dates, verify all metrics
5. **Upcoming days** (Properties 9-11): Generate plans and dates, verify day generation bounds and labels
6. **Visual uniqueness** (Property 12): Enumerate all session type pairs, verify style distinctness

### Generators (fast-check Arbitraries)

New generators needed for dashboard tests:
- `arbitraryDateInRange(start, end)` — generates ISO date strings within a plan's date range
- `arbitrarySessionsWithCompletions(dates)` — generates sessions with random completion states across given dates
- `arbitraryPaceTarget()` — generates valid PaceTarget objects with realistic pace values
- `arbitraryMixedTypeSessions()` — generates arrays of sessions with random types for sorting tests

Reuse existing generators from the half-marathon-training-planner tests:
- `arbitrarySession()` — valid Session objects
- `arbitraryTrainingPlan()` — full plan structures

### Unit Tests (Example-Based)

- Navigation: Dashboard renders at `/`, WeekView at `/week`, navigation links present
- Empty state: "Rest day" message when no sessions for today
- Session card click navigates to detail view
- Completion toggle dispatches correct action
- Edge case: today before plan start date
- Edge case: today after race date
- Edge case: exactly on race day (0 days remaining)

### Component Tests (React Testing Library)

- `DashboardView` renders all three sections
- `TodaySection` displays sessions in correct order
- `ProgressSummary` shows all required metrics
- `UpcomingSection` groups sessions by day with correct labels
- `DashboardSessionCard` shows pace for running sessions, hides for swim/strength
- Completion toggle visual states (filled checkmark vs unfilled circle)
- Responsive layout at 375px viewport width

### Test Configuration

Tests use the existing Vitest configuration. Property tests for the pure utility functions (`dashboardUtils.ts`) are the primary testing focus since they contain the core logic. Component tests verify integration between the utilities and React rendering.

