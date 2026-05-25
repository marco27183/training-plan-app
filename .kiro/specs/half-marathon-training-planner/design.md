# Design Document: Half Marathon Training Planner

## Overview

The Half Marathon Training Planner is a client-side Progressive Web App (PWA) built with TypeScript and React. It generates and manages a periodized 19-week training plan for a half marathon on September 19, 2026. The application runs entirely in the browser with no backend server — all data is persisted locally via IndexedDB, and the app is fully functional offline through Service Worker caching.

Key technical decisions:
- **React + TypeScript** — Component-based UI with type safety for complex training plan data structures
- **Vite** — Fast build tooling with PWA plugin support (`vite-plugin-pwa`)
- **IndexedDB via idb** — Promise-based wrapper for IndexedDB providing persistent offline storage
- **@dnd-kit** — Accessible, touch-friendly drag-and-drop library with built-in mobile sensor support
- **@garmin/fitsdk** — Official Garmin FIT SDK for JavaScript to generate binary workout files in-browser
- **Workbox** — Service Worker tooling (via vite-plugin-pwa) for precaching and offline strategies

The app targets iOS Safari 16.4+ as the primary platform (Add to Home Screen PWA) with desktop browsers as secondary.

## Architecture

### High-Level Architecture

```mermaid
graph TB
    subgraph "Client (Browser/PWA)"
        UI[React UI Layer]
        State[State Management<br/>React Context + useReducer]
        PlanEngine[Plan Generation Engine]
        DnD[Drag & Drop Manager<br/>@dnd-kit]
        FIT[FIT Export Service<br/>@garmin/fitsdk]
        Storage[Storage Layer<br/>idb wrapper]
        SW[Service Worker<br/>Workbox]
    end

    subgraph "Browser APIs"
        IDB[(IndexedDB)]
        Cache[(Cache Storage)]
        LS[(localStorage<br/>fallback)]
    end

    UI --> State
    UI --> DnD
    State --> Storage
    State --> PlanEngine
    UI --> FIT
    Storage --> IDB
    Storage --> LS
    SW --> Cache
```

### Architectural Principles

1. **Offline-first**: All functionality works without network. Service Worker precaches the app shell; IndexedDB stores all user data.
2. **Client-only**: No server, no API calls. The training plan is generated deterministically from configuration parameters.
3. **Single-page application**: React Router handles navigation between Week View, Detail View, and Settings.
4. **Separation of concerns**: Plan generation logic is pure (no side effects), UI is declarative, storage is abstracted behind an async interface.

### Service Worker Strategy

```mermaid
sequenceDiagram
    participant User
    participant App
    participant SW as Service Worker
    participant Cache
    participant Network

    User->>App: Open PWA
    App->>SW: Fetch app shell
    SW->>Cache: Check precache
    Cache-->>SW: Return cached assets
    SW-->>App: Serve from cache
    Note over SW: Stale-while-revalidate<br/>for app shell updates
    SW->>Network: Background fetch (if online)
    Network-->>SW: Updated assets
    SW->>Cache: Update cache
```

- **Precache**: All HTML, CSS, JS bundles, icons, and fonts are precached on Service Worker install
- **Runtime caching**: Not needed (no API calls)
- **Update flow**: On SW activation, notify user that an update is available; user can refresh to load new version

## Components and Interfaces

### Component Hierarchy

```mermaid
graph TD
    App[App]
    App --> Layout[Layout]
    Layout --> WeekView[WeekView]
    Layout --> DetailView[DetailView]
    Layout --> OfflineBanner[OfflineBanner]
    
    WeekView --> WeekHeader[WeekHeader]
    WeekView --> DayColumn[DayColumn x7]
    DayColumn --> WorkoutCard[WorkoutCard]
    
    WorkoutCard --> CompletionToggle[CompletionToggle]
    WorkoutCard --> ExportButton[ExportButton]
    
    DetailView --> RunningDetail[RunningDetail]
    DetailView --> SwimDetail[SwimDetail]
    DetailView --> StrengthDetail[StrengthDetail]
    
    WeekHeader --> WeekNav[WeekNavigation]
    WeekHeader --> WeeklySummary[WeeklySummary]
```

### Core Interfaces

