# Design Document: Training Lifecycle Management

## Overview

Training Lifecycle Management extends the half-marathon training planner PWA with schedule flexibility, training intelligence, post-session feedback, health signal tracking, and quality-of-life features. The design builds on the existing multi-plan architecture (PlanEntry[], useReducer-based PlanContext, IndexedDB via `idb`) and introduces seven new services, expanded state management, additional IndexedDB stores, and new UI components.

The core design philosophy is:
- **Pure logic services** — All computation (load calculation, volume tracking, schedule adjustment) lives in stateless, testable service modules
- **Reducer-driven state** — New actions flow through the existing `planReducer` pattern with persistence side-effects in the provider
- **Undo via command pattern** — A dedicated UndoManager captures reversible mutations as command objects on a bounded stack
- **Progressive enhancement** — Health tracking and surveys are optional; the app remains fully functional without them

## Architecture

```mermaid
graph TD
    subgraph UI Layer
        DV[DashboardView]
        WV[WeekView]
        MV[MonthView]
        SC[SurveyCollector]
        HI[HealthInput]
        WN[WeeklyNotesPanel]
        LP[LimitedPeriodPicker]
        IM[InjuryModeDialog]
        UB[UndoButton]
        CE[CalendarExportButton]
        VT[VolumeChart]
        LI[LoadIndicator]
        MA[MissedSessionAdvisor]
    end

    subgraph State Layer
        PC[PlanContext / useReducer]
        UM[UndoManager]
    end

    subgraph Service Layer
        SA[ScheduleAdjuster]
        LC[LoadCalculator]
        VTR[VolumeTracker]
        SAD[SessionAdvisor]
        CEX[CalendarExporter]
        HM[HealthMonitor]
        PM[PlanManager]
    end

    subgraph Storage Layer
        IDB[(IndexedDB)]
        LS[(localStorage fallback)]
    end

    DV --> PC
    WV --> PC
    MV --> PC
    SC --> PC
    HI --> PC
    WN --> PC
    LP --> PC
    IM --> PC
    UB --> UM
    CE --> CEX
    VT --> VTR
    LI --> LC
    MA --> SAD

    PC --> SA
    PC --> PM
    PC --> UM
    UM --> PC

    SA --> IDB
    PM --> IDB
    VTR --> IDB
    LC --> IDB
    SAD --> PC
    HM --> IDB
    CEX -.-> |generates file| DV
```

### Key Architectural Decisions

1. **Services are pure functions** — `LoadCalculator`, `VolumeTracker`, `ScheduleAdjuster`, and `SessionAdvisor` accept data as arguments and return results. They do not hold state or access storage directly. The PlanContext provider orchestrates data flow between storage and services.

2. **UndoManager uses a command stack** — Rather than storing full state snapshots (which would be expensive with large plans), the UndoManager stores inverse operations. Each undoable action records the minimal data needed to reverse it.

3. **CalendarExporter is stateless** — It receives a `TrainingPlan` and produces an `.ics` string. No storage interaction needed.

4. **HealthMonitor is a storage accessor** — It provides CRUD for HealthEntry records and computes trend data (rolling averages, anomaly detection) as pure functions over the entry array.

5. **Existing `PlanAdjustment` type is reused** — The types already define `PlanAdjustment` with reasons including `'injury'`, `'holiday'`, `'missed_sessions'`, and `'manual'`. New services persist adjustments using this existing type.

## Components and Interfaces

### New Services

#### ScheduleAdjuster (`src/services/scheduleAdjuster.ts`)

