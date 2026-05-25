# Design Document: Manual Activity Entry

## Overview

This feature extends the training planner PWA to support session-type-specific manual activity entry, auto-computation of duration from pace and distance, a "manual only" protection flag, and temperature recording. The design builds on the existing `ActivityEntry` component, `ActivityData` type, and Garmin CSV import pipeline.

The key architectural decisions are:
1. **Configuration-driven form rendering** — A static field configuration map determines which fields appear for each session type, avoiding complex conditional logic in the component.
2. **Pure computation service** — Time auto-calculation lives in a standalone pure function (`computeDuration`) that is easily testable and reusable.
3. **Overwrite guard at the parser boundary** — The manual-only protection is enforced in the Garmin CSV import flow (post-parse, pre-dispatch), keeping the parser itself stateless.
4. **Minimal type extension** — Two new optional fields (`manualOnly`, `temperature`) are added to `ActivityData`, maintaining backward compatibility with existing stored records.

## Architecture

```mermaid
graph TD
    subgraph UI Layer
        AE[ActivityEntry Component]
        DV[DetailView / RunningDetail]
        GI[GarminImport Component]
    end

    subgraph Services
        TC[TimeCalculator Service]
        OG[OverwriteGuard]
        GP[garminCsvParser]
    end

    subgraph State
        PC[PlanContext / Reducer]
        IDB[(IndexedDB)]
    end

    AE -->|form config lookup| FC[FieldConfig Map]
    AE -->|pace + distance| TC
    AE -->|SAVE_ACTIVITY| PC
    DV -->|toggle manualOnly| PC
    GI -->|parsed activities| OG
    OG -->|filtered activities| PC
    OG -->|reads existing| PC
    GP -->|raw parse| OG
    PC -->|persist| IDB
```

### Component Interaction Flow

1. **Manual Entry**: User opens `ActivityEntry` → field config determines visible fields based on `session.type` → user fills fields → `TimeCalculator` auto-computes duration → user submits → `SAVE_ACTIVITY` dispatched with `source: 'manual'`.
2. **Garmin Import**: User selects CSV → `parseGarminCsv` produces raw activities → `OverwriteGuard` filters out activities where existing entry has `manualOnly: true` → remaining activities dispatched as `SAVE_ACTIVITY`.
3. **Toggle Protection**: User views activity in detail panel → toggles `manualOnly` → `SAVE_ACTIVITY` dispatched with updated flag.

## Components and Interfaces

### 1. Field Configuration Map

A static configuration object that maps session types to their required form fields.

```typescript
// src/services/fieldConfig.ts

export type FormFieldId =
  | 'averagePace'
  | 'distance'
  | 'averageHeartRate'
  | 'temperature'
  | 'time'
  | 'workPace'
  | 'restPace'
  | 'repetitions'
  | 'manualOnly';

export interface FieldDefinition {
  id: FormFieldId;
  label: string;
  type: 'pace' | 'number' | 'duration' | 'toggle';
  unit?: string;
  placeholder?: string;
  required?: boolean;
}

export type SessionFieldConfig = Record<string, FieldDefinition[]>;

export function getFieldsForSessionType(sessionType: SessionType): FieldDefinition[];
```

**Session type → field mapping:**

| Session Type | Fields |
|---|---|
| easy_run | averagePace, distance, averageHeartRate, temperature, time |
| long_run | averagePace, distance, averageHeartRate, temperature, time |
| interval | workPace, restPace, distance, averageHeartRate, temperature, time, repetitions |
| tempo | averagePace, distance, averageHeartRate, temperature, time |
| threshold | averagePace, distance, averageHeartRate, temperature, time |
| recovery_run | averagePace, distance, averageHeartRate, time |

### 2. TimeCalculator Service

A pure function service for computing duration from pace and distance.

```typescript
// src/services/timeCalculator.ts

export interface DurationInput {
  averagePaceSecondsPerKm?: number;
  distanceKm?: number;
  // Interval-specific
  workPaceSecondsPerKm?: number;
  restPaceSecondsPerKm?: number;
  repetitions?: number;
  workDistanceKm?: number;
  restDistanceKm?: number;
}

export interface DurationResult {
  durationMinutes: number;
  isComputed: true;
}

/**
 * Computes duration from pace and distance.
 * For intervals: uses work/rest pace with repetitions.
 * For standard runs: averagePace * distance.
 * Returns null if insufficient data.
 */
export function computeDuration(input: DurationInput): DurationResult | null;
```