```typescript
// === Domain Types ===

type SessionType = 'easy_run' | 'long_run' | 'interval' | 'tempo' | 'threshold' | 'recovery_run' | 'swim' | 'strength';

type TrainingBlock = 'base' | 'build' | 'peak' | 'taper';

interface PaceTarget {
  minPaceSecondsPerKm: number; // e.g., 235 for 3:55/km
  maxPaceSecondsPerKm: number; // e.g., 240 for 4:00/km
}

interface IntervalStep {
  type: 'work' | 'rest';
  durationSeconds?: number;
  distanceMeters?: number;
  paceTarget?: PaceTarget;
  repetitions?: number; // only on parent repeat group
}

interface Session {
  id: string; // UUID
  type: SessionType;
  title: string;
  description?: string;
  durationMinutes: number;
  estimatedDistanceKm?: number;
  paceTarget?: PaceTarget;
  steps?: IntervalStep[];
  strides?: { count: number; distanceMeters: number };
  isCompleted: boolean;
  originalDate: string; // ISO date, for tracking moves
  scheduledDate: string; // ISO date, current assignment
  weekNumber: number; // 1-19
  trainingBlock: TrainingBlock;
}

interface WeekPlan {
  weekNumber: number;
  startDate: string; // ISO date (Monday)
  endDate: string; // ISO date (Sunday)
  trainingBlock: TrainingBlock;
  isRecoveryWeek: boolean;
  isLimitedPeriod: boolean;
  targetVolumeKm: number;
  sessions: Session[];
}

interface TrainingPlan {
  id: string;
  raceDate: string; // '2026-09-19'
  startDate: string; // '2026-05-12' (Tuesday, first day)
  weeks: WeekPlan[];
  createdAt: string;
  lastModifiedAt: string;
  version: number; // for future migrations
}

// === Storage Interface ===

interface StorageService {
  getPlan(): Promise<TrainingPlan | null>;
  savePlan(plan: TrainingPlan): Promise<void>;
  updateSession(sessionId: string, updates: Partial<Session>): Promise<void>;
  moveSession(sessionId: string, newDate: string): Promise<void>;
  getStorageType(): 'indexeddb' | 'localstorage';
  isAvailable(): Promise<boolean>;
}

// === Plan Generation Interface ===

interface PlanConfig {
  raceDate: string;
  startDate: string;
  racePaceSecondsPerKm: { min: number; max: number };
  runDaysPerWeek: number;
  restDay: number; // 0=Mon, 1=Tue, etc. Default: 1 (Tuesday)
  swimSessionsPerWeek: number;
  strengthSessionsPerWeek: number;
  limitedPeriod: { start: string; end: string };
  initialWeeklyVolumeKm: number;
}

interface PlanGenerator {
  generate(config: PlanConfig): TrainingPlan;
}

// === FIT Export Interface ===

interface FitExportService {
  canExport(session: Session): boolean;
  exportWorkout(session: Session): Uint8Array;
  downloadWorkout(session: Session): void;
}
```

### State Management

The app uses React Context with `useReducer` for predictable state transitions:

```typescript
type PlanAction =
  | { type: 'LOAD_PLAN'; plan: TrainingPlan }
  | { type: 'MOVE_SESSION'; sessionId: string; newDate: string }
  | { type: 'TOGGLE_COMPLETION'; sessionId: string }
  | { type: 'SET_CURRENT_WEEK'; weekNumber: number }
  | { type: 'STORAGE_ERROR'; error: string }
  | { type: 'STORAGE_WARNING'; message: string };

interface PlanState {
  plan: TrainingPlan | null;
  currentWeekNumber: number;
  storageType: 'indexeddb' | 'localstorage';
  storageError: string | null;
  storageWarning: string | null;
  isLoading: boolean;
}
```

### Drag and Drop Architecture

Using `@dnd-kit` with the following sensor configuration for iOS touch support:

- **TouchSensor** with 500ms activation delay (long-press requirement from Req 3.3)
- **PointerSensor** with 10px activation distance for desktop
- **DragOverlay** for visual preview during drag

Each `DayColumn` is a droppable container identified by its ISO date string. Each `WorkoutCard` is a draggable item identified by its session ID.

## Data Models

### IndexedDB Schema

**Database name**: `training-planner-db`  
**Version**: 1

| Object Store | Key Path | Indexes | Description |
|---|---|---|---|
| `plans` | `id` | — | Stores the full TrainingPlan object |
| `sessions` | `id` | `scheduledDate`, `weekNumber`, `type` | Individual sessions for efficient querying |
| `metadata` | `key` | — | App metadata (last opened week, storage version) |

### Storage Strategy

Sessions are stored both denormalized within the plan (for fast full-plan operations) and individually in the `sessions` store (for efficient single-session updates). On write:
1. Update the session in the `sessions` store
2. Update the session within the plan's `weeks[].sessions[]` array in the `plans` store

