# Design Document: Monthly Calendar View

## Overview

The Monthly Calendar View adds an Outlook-style calendar grid to the existing Half Marathon Training Planner PWA. It provides a month-at-a-glance overview of training sessions displayed in a 7-column (Mon–Sun) grid, complementing the existing week-based list view. Users can see compact session indicators (colored dots), tap days for full details, drag sessions between days, navigate between months, and toggle between month/week views.

Key technical decisions:
- **Reuse existing @dnd-kit infrastructure** — The same DndContext, sensors (TouchSensor with 500ms delay, PointerSensor), and DragOverlay pattern from WeekView are adapted for the month grid
- **Extend PlanContext with new actions** — Add `SET_CURRENT_MONTH`, `SET_VIEW_MODE`, and `SET_SELECTED_DAY` actions to the existing reducer
- **CSS Grid layout** — A 7-column CSS Grid provides the calendar structure, naturally responsive within the 375–428px mobile viewport
- **Bottom sheet pattern for Day Detail** — A slide-up panel (similar to iOS native patterns) shows full session details for a tapped day, dismissible by swipe-down or close button
- **No new dependencies** — All functionality is achievable with existing libraries (React, @dnd-kit, idb, react-router-dom)

## Architecture

### High-Level Component Integration

```mermaid
graph TB
    subgraph "App Shell"
        Router[React Router]
        Layout[Layout]
        PlanCtx[PlanContext<br/>Extended State]
    end

    subgraph "View Layer"
        ViewToggle[ViewToggle]
        WeekView[WeekView<br/>Existing]
        MonthView[MonthView<br/>New]
    end

    subgraph "MonthView Components"
        MonthNav[MonthNavigation]
        CalGrid[CalendarGrid]
        DayCell[DayCell x 35-42]
        SessionDot[SessionIndicator]
        DayPanel[DayDetailPanel]
    end

    subgraph "Shared"
        DnD[DndProvider<br/>Reused]
        WorkoutCard[WorkoutCard<br/>Existing]
        Storage[Storage Layer]
    end

    Router --> Layout
    Layout --> ViewToggle
    ViewToggle --> WeekView
    ViewToggle --> MonthView
    MonthView --> MonthNav
    MonthView --> CalGrid
    CalGrid --> DayCell
    DayCell --> SessionDot
    MonthView --> DayPanel
    DayPanel --> WorkoutCard
    MonthView --> DnD
    PlanCtx --> MonthView
    PlanCtx --> WeekView
    PlanCtx --> Storage
```

### State Flow for Month View

```mermaid
sequenceDiagram
    participant User
    participant MonthView
    participant PlanContext
    participant Storage

    User->>MonthView: Navigate to month view
    MonthView->>PlanContext: Read plan + currentMonth
    PlanContext-->>MonthView: Plan data + month state
    MonthView->>MonthView: Compute grid dates & session map

    User->>MonthView: Tap day cell
    MonthView->>MonthView: Set selectedDay, open DayDetailPanel

    User->>MonthView: Long-press session indicator
    MonthView->>MonthView: Initiate drag (DndContext)
    User->>MonthView: Drop on target day
    MonthView->>PlanContext: dispatch(MOVE_SESSION)
    PlanContext->>Storage: Persist move
    PlanContext-->>MonthView: Updated plan state
    MonthView->>MonthView: Re-render grid with updated indicators
```

### Architectural Principles

1. **Shared state** — MonthView reads from the same PlanContext as WeekView. No data duplication.
2. **Computed views** — The month grid is derived from the plan's sessions by filtering on `scheduledDate`. No separate month-level data structure is stored.
3. **Consistent DnD behavior** — Same 500ms long-press activation, same DragOverlay pattern, same persistence flow as WeekView.
4. **Mobile-first layout** — CSS Grid with `minmax()` ensures cells meet 44×44px tap targets on 375px viewports.
5. **Progressive enhancement** — The view toggle persists preference to IndexedDB; defaults to WeekView if no preference exists.