```typescript
export interface SkipWeekOptions {
  weekNumber: number;
  reason: AdjustmentReason;
  shiftRemaining: boolean;
}

export interface LimitedPeriodOptions {
  startDate: string;
  endDate: string;
}

export interface InjuryModeOptions {
  pauseDate: string;
  expectedReturnDate: string;
}

export interface RampBackProtocol {
  week1VolumePercent: number; // 50
  week2VolumePercent: number; // 75
  adjustedWeeks: WeekPlan[];
}

export function skipWeek(plan: TrainingPlan, options: SkipWeekOptions): {
  updatedPlan: TrainingPlan;
  adjustment: PlanAdjustment;
  warning?: string; // race date conflict
};

export function setLimitedPeriod(plan: TrainingPlan, options: LimitedPeriodOptions): {
  updatedPlan: TrainingPlan;
  warning?: string; // race week overlap
};

export function removeLimitedPeriod(plan: TrainingPlan, options: LimitedPeriodOptions): TrainingPlan;

export function activateInjuryMode(plan: TrainingPlan, options: InjuryModeOptions): {
  updatedPlan: TrainingPlan;
  adjustment: PlanAdjustment;
};

export function generateRampBack(
  plan: TrainingPlan,
  actualReturnDate: string,
  pauseDate: string
): RampBackProtocol;

export function shiftSessionsForward(plan: TrainingPlan, fromDate: string, days: number): TrainingPlan;
```

#### LoadCalculator (`src/services/loadCalculator.ts`)

```typescript
export interface ACWRResult {
  value: number;
  zone: 'green' | 'amber' | 'red';
  warning?: string;
  acuteLoad: number;   // 7-day total km
  chronicLoad: number; // 28-day average weekly km
}

export function calculateACWR(
  activities: ActivityData[],
  today: string,
  currentBlock?: TrainingBlock
): ACWRResult;

export function getACWRZone(acwr: number, isTaper: boolean): 'green' | 'amber' | 'red';
```

#### VolumeTracker (`src/services/volumeTracker.ts`)

```typescript
export interface WeeklyVolumeData {
  weekNumber: number;
  startDate: string;
  plannedKm: number;
  actualKm: number;
  percentOfPlanned: number;
  warning?: 'over_training' | 'under_training';
}

export function computeWeeklyVolume(
  week: WeekPlan,
  activities: ActivityData[]
): WeeklyVolumeData;

export function computeVolumeHistory(
  plan: TrainingPlan,
  activities: ActivityData[],
  today: string,
  weeksBack: number
): WeeklyVolumeData[];
```

#### SessionAdvisor (`src/services/sessionAdvisor.ts`)

```typescript
export interface RescheduleSuggestion {
  date: string;
  reason: string;
  conflictLevel: 'none' | 'low' | 'medium';
}

export type KeyWorkoutType = 'long_run' | 'interval' | 'tempo' | 'threshold';

export function isKeyWorkout(session: Session): boolean;

export function generateRescheduleSuggestions(
  missedSession: Session,
  plan: TrainingPlan,
  today: string,
  maxDaysAhead?: number // default 3
): RescheduleSuggestion[];
```

#### UndoManager (`src/services/undoManager.ts`)

```typescript
export type UndoableActionType =
  | 'DELETE_SESSION'
  | 'TOGGLE_COMPLETION'
  | 'MOVE_SESSION'
  | 'SKIP_WEEK'
  | 'DELETE_ACTIVITY';

export interface UndoEntry {
  id: string;
  actionType: UndoableActionType;
  timestamp: string;
  inverseAction: PlanAction; // The action that reverses this operation
  description: string;       // Human-readable description for UI
}

export interface UndoStack {
  entries: UndoEntry[];
  maxSize: number; // 10
}

export function createUndoStack(): UndoStack;
export function pushUndo(stack: UndoStack, entry: UndoEntry): UndoStack;
export function popUndo(stack: UndoStack): { entry: UndoEntry | null; stack: UndoStack };
export function canUndo(stack: UndoStack): boolean;
export function buildInverseAction(action: PlanAction, stateBefore: PlanState): UndoEntry | null;
```

#### CalendarExporter (`src/services/calendarExporter.ts`)