On read (app startup):
1. Load the full plan from `plans` store
2. Sessions are already embedded — no join needed

### localStorage Fallback Schema

When IndexedDB is unavailable, the plan is serialized as JSON under key `training-plan-data`. The 4MB limit (Req 2.7) is enforced by checking `JSON.stringify(plan).length` before writes.

### FIT File Structure

For running workout export, the FIT file contains these messages:
1. **File ID Message** — type: workout
2. **Workout Message** — workout name, sport (running), number of valid steps
3. **Workout Step Messages** — one per step:
   - For intervals: repeat step wrapping work + rest steps with target pace
   - For tempo/threshold: single step with duration and target pace range
   - For easy runs: single step with open pace range (low/high bounds)

Pace targets are encoded as speed in mm/s (FIT format requirement): `1000000 / paceSecondsPerKm`.

## Correctness Properties

*A property is a characteristic or behavior that should hold true across all valid executions of a system — essentially, a formal statement about what the system should do. Properties serve as the bridge between human-readable specifications and machine-verifiable correctness guarantees.*

### Property 1: Persistence round-trip

*For any* valid TrainingPlan object (including sessions with any combination of completion states, moved dates, and modifications), serializing to IndexedDB and then deserializing should produce an object deeply equal to the original.

**Validates: Requirements 2.1, 2.2, 2.3**

### Property 2: Move session updates scheduled date

*For any* session in the plan and *for any* valid target date (including dates in different weeks), calling moveSession should update that session's scheduledDate to the target date and append it after existing sessions on that day, while leaving all other sessions unchanged.

**Validates: Requirements 3.2, 3.6**

### Property 3: Cancelled drag preserves state

*For any* session that enters drag mode and is then cancelled (dropped on invalid target or released without valid drop), the session's scheduledDate and position should remain identical to its state before the drag began.

**Validates: Requirements 3.7**

### Property 4: Completion toggle is involution

*For any* session, toggling completion twice should return the session to its original isCompleted state. Additionally, toggling once should flip the boolean value (true→false, false→true).

**Validates: Requirements 4.1**

### Property 5: Weekly summary accuracy

*For any* week containing N total sessions of which M have isCompleted === true, the weekly summary computation should return exactly M for completed count and N for total count.

**Validates: Requirements 4.4**

### Property 6: Generated sessions default to not-completed

*For any* TrainingPlan produced by the plan generator, every session in every week should have isCompleted === false.

**Validates: Requirements 4.5**

### Property 7: FIT export preserves workout structure

*For any* running session (interval, tempo, threshold, or easy_run) with structured steps, exporting to FIT format and then decoding the binary output should yield workout steps whose pace targets, durations, distances, and repetition counts match the input session's step definitions.

**Validates: Requirements 5.1, 5.2, 5.4**

### Property 8: Export availability matches session type

*For any* session, canExport should return true if and only if the session type is a running type with structured pace targets (interval, tempo, threshold, easy_run with pace). For swim and strength sessions, canExport should return false.

**Validates: Requirements 5.5**

### Property 9: Training blocks are correctly ordered

*For any* generated TrainingPlan, the sequence of trainingBlock values across weeks (in week order) should follow the pattern: one or more 'base' weeks, then one or more 'build' weeks, then one or more 'peak' weeks, then one or more 'taper' weeks — with no block appearing after a later block in the sequence.

**Validates: Requirements 6.2**

### Property 10: Volume progression within blocks

*For any* two consecutive non-recovery weeks within the same training block (excluding limited period and taper), the later week's targetVolumeKm should be at most 110% of the earlier week's volume. For recovery weeks, volume should be 70-80% of the preceding week.

**Validates: Requirements 6.3**

### Property 11: Taper volume reduction

*For any* week in the taper block, its targetVolumeKm should be 60-80% of the preceding week's volume (i.e., reduced by 20-40% per week relative to the previous week).

**Validates: Requirements 6.4**

### Property 12: Limited period volume reduction

*For any* week that overlaps with the Limited_Period (July 15 - August 5, 2026), its targetVolumeKm should be 50-70% of the last non-limited-period week's volume.

**Validates: Requirements 6.5**

### Property 13: Six running sessions per standard week

*For any* standard week (not in limited period, not a recovery week with special rules), the count of sessions with a running type should equal 6.

**Validates: Requirements 6.6**

### Property 14: No running sessions on Tuesdays