## Components and Interfaces

### New Component Hierarchy

```mermaid
graph TD
    MonthView[MonthView]
    MonthView --> MonthNavigation[MonthNavigation]
    MonthView --> CalendarGrid[CalendarGrid]
    MonthView --> DayDetailPanel[DayDetailPanel]

    CalendarGrid --> DayHeaders[DayHeaders]
    CalendarGrid --> DayCell[DayCell x N]
    DayCell --> SessionIndicator[SessionIndicator]

    DayDetailPanel --> WorkoutCard[WorkoutCard<br/>Existing]
    DayDetailPanel --> CompletionToggle[CompletionToggle]

    ViewToggle[ViewToggle<br/>Shared]
```

### Component Specifications

#### MonthView

The top-level container for the monthly calendar. Manages month state, selected day, and coordinates between the grid and detail panel.

```typescript
interface MonthViewProps {
  // No props — reads from PlanContext
}

// Internal state
interface MonthViewState {
  currentMonth: { year: number; month: number }; // 0-indexed month
  selectedDay: string | null; // ISO date or null
  isDayPanelOpen: boolean;
}
```

#### MonthNavigation

Header with month/year label and forward/back controls. Constrains navigation to the training plan date range.

```typescript
interface MonthNavigationProps {
  year: number;
  month: number; // 0-indexed
  canGoBack: boolean;
  canGoForward: boolean;
  onPrevious: () => void;
  onNext: () => void;
}
```

#### CalendarGrid

Renders the 7-column grid with day headers and DayCell components. Computes leading/trailing days to fill complete rows.

```typescript
interface CalendarGridProps {
  year: number;
  month: number; // 0-indexed
  sessions: Session[]; // All sessions in the plan
  selectedDay: string | null;
  planStartDate: string; // ISO date
  planEndDate: string; // ISO date (race date)
  onDayTap: (date: string) => void;
}
```

#### DayCell

A single cell in the calendar grid. Acts as a droppable target for @dnd-kit. Displays day number and session indicators.

```typescript
interface DayCellProps {
  date: string; // ISO date
  dayNumber: number;
  isCurrentMonth: boolean;
  isToday: boolean;
  isWithinPlan: boolean;
  isSelected: boolean;
  sessions: Session[];
  onTap: (date: string) => void;
}
```

#### SessionIndicator

A compact colored dot representing a session within a DayCell. Acts as a draggable source for @dnd-kit.

```typescript
interface SessionIndicatorProps {
  session: Session;
  isDragging?: boolean;
}

// Color mapping
const SESSION_COLORS: Record<string, string> = {
  running: '#4CAF50',   // Green for all running types
  swim: '#2196F3',      // Blue
  strength: '#FF9800',  // Orange
};

function getSessionColorCategory(type: SessionType): string {
  if (['easy_run', 'long_run', 'interval', 'tempo', 'threshold', 'recovery_run'].includes(type)) {
    return 'running';
  }
  return type; // 'swim' or 'strength'
}
```

#### DayDetailPanel

A bottom-sheet style panel that slides up when a day is tapped. Shows full session details using existing WorkoutCard components.

```typescript
interface DayDetailPanelProps {
  date: string; // ISO date
  sessions: Session[];
  isOpen: boolean;
  onClose: () => void;
  onToggleCompletion: (sessionId: string) => void;
}
```

#### ViewToggle

A shared control (rendered in Layout or header area) that switches between MonthView and WeekView.

```typescript
interface ViewToggleProps {
  currentView: 'month' | 'week';
  onToggle: (view: 'month' | 'week') => void;
}
```

### Extended State Management

New actions added to the existing PlanContext reducer:

```typescript
// Additional actions for monthly view
type PlanAction =
  | { type: 'LOAD_PLAN'; plan: TrainingPlan }
  | { type: 'MOVE_SESSION'; sessionId: string; newDate: string }
  | { type: 'TOGGLE_COMPLETION'; sessionId: string }
  | { type: 'SET_CURRENT_WEEK'; weekNumber: number }
  | { type: 'SET_CURRENT_MONTH'; year: number; month: number }
  | { type: 'SET_VIEW_MODE'; mode: 'month' | 'week' }
  | { type: 'SET_SELECTED_DAY'; date: string | null }
  | { type: 'STORAGE_ERROR'; error: string }
  | { type: 'STORAGE_WARNING'; message: string };

// Extended state
interface PlanState {
  plan: TrainingPlan | null;
  currentWeekNumber: number;
  currentMonth: { year: number; month: number };
  viewMode: 'month' | 'week';
  selectedDay: string | null;
  storageType: 'indexeddb' | 'localstorage';
  storageError: string | null;
  storageWarning: string | null;
  isLoading: boolean;
}
```

### Drag-and-Drop Integration

The MonthView reuses the existing `DndProvider` component with minor adaptations:

1. **Droppable targets** — Each `DayCell` registers as a droppable with its ISO date as the ID (same pattern as `DayColumn` in WeekView)
2. **Draggable sources** — Each `SessionIndicator` registers as a draggable with the session ID (same as `WorkoutCard` in WeekView)
3. **Validation on drop** — Before dispatching `MOVE_SESSION`, validate that the target date falls within the training plan date range
4. **DragOverlay** — Shows a compact session indicator (dot + type label) during drag, following the touch point

```typescript
// Drop validation logic
function isValidDropTarget(date: string, planStartDate: string, planEndDate: string): boolean {
  return date >= planStartDate && date <= planEndDate;
}
```

### Utility Functions

```typescript
// Calendar grid computation
interface CalendarDay {
  date: string;        // ISO date
  dayNumber: number;   // 1-31
  isCurrentMonth: boolean;
  isToday: boolean;
  isWithinPlan: boolean;
}

function getCalendarDays(year: number, month: number, planStart: string, planEnd: string): CalendarDay[];

// Session lookup by date (memoized)
function buildSessionMap(sessions: Session[]): Map<string, Session[]>;

// Month boundary checks
function getMonthRange(planStart: string, planEnd: string): { minMonth: { year: number; month: number }; maxMonth: { year: number; month: number } };
```

## Data Models

### No New Persistent Data Structures

The monthly view is a pure presentation layer over existing data. No new IndexedDB object stores or data schemas are needed. All data is derived from the existing `TrainingPlan` structure.

### View Preference Storage

A single new key is added to the existing `metadata` object store in IndexedDB:

| Key | Value Type | Description |
|---|---|---|
| `viewPreference` | `'month' \| 'week'` | User's last selected view mode |

### Computed Data Structures (In-Memory Only)

```typescript
// Session map for O(1) lookup by date
type SessionsByDate = Map<string, Session[]>;

// Calendar grid model (recomputed on month change)
interface MonthGridModel {
  year: number;
  month: number; // 0-indexed
  days: CalendarDay[];
  totalRows: number; // 5 or 6
}

// Day detail model
interface DayDetailModel {
  date: string;
  formattedDate: string; // e.g., "Monday, May 18, 2026"
  sessions: Session[]; // Ordered: running first, then swim, then strength
}
```

### Session Ordering in Day Detail

Sessions within a day are sorted by type priority for display in the DayDetailPanel:

```typescript
const TYPE_PRIORITY: Record<SessionType, number> = {
  easy_run: 1,
  long_run: 2,
  interval: 3,
  tempo: 4,
  threshold: 5,
  recovery_run: 6,
  swim: 7,
  strength: 8,
};

function sortSessionsByType(sessions: Session[]): Session[] {
  return [...sessions].sort((a, b) => TYPE_PRIORITY[a.type] - TYPE_PRIORITY[b.type]);
}
```

### Calendar Grid Computation