```typescript
export interface ICSEvent {
  uid: string;
  dtstart: string; // YYYYMMDD format
  dtend: string;
  summary: string;
  description: string;
  duration: string; // ISO 8601 duration e.g. PT60M
}

export function generateICS(plan: TrainingPlan, today: string): string;
export function sessionToICSEvent(session: Session): ICSEvent;
export function downloadICSFile(icsContent: string, planId: string): void;
```

#### HealthMonitor (`src/services/healthMonitor.ts`)

```typescript
export interface HRTrend {
  entries: HealthEntry[];
  rollingAverage7Day: number;
  isElevated: boolean;
  elevationBpm?: number;
}

export interface WeightTrend {
  entries: HealthEntry[];
  currentWeight?: number;
  changeFromStart?: number;
}

export function computeHRTrend(entries: HealthEntry[], today: string): HRTrend;
export function computeWeightTrend(entries: HealthEntry[], today: string): WeightTrend;
export function isHRAlertTriggered(entries: HealthEntry[], today: string): boolean;
```

### New UI Components

| Component | Location | Purpose |
|-----------|----------|---------|
| `SurveyCollector` | `src/components/SurveyCollector.tsx` | Post-session survey modal (feeling, pain, intensity) |
| `WeeklyNotesPanel` | `src/components/WeeklyNotesPanel.tsx` | Weekly journal input with ratings |
| `VolumeChart` | `src/components/VolumeChart.tsx` | 4-week planned vs actual volume bar chart |
| `LoadIndicator` | `src/components/LoadIndicator.tsx` | ACWR badge with color coding |
| `MissedSessionAdvisor` | `src/components/MissedSessionAdvisor.tsx` | Reschedule suggestion cards |
| `LimitedPeriodPicker` | `src/components/LimitedPeriodPicker.tsx` | Date range picker for travel/holiday |
| `InjuryModeDialog` | `src/components/InjuryModeDialog.tsx` | Injury pause activation with return date |
| `HealthInputPanel` | `src/components/HealthInputPanel.tsx` | Daily HR and weight entry |
| `HRTrendChart` | `src/components/HRTrendChart.tsx` | 28-day resting HR line chart |
| `WeightTrendChart` | `src/components/WeightTrendChart.tsx` | 28-day weight line chart |
| `UndoButton` | `src/components/UndoButton.tsx` | Floating undo control |
| `CalendarExportButton` | `src/components/CalendarExportButton.tsx` | Export .ics trigger |
| `SkipWeekDialog` | `src/components/SkipWeekDialog.tsx` | Week skip confirmation with shift option |
| `SessionNotesPreview` | `src/components/SessionNotesPreview.tsx` | Truncated notes on calendar cards |

### State Management Changes

#### New Actions

```typescript
// Add to PlanAction union type in src/types/index.ts
| { type: 'SKIP_WEEK'; weekNumber: number; reason: AdjustmentReason; shiftRemaining: boolean }
| { type: 'ACTIVATE_INJURY_MODE'; pauseDate: string; expectedReturnDate: string }
| { type: 'DEACTIVATE_INJURY_MODE'; actualReturnDate: string }
| { type: 'SET_LIMITED_PERIOD'; startDate: string; endDate: string }
| { type: 'REMOVE_LIMITED_PERIOD'; startDate: string; endDate: string }
| { type: 'RECALCULATE_PLAN' }
| { type: 'SAVE_SURVEY'; survey: SessionSurvey }
| { type: 'LOAD_SURVEYS'; surveys: SessionSurvey[] }
| { type: 'SAVE_WEEKLY_NOTE'; note: WeeklyNote }
| { type: 'LOAD_WEEKLY_NOTES'; notes: WeeklyNote[] }
| { type: 'SAVE_HEALTH_ENTRY'; entry: HealthEntry }
| { type: 'LOAD_HEALTH_ENTRIES'; entries: HealthEntry[] }
| { type: 'SAVE_ADJUSTMENT'; adjustment: PlanAdjustment }
| { type: 'LOAD_ADJUSTMENTS'; adjustments: PlanAdjustment[] }
| { type: 'UNDO' }
| { type: 'ACCEPT_RESCHEDULE'; sessionId: string; newDate: string }
| { type: 'DECLINE_RESCHEDULE'; sessionId: string }
| { type: 'SET_WEIGHT_TRACKING_ENABLED'; enabled: boolean }
```