*For any* session in the generated plan where the session type is a running type, the day of the week of its scheduledDate should not be Tuesday.

**Validates: Requirements 6.7**

### Property 15: Race pace targets within range

*For any* tempo or threshold session in the generated plan, its paceTarget should have minPaceSecondsPerKm >= 235 (3:55/km) and maxPaceSecondsPerKm <= 240 (4:00/km).

**Validates: Requirements 6.8**

### Property 16: Easy run count and pace

*For any* standard week in the plan, there should be at least 3 sessions of type easy_run or recovery_run, each with paceTarget in the range 270-300 seconds/km (4:30-5:00/km).

**Validates: Requirements 7.1**

### Property 17: Interval session parameters

*For any* standard non-recovery week, there should be at least 1 interval session with repetitions in [4,10], step distance in [400,1600] meters, and work pace in [210,230] seconds/km (3:30-3:50/km), with rest intervals of 60-120 seconds.

**Validates: Requirements 7.2**

### Property 18: Tempo session parameters

*For any* standard non-recovery week, there should be at least 1 tempo or threshold session with pace in [235,250] seconds/km (3:55-4:10/km) and continuous effort duration in [15,40] minutes.

**Validates: Requirements 7.3**

### Property 19: Long run progression

*For any* week in the plan, there should be exactly 1 long_run session with pace in [280,310] seconds/km (4:40-5:10/km). Across consecutive non-recovery weeks, the long run duration should increase by at most 10 minutes per week, starting at approximately 90 minutes and reaching up to 120 minutes.

**Validates: Requirements 7.4**

### Property 20: Strides inclusion

*For any* standard week, at least 2 easy_run sessions should include strides with count in [4,8] and distance in [80,100] meters.

**Validates: Requirements 7.5**

### Property 21: Recovery week constraints

*For any* week marked as isRecoveryWeek, the volume should be 70-80% of the preceding week, and there should be no interval or tempo/threshold sessions — only easy/recovery runs and long runs (at reduced duration).

**Validates: Requirements 7.6**

### Property 22: Swim session scheduling

*For any* standard week, there should be exactly 2 swim sessions, each with duration in [40,50] minutes, scheduled on Tuesdays and Thursdays (or rescheduled per conflict rules).

**Validates: Requirements 8.1, 8.3**

### Property 23: Swim conflict resolution

*For any* week where a swim session's default day (Tuesday or Thursday) conflicts with a higher-priority session, the swim session should be rescheduled to the nearest available weekday within the same week that does not already have a conflicting session.

**Validates: Requirements 8.2**

### Property 24: Strength session count and duration

*For any* standard week (not in limited or taper period), there should be 2-3 strength sessions, each with duration in [30,45] minutes.

**Validates: Requirements 9.1**

### Property 25: Strength sessions avoid interval/tempo days

*For any* day in the plan that contains a strength session, that same day should not contain an interval or tempo/threshold running session.

**Validates: Requirements 9.2**

### Property 26: Taper strength reduction

*For any* week in the taper block, strength sessions should have duration reduced to 50-70% of normal (i.e., 15-31 minutes), while maintaining 2-3 sessions per week.

**Validates: Requirements 9.4**

### Property 27: Limited period strength reduction

*For any* week overlapping the Limited_Period, the strength session count should be 1-2 per week.

**Validates: Requirements 9.5**

### Property 28: Pace formatting correctness

*For any* pace value in seconds per kilometer (integer > 0), the formatting function should produce a string in "M:SS" format where M*60 + SS equals the input value, and parsing that string back should return the original value.

**Validates: Requirements 11.3**

### Property 29: Session detail completeness

*For any* session, the detail view render function should include: (a) for running sessions: pace targets, estimated distance, and total duration; (b) for interval sessions: additionally repetition count, per-rep distance/duration, and rest duration; (c) for swim/strength sessions: session type, duration, and description/notes.

**Validates: Requirements 11.3, 11.4, 11.5, 11.6**

## Error Handling

### Storage Errors

| Error Condition | Handling Strategy | User Feedback |
|---|---|---|
| IndexedDB unavailable | Fall back to localStorage | Persistent non-blocking warning banner |
| IndexedDB write failure | Retry up to 3 times with exponential backoff (100ms, 200ms, 400ms) | Error toast after 3 failures: "Changes may not be saved" |
| localStorage quota exceeded (>4MB) | Block further modifications | Error message: "Storage full. Please clear browser data." |
| IndexedDB version conflict | Close and reopen connection | Silent retry, error toast if persistent |

### FIT Export Errors