The grid always starts on Monday and ends on Sunday. For a given month:

1. Find the first day of the month
2. Determine which Monday starts the grid (may be in the previous month)
3. Fill rows until the last day of the month is included, ending on Sunday
4. This produces 5 or 6 rows (35 or 42 cells)

```typescript
function getCalendarDays(year: number, month: number, planStart: string, planEnd: string): CalendarDay[] {
  const firstOfMonth = new Date(year, month, 1);
  // getDay() returns 0=Sun, adjust to Mon=0
  const startDayOfWeek = (firstOfMonth.getDay() + 6) % 7; // 0=Mon, 6=Sun
  
  // Grid starts this many days before the 1st
  const gridStart = new Date(year, month, 1 - startDayOfWeek);
  
  const days: CalendarDay[] = [];
  const today = getISODateString(new Date());
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  
  // Generate 6 rows (42 days) max, but can stop at 5 rows if month fits
  const totalCells = startDayOfWeek + daysInMonth > 35 ? 42 : 35;
  
  for (let i = 0; i < totalCells; i++) {
    const d = new Date(gridStart);
    d.setDate(gridStart.getDate() + i);
    const isoDate = getISODateString(d);
    
    days.push({
      date: isoDate,
      dayNumber: d.getDate(),
      isCurrentMonth: d.getMonth() === month && d.getFullYear() === year,
      isToday: isoDate === today,
      isWithinPlan: isoDate >= planStart && isoDate <= planEnd,
    });
  }
  
  return days;
}
```


## Correctness Properties

*A property is a characteristic or behavior that should hold true across all valid executions of a system — essentially, a formal statement about what the system should do. Properties serve as the bridge between human-readable specifications and machine-verifiable correctness guarantees.*

### Property 1: Calendar grid structural correctness

*For any* valid year and month (0–11), the `getCalendarDays` function SHALL return an array whose length is divisible by 7 (either 35 or 42), where the first element's date falls on a Monday, every day of the target month (1 through the last day) appears exactly once with `isCurrentMonth === true`, and all other days have `isCurrentMonth === false`.

**Validates: Requirements 1.1, 1.2, 1.3, 1.6**

### Property 2: Session grouping by date

*For any* array of sessions with arbitrary `scheduledDate` values, the `buildSessionMap` function SHALL produce a Map where the sessions for each date key are exactly the sessions whose `scheduledDate` matches that key, and the total count of sessions across all map values equals the input array length.

**Validates: Requirements 2.1, 2.6**

### Property 3: Overflow indicator logic

*For any* day cell with N sessions (N ≥ 0), the rendering logic SHALL display `min(N, 3)` session indicators and, if N > 3, an overflow label showing the value `N - 3`. If N ≤ 3, no overflow label is shown.

**Validates: Requirements 2.4**

### Property 4: Today highlighting correctness

*For any* month grid, exactly one day SHALL have `isToday === true` if and only if the current date falls within the grid's date range. If the current date is not within the grid's date range, all days SHALL have `isToday === false`.

**Validates: Requirements 3.1, 3.2**

### Property 5: Month navigation arithmetic

*For any* month represented as `{ year, month }`, navigating forward SHALL produce the next calendar month (month + 1, wrapping to January of year + 1 when month is December), and navigating backward SHALL produce the previous calendar month (month - 1, wrapping to December of year - 1 when month is January). Navigating forward then backward (or backward then forward) SHALL return to the original month.

**Validates: Requirements 4.2, 4.3**

### Property 6: Navigation boundary constraint

*For any* training plan with start date S and end date E, the `getMonthRange` function SHALL return a min month containing S and a max month containing E, such that all months between min and max (inclusive) overlap with the plan date range, and months outside this range do not overlap.

**Validates: Requirements 4.6, 4.7**

### Property 7: Session type sort ordering