#### New State Fields

```typescript
// Add to PlanState interface
export interface PlanState {
  // ... existing fields ...
  surveys: SessionSurvey[];
  weeklyNotes: WeeklyNote[];
  healthEntries: HealthEntry[];
  adjustments: PlanAdjustment[];
  undoStack: UndoStack;
  injuryMode: {
    isActive: boolean;
    pauseDate?: string;
    expectedReturnDate?: string;
  };
  weightTrackingEnabled: boolean;
}
```

## Data Models

### New IndexedDB Stores (DB_VERSION bump to 4)

```typescript
interface TrainingPlannerDB {
  // ... existing stores ...
  surveys: {
    key: string;
    value: SessionSurvey;
    indexes: {
      sessionId: string;
      recordedDate: string;
    };
  };
  weeklyNotes: {
    key: string;
    value: WeeklyNote;
    indexes: {
      weekNumber: number;
      planId: string;
    };
  };
  healthEntries: {
    key: string;
    value: HealthEntry;
    indexes: {
      date: string;
    };
  };
  adjustments: {
    key: string;
    value: PlanAdjustment;
    indexes: {
      planId: string;
      date: string;
    };
  };
}
```

### Storage Service Extensions

```typescript
// Add to StorageService interface
export interface StorageService {
  // ... existing methods ...
  
  // Surveys
  saveSurvey(survey: SessionSurvey): Promise<void>;
  getSurveys(): Promise<SessionSurvey[]>;
  getSurveyForSession(sessionId: string): Promise<SessionSurvey | null>;
  
  // Weekly Notes
  saveWeeklyNote(note: WeeklyNote): Promise<void>;
  getWeeklyNotes(planId: string): Promise<WeeklyNote[]>;
  
  // Health Entries
  saveHealthEntry(entry: HealthEntry): Promise<void>;
  getHealthEntries(): Promise<HealthEntry[]>;
  
  // Adjustments
  saveAdjustment(adjustment: PlanAdjustment): Promise<void>;
  getAdjustments(planId: string): Promise<PlanAdjustment[]>;
}
```

### Data Flow: Skip Week

```mermaid
sequenceDiagram
    participant User
    participant SkipWeekDialog
    participant PlanContext
    participant UndoManager
    participant ScheduleAdjuster
    participant Storage

    User->>SkipWeekDialog: Selects week, chooses "Skip"
    SkipWeekDialog->>PlanContext: dispatch(SKIP_WEEK)
    PlanContext->>UndoManager: buildInverseAction(action, state)
    UndoManager-->>PlanContext: UndoEntry (restore skipped sessions)
    PlanContext->>ScheduleAdjuster: skipWeek(plan, options)
    ScheduleAdjuster-->>PlanContext: { updatedPlan, adjustment, warning? }
    PlanContext->>PlanContext: Update state with new plan
    PlanContext->>Storage: savePlanEntry(updatedEntry)
    PlanContext->>Storage: saveAdjustment(adjustment)
    alt Warning exists
        PlanContext-->>SkipWeekDialog: Display race date conflict warning
    end
```

### Data Flow: ACWR Calculation

```mermaid
sequenceDiagram
    participant DashboardView
    participant LoadIndicator
    participant LoadCalculator
    participant PlanState

    DashboardView->>PlanState: Read activities[], plan
    DashboardView->>LoadCalculator: calculateACWR(activities, today, currentBlock)
    LoadCalculator->>LoadCalculator: Sum 7-day distances (acute)
    LoadCalculator->>LoadCalculator: Average 4x7-day distances (chronic)
    LoadCalculator->>LoadCalculator: Compute ratio, determine zone
    LoadCalculator-->>DashboardView: ACWRResult
    DashboardView->>LoadIndicator: Render with zone color + value
```