| Error Condition | Handling Strategy | User Feedback |
|---|---|---|
| FIT encoding failure | Catch exception, do not trigger download | Error toast: "Export failed. Please try again." |
| Invalid session data for export | Validate before encoding | Disable export button (preventive) |
| File download API unavailable | Detect capability on load | Hide export button entirely |

### Plan Generation Errors

| Error Condition | Handling Strategy | User Feedback |
|---|---|---|
| Invalid date configuration | Validate inputs, throw descriptive error | Should not occur (hardcoded config) |
| Scheduling conflict unresolvable | Log warning, place session on least-loaded day | Silent fallback |

### Drag and Drop Errors

| Error Condition | Handling Strategy | User Feedback |
|---|---|---|
| Drop on invalid target | Cancel drag, return to original position | Card animates back to origin |
| Touch event interrupted | Cancel drag, restore state | Card returns to origin |
| Persistence failure after move | Retry write, revert move if all retries fail | Error toast + card returns to origin |

## Testing Strategy

### Testing Framework

- **Unit & Integration Tests**: Vitest (fast, Vite-native, ESM support)
- **Property-Based Tests**: fast-check (JavaScript PBT library, integrates with Vitest)
- **Component Tests**: Vitest + React Testing Library
- **E2E Tests**: Playwright (for PWA/offline scenarios)

### Test Categories

#### Property-Based Tests (fast-check)

Property-based tests validate the 29 correctness properties defined above. Each property test:
- Runs a minimum of 100 iterations with randomly generated inputs
- Is tagged with a comment referencing the design property
- Tag format: `// Feature: half-marathon-training-planner, Property {N}: {title}`

Key property test groups:
1. **Storage round-trip** (Property 1): Generate arbitrary TrainingPlan objects, persist and reload
2. **Move operation** (Properties 2, 3): Generate sessions and target dates, verify move semantics
3. **Toggle operation** (Property 4): Generate sessions, verify involution
4. **FIT export round-trip** (Properties 7, 8): Generate running sessions, export and decode
5. **Plan generation invariants** (Properties 9-27): Generate plans with varying configs, verify all constraints
6. **Formatting** (Property 28): Generate pace values, verify format/parse round-trip
7. **Detail rendering** (Property 29): Generate sessions of each type, verify output completeness

#### Unit Tests (Vitest)

Focused on specific examples and edge cases:
- Plan generation with exact date boundaries (May 12 start, Sep 19 end)
- Storage fallback behavior when IndexedDB is mocked as unavailable
- Retry logic with sequential failures
- localStorage 4MB limit enforcement
- Service Worker lifecycle events (install, activate)
- Navigation state transitions (week forward/back)
- Specific workout card rendering (visual indicators for completion)

#### Integration Tests (Vitest + React Testing Library)

- Drag-and-drop flow: long-press → drag → drop → verify state update + persistence
- Completion toggle → verify UI update + persistence call
- FIT download trigger (mock URL.createObjectURL)
- Week navigation with swipe gestures

#### E2E Tests (Playwright)

- PWA installation flow (manifest validation)
- Offline functionality (network interception)
- Full user journey: view plan → navigate weeks → complete session → export workout

### Test Configuration

```typescript
// vitest.config.ts
export default defineConfig({
  test: {
    environment: 'jsdom',
    setupFiles: ['./src/test/setup.ts'],
    coverage: {
      provider: 'v8',
      include: ['src/**/*.ts', 'src/**/*.tsx'],
      exclude: ['src/test/**', '**/*.d.ts'],
    },
  },
});
```

### Property Test Example Structure

```typescript
import { fc } from '@fast-check/vitest';
import { test } from 'vitest';

// Feature: half-marathon-training-planner, Property 1: Persistence round-trip
test.prop([arbitraryTrainingPlan()])('persistence round-trip', async (plan) => {
  const storage = createMockStorage();
  await storage.savePlan(plan);
  const loaded = await storage.getPlan();
  expect(loaded).toEqual(plan);
});
```

### Generators (fast-check Arbitraries)

Key generators needed:
- `arbitrarySession()` — generates valid Session objects with consistent field relationships
- `arbitraryWeekPlan()` — generates valid weeks with proper session composition
- `arbitraryTrainingPlan()` — generates full plans respecting all structural invariants
- `arbitraryPaceSeconds()` — generates pace values in realistic range (200-360 s/km)
- `arbitraryIntervalSteps()` — generates valid interval workout step sequences
- `arbitraryDate(start, end)` — generates ISO date strings within a range