**Computation rules:**
- Standard run: `durationMinutes = (averagePaceSecondsPerKm * distanceKm) / 60`
- Interval (full data): `durationMinutes = ((workPace * workDist) + (restPace * restDist)) * repetitions / 60`
- Interval (fallback): `durationMinutes = (averagePaceSecondsPerKm * distanceKm) / 60`
- Returns `null` if required inputs are missing or zero.

### 3. OverwriteGuard

A filter function applied during Garmin CSV import to protect manual-only activities.

```typescript
// src/services/overwriteGuard.ts

export interface OverwriteResult {
  activitiesToSave: ActivityData[];
  skippedCount: number;
  skippedSessionIds: string[];
}

/**
 * Filters parsed Garmin activities against existing manual-only entries.
 * Activities matching a session with manualOnly=true are excluded.
 */
export function applyOverwriteGuard(
  parsedActivities: ActivityData[],
  existingActivities: ActivityData[]
): OverwriteResult;
```

### 4. Updated ActivityEntry Component

The existing `ActivityEntry` component will be refactored to:
- Accept session type and look up field configuration
- Render only the fields specified by the config
- Integrate `TimeCalculator` for auto-computation with manual override
- Include a `manualOnly` toggle
- Include a `temperature` field for applicable session types
- Pre-populate distance from `session.estimatedDistanceKm`

### 5. DetailView Manual-Only Toggle

The `RunningDetail` component (rendered within `DetailView`) will be extended with:
- A toggle control for the `manualOnly` flag on existing activities
- A visual indicator (badge/icon) when `manualOnly` is true
- A confirmation dialog before disabling the flag

### 6. Updated GarminImport Component

The `GarminImport` component will integrate the `OverwriteGuard`:
- After parsing, apply `applyOverwriteGuard` before dispatching
- Display skipped count in the result summary message

## Data Models

### Extended ActivityData Type

```typescript
export interface ActivityData {
  id: string;
  sessionId: string;
  recordedDate: string;
  actualDistanceKm: number;
  actualDurationMinutes: number;
  averagePaceSecondsPerKm: number;
  averageHeartRate?: number;
  maxHeartRate?: number;
  cadence?: number;
  elevationGainMeters?: number;
  perceivedEffort?: number;
  notes?: string;
  source: 'manual' | 'garmin_csv';
  splits?: SplitData[];
  // NEW FIELDS
  manualOnly?: boolean;        // Protects from Garmin CSV overwrite
  temperature?: number;        // Degrees Celsius
  workPaceSecondsPerKm?: number;   // Interval work pace
  restPaceSecondsPerKm?: number;   // Interval rest pace
  repetitions?: number;            // Interval rep count
}
```

**Backward compatibility:** All new fields are optional. Existing records without these fields will behave as `manualOnly: false` (default unprotected).

### Field Configuration Data

```typescript
const FIELD_CONFIG: Record<SessionType, FormFieldId[]> = {
  easy_run: ['averagePace', 'distance', 'averageHeartRate', 'temperature', 'time'],
  long_run: ['averagePace', 'distance', 'averageHeartRate', 'temperature', 'time'],
  interval: ['workPace', 'restPace', 'distance', 'averageHeartRate', 'temperature', 'time', 'repetitions'],
  tempo: ['averagePace', 'distance', 'averageHeartRate', 'temperature', 'time'],
  threshold: ['averagePace', 'distance', 'averageHeartRate', 'temperature', 'time'],
  recovery_run: ['averagePace', 'distance', 'averageHeartRate', 'time'],
};
```

## Correctness Properties

*A property is a characteristic or behavior that should hold true across all valid executions of a system — essentially, a formal statement about what the system should do. Properties serve as the bridge between human-readable specifications and machine-verifiable correctness guarantees.*

### Property 1: Standard Duration Computation

*For any* valid average pace (1–1200 seconds/km) and distance (0.1–100 km), when only average pace and distance are provided to `computeDuration`, the result SHALL equal `(averagePaceSecondsPerKm × distanceKm) / 60` minutes, regardless of session type.

**Validates: Requirements 2.1, 7.4**

### Property 2: Interval Duration Computation