### Data Flow: Post-Session Survey

```mermaid
sequenceDiagram
    participant User
    participant WorkoutCard
    participant SurveyCollector
    participant PlanContext
    participant Storage

    User->>WorkoutCard: Marks session complete
    WorkoutCard->>PlanContext: dispatch(TOGGLE_COMPLETION)
    PlanContext-->>SurveyCollector: Show survey prompt
    User->>SurveyCollector: Fills feeling, pain, intensity
    SurveyCollector->>PlanContext: dispatch(SAVE_SURVEY, survey)
    PlanContext->>Storage: saveSurvey(survey)
    alt Pain >= 3 for 2 consecutive sessions
        SurveyCollector-->>User: Suggest reducing intensity
    end
```

### Data Flow: Undo

```mermaid
sequenceDiagram
    participant User
    participant UndoButton
    participant PlanContext
    participant UndoManager
    participant Storage

    User->>UndoButton: Clicks Undo
    UndoButton->>PlanContext: dispatch(UNDO)
    PlanContext->>UndoManager: popUndo(stack)
    UndoManager-->>PlanContext: { entry, stack }
    PlanContext->>PlanContext: dispatch(entry.inverseAction)
    PlanContext->>Storage: Persist restored state
    PlanContext->>PlanContext: Update undoStack in state
```

## Correctness Properties

*A property is a characteristic or behavior that should hold true across all valid executions of a system — essentially, a formal statement about what the system should do. Properties serve as the bridge between human-readable specifications and machine-verifiable correctness guarantees.*

### Property 1: Skip week marks all sessions as skipped

*For any* valid TrainingPlan and any week number within that plan, calling `skipWeek` SHALL result in all sessions in that week being marked as skipped, and a PlanAdjustment record being produced with the specified reason.

**Validates: Requirements 1.1, 1.4**

### Property 2: Shift after skip moves all subsequent sessions forward by 7 days

*For any* valid TrainingPlan and any skipped week with `shiftRemaining=true`, all sessions in weeks after the skipped week SHALL have their `scheduledDate` incremented by exactly 7 days compared to their original dates.

**Validates: Requirements 1.2**

### Property 3: Skip without shift preserves subsequent session dates

*For any* valid TrainingPlan and any skipped week with `shiftRemaining=false`, all sessions in weeks after the skipped week SHALL retain their original `scheduledDate` values unchanged.

**Validates: Requirements 1.3**

### Property 4: Race date conflict warning on shift overflow

*For any* valid TrainingPlan where shifting remaining weeks after a skip would cause sessions to extend beyond the `raceDate`, the `skipWeek` function SHALL return a warning string. Conversely, when shifted sessions do not exceed the race date, no warning SHALL be returned.

**Validates: Requirements 1.5**

### Property 5: Ramp-back protocol produces correct volume percentages

*For any* valid TrainingPlan with an injury pause, the generated ramp-back protocol SHALL produce week 1 volume at 50% (±1km rounding) and week 2 volume at 75% (±1km rounding) of the pre-pause weekly volume, regardless of whether the return is on the expected date or earlier.

**Validates: Requirements 2.3, 2.5**

### Property 6: Injury mode shifts sessions by pause duration

*For any* valid TrainingPlan and any pause period of N days, activating injury mode SHALL shift all sessions after the pause date forward by exactly N days, and produce a PlanAdjustment with reason "injury".

**Validates: Requirements 2.4, 2.6**

### Property 7: Limited period restricts session types

*For any* valid TrainingPlan and any date range set as a limited period, all weeks overlapping that range SHALL have `isLimitedPeriod=true` and SHALL contain only sessions of type `easy_run` or `recovery_run`.

**Validates: Requirements 3.1, 3.2**

### Property 8: Limited period round-trip restores original plan

*For any* valid TrainingPlan, applying a limited period and then removing it SHALL produce a plan equivalent to the original (all sessions restored, all `isLimitedPeriod` flags cleared).