*For any* array of sessions with mixed types, `sortSessionsByType` SHALL return a new array where all running-type sessions (easy_run, long_run, interval, tempo, threshold, recovery_run) appear before all swim sessions, and all swim sessions appear before all strength sessions. Within each category, relative order is preserved.

**Validates: Requirements 5.1**

### Property 8: Date formatting round-trip

*For any* valid ISO date string within the plan range, the `formatDayDetailDate` function SHALL produce a string containing the correct day-of-week name, month name, day number, and year, such that parsing the components back yields the original date.

**Validates: Requirements 5.3**

### Property 9: Drop target validation

*For any* ISO date string and *for any* plan with start date S and end date E, `isValidDropTarget(date, S, E)` SHALL return `true` if and only if `date >= S` and `date <= E`. Dates before S or after E SHALL return `false`.

**Validates: Requirements 6.3, 6.5, 6.6, 8.1, 8.2, 8.3**

### Property 10: Week-to-month derivation

*For any* valid week number within the training plan, deriving the month from that week's start date SHALL produce a month whose calendar grid contains that week's start date.

**Validates: Requirements 7.2**

### Property 11: Day-to-week derivation

*For any* date within the training plan date range, deriving the week number from that date SHALL produce a week whose start date ≤ the given date and whose end date ≥ the given date.

**Validates: Requirements 7.3, 7.7**

## Error Handling

### Drag-and-Drop Errors (Month View Specific)

| Error Condition | Handling Strategy | User Feedback |
|---|---|---|
| Drop on day outside plan range | Cancel drag via `isValidDropTarget` check, return to origin | Session indicator animates back; no state change |
| Drop on adjacent-month day outside plan range | Same as above — leading/trailing days outside plan are invalid targets | Muted cell appearance signals non-droppable |
| Drop on non-cell area (header, navigation) | @dnd-kit returns `over === null`, cancel handler fires | Session returns to origin |
| Touch interrupted during drag (incoming call, notification) | @dnd-kit `onDragCancel` fires, state unchanged | Session returns to origin |
| Persistence failure after successful drop | Retry write up to 3 times (existing pattern), revert move on failure | Error toast: "Failed to save change" + session returns to origin |

### Day Detail Panel Errors

| Error Condition | Handling Strategy | User Feedback |
|---|---|---|
| Completion toggle persistence failure | Same retry pattern as existing toggle | Error toast, but UI state already updated optimistically |
| Panel opened for date with stale data | Panel reads from PlanContext (always current) | No stale data possible — reactive binding |

### Navigation Errors

| Error Condition | Handling Strategy | User Feedback |
|---|---|---|
| Attempt to navigate beyond plan range | `canGoBack`/`canGoForward` props disable buttons | Disabled button appearance; swipe gesture ignored |
| View preference persistence failure | Silently fail — preference is non-critical | No user feedback; defaults to week view on next launch |

### State Synchronization

| Error Condition | Handling Strategy | User Feedback |
|---|---|---|
| Session moved in WeekView, then user switches to MonthView | Both views read from same PlanContext — always consistent | No issue; grid reflects current state |
| Day panel open when session is moved via external action | Panel re-renders reactively from context | Panel updates automatically |

## Testing Strategy

### Testing Framework

- **Unit & Integration Tests**: Vitest (existing)
- **Property-Based Tests**: fast-check via `@fast-check/vitest` (existing dependency)
- **Component Tests**: Vitest + React Testing Library (existing)

### Property-Based Tests (fast-check)

Property-based tests validate the 11 correctness properties defined above. Each property test:
- Runs a minimum of 100 iterations with randomly generated inputs
- Is tagged with a comment referencing the design property
- Tag format: `// Feature: monthly-calendar-view, Property {N}: {title}`

Key property test groups:

1. **Calendar grid computation** (Properties 1, 4): Generate random year/month pairs, verify grid structure, day counts, Monday start, isCurrentMonth flags, and isToday correctness.
2. **Session map and overflow** (Properties 2, 3): Generate random session arrays with various dates, verify grouping correctness and overflow indicator logic.
3. **Navigation arithmetic** (Properties 5, 6): Generate random months and plan date ranges, verify forward/backward navigation and boundary constraints.
4. **Session sorting** (Property 7): Generate random session arrays with mixed types, verify type-priority ordering is maintained.
5. **Date formatting** (Property 8): Generate random ISO dates, verify formatted output contains correct components.
6. **Drop validation** (Property 9): Generate random dates and plan ranges, verify boolean result matches range inclusion.
7. **View derivation** (Properties 10, 11): Generate random week numbers and dates within plan, verify bidirectional derivation correctness.

### Generators (fast-check Arbitraries)

```typescript
// Generate valid year/month pairs
const arbitraryYearMonth = () => fc.record({
  year: fc.integer({ min: 2020, max: 2030 }),
  month: fc.integer({ min: 0, max: 11 }),
});

// Generate ISO date strings within a range
const arbitraryISODate = (start: string, end: string) =>
  fc.integer({ min: dateToEpoch(start), max: dateToEpoch(end) })
    .map(epoch => epochToISO(epoch));

// Generate random sessions with valid types and dates
const arbitrarySession = () => fc.record({
  id: fc.uuid(),
  type: fc.constantFrom('easy_run', 'long_run', 'interval', 'tempo', 'threshold', 'recovery_run', 'swim', 'strength'),
  scheduledDate: arbitraryISODate('2026-05-12', '2026-09-19'),
  isCompleted: fc.boolean(),
  // ... other required fields
});

// Generate arrays of sessions
const arbitrarySessions = () => fc.array(arbitrarySession(), { minLength: 0, maxLength: 30 });

// Generate plan date ranges
const arbitraryPlanRange = () => fc.tuple(
  arbitraryISODate('2025-01-01', '2026-12-31'),
  arbitraryISODate('2025-01-01', '2026-12-31'),
).filter(([s, e]) => s <= e);
```

### Unit Tests (Vitest)

Focused on specific examples and edge cases:
- Calendar grid for months with exactly 28 days (February non-leap) — produces 4 or 5 rows
- Calendar grid for months starting on Monday (no leading days from previous month)
- Calendar grid for months starting on Sunday (6 leading days)
- Session overflow with exactly 3 sessions (no overflow label)
- Session overflow with exactly 4 sessions (overflow shows "+1")
- Drop target at exact plan boundaries (start date valid, day before invalid)
- Month navigation at December→January year boundary
- View toggle with no persisted preference (defaults to week)
- Day detail panel dismiss on month navigation
- Sort stability for sessions of the same type

### Integration Tests (Vitest + React Testing Library)

- Full month grid render with sessions from PlanContext
- Day cell tap → panel opens with correct sessions
- Panel dismiss via close button and swipe-down gesture
- Drag session from one day cell to another → state updates in both cells
- Drag session to out-of-plan day → cancelled, no state change
- View toggle: month → week preserves selected day context
- View toggle: week → month shows correct month
- Month navigation via button taps and swipe gestures
- Completion toggle in day panel updates grid indicator

### Test Configuration

Property tests use the existing Vitest + fast-check setup:

```typescript
import { test } from '@fast-check/vitest';
import fc from 'fast-check';

// Feature: monthly-calendar-view, Property 1: Calendar grid structural correctness
test.prop([arbitraryYearMonth()])('calendar grid has correct structure', ({ year, month }) => {
  const days = getCalendarDays(year, month, '2026-05-12', '2026-09-19');
  expect(days.length % 7).toBe(0);
  // First day is Monday
  const firstDate = new Date(days[0].date + 'T00:00:00');
  expect(firstDate.getDay()).toBe(1); // Monday
  // All days of month present
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const currentMonthDays = days.filter(d => d.isCurrentMonth);
  expect(currentMonthDays.length).toBe(daysInMonth);
});
```