*For any* valid work pace, rest pace, total distance, and repetition count (≥1), when all interval parameters are provided to `computeDuration`, the result SHALL equal `((workPace × workDistPerRep) + (restPace × restDistPerRep)) × repetitions / 60` minutes, where work and rest distances are derived from total distance and repetitions.

**Validates: Requirements 7.3**

### Property 3: Overwrite Guard Correctness

*For any* set of parsed Garmin activities and any set of existing activities (with arbitrary `manualOnly` flag values), the overwrite guard SHALL produce an output where:
- Every parsed activity that matches an existing activity with `manualOnly === true` is excluded from `activitiesToSave`
- Every parsed activity that matches an existing activity without `manualOnly` (false or undefined) is included in `activitiesToSave`
- Every parsed activity with no matching existing activity is included in `activitiesToSave`
- `skippedCount` equals the number of parsed activities excluded due to manual-only protection

**Validates: Requirements 4.1, 4.2, 4.3, 4.4**

### Property 4: Activity Data Field Preservation

*For any* valid `ActivityData` record containing `manualOnly`, `temperature`, `workPaceSecondsPerKm`, `restPaceSecondsPerKm`, and `repetitions` fields, saving the record via `SAVE_ACTIVITY` and retrieving it SHALL preserve all field values unchanged.

**Validates: Requirements 3.2, 6.2, 7.1, 7.2**

## Error Handling

### Input Validation

| Field | Validation | Error Behavior |
|---|---|---|
| Distance | Must be > 0 when provided | Disable submit button; show inline hint |
| Pace (min:sec) | Minutes ≥ 0, seconds 0–59 | Clamp seconds to 0–59; ignore non-numeric |
| Heart Rate | Integer 30–250 | Show warning if outside range; allow submission |
| Temperature | Numeric, -50 to +60 °C | Show warning if outside range; allow submission |
| Repetitions | Integer ≥ 1 | Default to 1 if invalid |

### Auto-Computation Edge Cases

- If pace is 0 or distance is 0: `computeDuration` returns `null` (no auto-fill)
- If both manual time and auto-computed time exist: manual time takes precedence
- If user clears manual time: resume auto-computation

### Garmin Import Error Cases

- If CSV parsing fails: existing error handling in `GarminImport` displays error message (unchanged)
- If all activities are skipped due to manual-only: display "0 imported, N skipped (manual-only protected)" message
- If no matching sessions found: existing "No matching running activities" error (unchanged)

### Storage Failures

- If IndexedDB write fails during manualOnly toggle: dispatch `STORAGE_ERROR` action (existing pattern)
- Optimistic UI update: toggle state updates immediately, reverts on storage failure

## Testing Strategy

### Property-Based Tests (fast-check + @fast-check/vitest)

Property-based tests will use `fast-check` (already installed) with `@fast-check/vitest` integration. Each property test runs a minimum of 100 iterations.

**Test files:**
- `src/services/timeCalculator.pbt.test.ts` — Properties 1 and 2
- `src/services/overwriteGuard.pbt.test.ts` — Property 3
- `src/context/PlanContext.manualActivity.pbt.test.ts` — Property 4

**Configuration:**
- Minimum 100 iterations per property
- Each test tagged with: `Feature: manual-activity-entry, Property N: <property text>`

### Unit Tests (example-based)

- `src/services/fieldConfig.test.ts` — Verify each session type returns correct field set (Requirements 1.1–1.5)
- `src/services/timeCalculator.test.ts` — Edge cases: zero pace, zero distance, manual override behavior (Requirements 2.2–2.4)
- `src/components/ActivityEntry.test.tsx` — Form rendering, pre-population, submission flow (Requirements 1.6, 1.7, 3.1, 3.4, 6.1, 6.3)
- `src/components/DetailView.manualOnly.test.tsx` — Toggle display, confirmation dialog (Requirements 5.1, 5.4)

### Integration Tests

- `src/services/overwriteGuard.integration.test.ts` — End-to-end Garmin import with IndexedDB (Requirements 3.3, 5.2, 5.3)
- Verify manualOnly flag persists through full save/load cycle with `fake-indexeddb`

### Test Library Choices

| Concern | Library |
|---|---|
| Property-based testing | `fast-check` + `@fast-check/vitest` |
| Unit/integration tests | `vitest` |
| Component tests | `@testing-library/react` |
| IndexedDB mocking | `fake-indexeddb` |