**Validates: Requirements 3.3**

### Property 9: Limited period race week warning

*For any* valid TrainingPlan and any limited period date range, a warning SHALL be returned if and only if the limited period overlaps the week containing the `raceDate`.

**Validates: Requirements 3.5**

### Property 10: Reschedule suggestions are within 3 days and conflict-free

*For any* missed key workout and any plan state, all generated reschedule suggestions SHALL have dates within [today+1, today+3] and SHALL NOT fall on days that already contain a key workout (long_run, interval, tempo, or threshold).

**Validates: Requirements 4.1, 4.2, 4.5**

### Property 11: Weekly volume computation is correct sum

*For any* set of ActivityData records within a week's date range, `computeWeeklyVolume` SHALL return an `actualKm` value equal to the sum of all `actualDistanceKm` values from those activities.

**Validates: Requirements 5.1**

### Property 12: Volume warning thresholds

*For any* (planned, actual) volume pair, the VolumeTracker SHALL return `warning='over_training'` if and only if actual > planned × 1.2, and `warning='under_training'` if and only if actual < planned × 0.7, and no warning otherwise.

**Validates: Requirements 5.3, 5.4**

### Property 13: ACWR zone classification

*For any* ACWR value and training block, `getACWRZone` SHALL return `'green'` when ACWR is in [0.8, 1.3], `'amber'` when ACWR is in (1.3, 1.5] or [0, 0.8), and `'red'` when ACWR > 1.5. When the block is `'taper'`, the low-ACWR warning SHALL be suppressed (zone remains 'green' for values below 0.8).

**Validates: Requirements 6.2, 6.3, 6.4, 6.5**

### Property 14: ACWR formula correctness

*For any* array of ActivityData spanning at least 28 days, `calculateACWR` SHALL compute the ratio as (sum of distances in last 7 days) / (average of four 7-day sums over the last 28 days).

**Validates: Requirements 6.1**

### Property 15: Recalculation preserves completed sessions

*For any* valid TrainingPlan with completed sessions, recalculating the plan SHALL preserve all completed sessions and their associated data unchanged. The `raceDate` and taper block timing SHALL also remain unchanged.

**Validates: Requirements 7.2, 7.3**

### Property 16: Consecutive pain detection

*For any* sequence of SessionSurvey records ordered by date, the pain alert SHALL trigger if and only if the last two consecutive surveys have `painLevel >= 3`.

**Validates: Requirements 8.4**

### Property 17: Session notes truncation

*For any* activity notes string, the calendar card preview SHALL display the first 50 characters when the string length exceeds 50, or the full string when length ≤ 50.

**Validates: Requirements 10.1**

### Property 18: Undo stack bounded size and round-trip

*For any* sequence of undoable actions (session deletion, completion toggle, session move, week skip, activity deletion), the undo stack SHALL never exceed 10 entries. Furthermore, *for any* single undoable action performed on a valid state, calling undo SHALL restore the state to its pre-action value.

**Validates: Requirements 11.1, 11.2, 11.3**

### Property 19: Undo availability reflects stack state

*For any* undo stack, `canUndo` SHALL return `true` if and only if the stack contains at least one entry.

**Validates: Requirements 11.5**

### Property 20: ICS export produces valid RFC 5545 output

*For any* valid TrainingPlan with future sessions, `generateICS` SHALL produce output that begins with `BEGIN:VCALENDAR`, contains `VERSION:2.0`, includes one `VEVENT` block per future session (each containing SUMMARY, DTSTART, and DURATION fields where DURATION equals `PT{durationMinutes}M`), and ends with `END:VCALENDAR`.

**Validates: Requirements 12.1, 12.2, 12.3, 12.5**

### Property 21: HR alert threshold detection

*For any* array of HealthEntry records with `restingHR` values spanning at least 7 days, `isHRAlertTriggered` SHALL return `true` if and only if the most recent entry's `restingHR` exceeds the 7-day rolling average by more than 7 bpm.

**Validates: Requirements 13.3**

### Property 22: HR rolling average correctness

*For any* array of HealthEntry records with `restingHR` values, `computeHRTrend.rollingAverage7Day` SHALL equal the arithmetic mean of the `restingHR` values from the most recent 7 days that have entries.

**Validates: Requirements 13.5**

## Error Handling

| Scenario | Handling Strategy |
|----------|-------------------|
| IndexedDB unavailable during new store creation | Fall back to localStorage with capacity warning; new stores (surveys, healthEntries, weeklyNotes, adjustments) degrade gracefully — data stored in memory only with warning |
| Undo stack corruption | Reset stack to empty, log warning, disable undo button |
| ICS generation with invalid dates | Skip sessions with invalid dates, include valid ones, log skipped count |
| ACWR calculation with insufficient data (<7 days) | Return `null` ACWR with "insufficient data" message; UI shows "—" |
| Volume calculation with no activities | Return 0 actual km, no warning (user hasn't started tracking) |
| Survey save failure | Show toast error, keep survey data in memory for retry |
| Health entry with out-of-range values (HR < 30 or > 220, weight < 20 or > 300) | Reject with validation error, show inline field error |
| Limited period with start > end | Reject with validation error before dispatching |
| Injury mode activation when already active | No-op, show informational toast |
| Shift causing >52 week plan | Allow but warn user about extended plan duration |
| Concurrent storage writes during undo | Use `withRetry` pattern (already in storage.ts) with optimistic locking via `lastModifiedAt` |

## Testing Strategy

### Property-Based Testing

This feature is well-suited for property-based testing. The services are primarily pure functions with clear input/output behavior, universal properties that hold across wide input spaces, and mathematical computations that benefit from randomized input coverage.

**Library:** `fast-check` (already installed as `@fast-check/vitest` v0.4.1)

**Configuration:**
- Minimum 100 iterations per property test
- Each test tagged with: `Feature: training-lifecycle-management, Property {N}: {title}`

**Property tests to implement:**
- `scheduleAdjuster.pbt.test.ts` — Properties 1-4, 6-9
- `loadCalculator.pbt.test.ts` — Properties 13, 14
- `volumeTracker.pbt.test.ts` — Properties 11, 12
- `sessionAdvisor.pbt.test.ts` — Property 10
- `undoManager.pbt.test.ts` — Properties 18, 19
- `calendarExporter.pbt.test.ts` — Property 20
- `healthMonitor.pbt.test.ts` — Properties 21, 22
- `surveyCollector.pbt.test.ts` — Property 16
- `sessionNotesPreview.pbt.test.ts` — Property 17
- `rampBack.pbt.test.ts` — Property 5
- `recalculation.pbt.test.ts` — Property 15

### Unit Tests (Example-Based)

Unit tests cover specific examples, UI interactions, and integration points:

- `SurveyCollector.test.tsx` — Survey modal appears on completion, dismiss without saving, pain location field visibility
- `WeeklyNotesPanel.test.tsx` — Save/edit notes, indicator display
- `HealthInputPanel.test.tsx` — HR/weight input validation, conditional weight field
- `InjuryModeDialog.test.tsx` — Activation flow, early return flow
- `LimitedPeriodPicker.test.tsx` — Date range selection, validation
- `UndoButton.test.tsx` — Disabled state when stack empty, enabled when actions exist
- `CalendarExportButton.test.tsx` — Download trigger, filename format
- `VolumeChart.test.tsx` — Renders 4 weeks of data correctly
- `LoadIndicator.test.tsx` — Color coding matches zone
- `MissedSessionAdvisor.test.tsx` — Accept/decline flows

### Integration Tests

- Storage migration from DB_VERSION 3 to 4 (new stores created without data loss)
- Full undo flow: action → persist → undo → persist → verify state matches original
- Recalculation with real plan data and activity history
- ICS file download in browser environment (mocked)

