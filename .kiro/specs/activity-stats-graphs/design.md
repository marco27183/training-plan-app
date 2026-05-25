# Design Document: Activity Stats Graphs

## Overview

This feature adds two capabilities to the training planner PWA:

1. **Log/Edit Activity Button in DetailView** — A contextual button in the session detail page that opens the existing `ActivityEntry` modal, allowing users to log or edit activity data without navigating away.

2. **Stats View with Time-Series Charts** — A new route (`/stats`) accessible from the bottom navigation that renders activity metrics as scatter+line charts with metric selection, run type filtering, linear regression trend lines, and responsive layout.

The design prioritizes a lightweight approach using **Recharts** (React-native SVG charting library, ~45KB tree-shaken) over custom SVG or heavier alternatives. Recharts provides declarative React components for scatter plots, line charts, and custom overlays — matching the project's component-based architecture while avoiding the complexity of raw D3 or the canvas-based approach of Chart.js.

**Key Design Decisions:**

| Decision | Choice | Rationale |
|----------|--------|-----------|
| Charting library | Recharts | React-first, SVG-based, tree-shakeable (~45KB), supports scatter + line + custom reference lines. Already familiar API pattern for React devs. |
| Trend line computation | Custom `linearRegression()` utility | Simple least-squares formula, pure function, no external dependency needed. |
| Component structure | `StatsView` → `MetricSelector` + `RunTypeFilter` + `StatsChart` | Clean separation of concerns, each component testable independently. |
| Navigation | New bottom nav item at `/stats` | Consistent with existing Dashboard/Plan pattern. |
| Pace display | Inverted y-axis (lower pace = higher on chart) | Runners expect "faster" to be visually higher. |

## Architecture

```mermaid
graph TD
    A[App.tsx Router] -->|/stats| B[StatsView]
    A -->|/detail/:id| C[DetailView]
    
    C --> D[ActivityEntry Modal]
    
    B --> E[MetricSelector]
    B --> F[RunTypeFilter]
    B --> G[StatsChart]
    
    G --> H[Recharts ScatterChart]
    G --> I[TrendLine ReferenceLine]
    
    B --> J[PlanContext - activities, plan]
    
    K[linearRegression utility] --> I
    L[statsDataTransformer] --> G
```

The Stats view reads from `PlanContext` (which already holds `activities: ActivityData[]` and `plan: TrainingPlan`). Data flows through a transformer that:
1. Joins activities with their sessions (to get session type)
2. Filters by selected run type
3. Extracts the selected metric
4. Sorts chronologically
5. Computes the trend line if ≥3 data points exist

## Components and Interfaces

### 1. DetailView Enhancement

The existing `DetailView` component gains a "Log Activity" / "Edit Activity" button:

```typescript
// Added to DetailView.tsx
interface ActivityButtonProps {
  session: Session;
  existingActivity: ActivityData | undefined;
  onOpenForm: () => void;
}
```

**Behavior:**
- If `session.type === 'rest'`, no button is shown.
- If an activity exists for the session, show "Edit Activity" (pencil icon).
- Otherwise, show "Log Activity" (plus icon).
- Clicking opens `ActivityEntry` modal with appropriate pre-population.
- On save, the modal closes, the button label updates, and the user remains on DetailView.

### 2. StatsView Component

```typescript
// src/components/StatsView.tsx
export type MetricKey = 'pace' | 'duration' | 'heartRate' | 'temperature' | 'distance';

export interface StatsViewProps {}

// Internal state
interface StatsViewState {
  selectedMetric: MetricKey;
  selectedRunType: SessionType | 'all';
}
```

### 3. MetricSelector Component

```typescript
// src/components/MetricSelector.tsx
interface MetricSelectorProps {
  selected: MetricKey;
  onChange: (metric: MetricKey) => void;
}

const METRIC_OPTIONS: { key: MetricKey; label: string; unit: string }[] = [
  { key: 'pace', label: 'Pace', unit: 'min/km' },
  { key: 'duration', label: 'Duration', unit: 'min' },
  { key: 'heartRate', label: 'Heart Rate', unit: 'bpm' },
  { key: 'temperature', label: 'Temperature', unit: '°C' },
  { key: 'distance', label: 'Distance', unit: 'km' },
];
```

### 4. RunTypeFilter Component

```typescript
// src/components/RunTypeFilter.tsx
interface RunTypeFilterProps {
  selected: SessionType | 'all';
  onChange: (type: SessionType | 'all') => void;
}

const RUN_TYPE_OPTIONS: { value: SessionType | 'all'; label: string }[] = [
  { value: 'all', label: 'All' },
  { value: 'easy_run', label: 'Easy Run' },
  { value: 'long_run', label: 'Long Run' },
  { value: 'interval', label: 'Interval' },
  { value: 'tempo', label: 'Tempo' },
  { value: 'threshold', label: 'Threshold' },
  { value: 'recovery_run', label: 'Recovery' },
];
```

### 5. StatsChart Component

```typescript
// src/components/StatsChart.tsx
interface ChartDataPoint {
  date: string;        // ISO date
  dateLabel: string;   // "MMM DD" format
  value: number;       // metric value
  timestamp: number;   // for x-axis positioning
}

interface StatsChartProps {
  data: ChartDataPoint[];
  metric: MetricKey;
  trendLine: { startX: number; startY: number; endX: number; endY: number } | null;
  invertYAxis: boolean; // true for pace (lower = better)
}
```

### 6. Linear Regression Utility

```typescript
// src/services/statsCalculator.ts
export interface TrendLineResult {
  slope: number;
  intercept: number;
  startX: number;
  startY: number;
  endX: number;
  endY: number;
}

/**
 * Computes ordinary least squares linear regression.
 * Returns null if fewer than 3 points.
 */
export function linearRegression(
  points: { x: number; y: number }[]
): TrendLineResult | null;

/**
 * Extracts the metric value from an ActivityData record.
 * Returns undefined if the metric is not available.
 */
export function extractMetricValue(
  activity: ActivityData,
  metric: MetricKey
): number | undefined;

/**
 * Formats a metric value for display (e.g., pace as "5:30").
 */
export function formatMetricValue(value: number, metric: MetricKey): string;
```

### 7. Stats Data Transformer

```typescript
// src/services/statsDataTransformer.ts
export interface TransformInput {
  activities: ActivityData[];
  sessions: Session[];
  metric: MetricKey;
  runTypeFilter: SessionType | 'all';
}

export interface TransformOutput {
  dataPoints: ChartDataPoint[];
  trendLine: TrendLineResult | null;
}

export function transformStatsData(input: TransformInput): TransformOutput;
```

### 8. Layout / Navigation Update

Add a third nav item to `Layout.tsx`:

```typescript
const NAV_ITEMS = [
  { path: '/', label: 'Dashboard', icon: '🏠' },
  { path: '/week', label: 'Plan', icon: '📅' },
  { path: '/stats', label: 'Stats', icon: '📊' },
];
```

And register the route in `App.tsx`:

```typescript
<Route path="/stats" element={<StatsView />} />
```

## Data Models

No new persistent data models are needed. The feature reads from existing state:

- **`PlanState.activities: ActivityData[]`** — All recorded activities
- **`PlanState.plan.weeks[].sessions: Session[]`** — All planned sessions (for type lookup and date range)

### Derived Data Structures

```typescript
// Chart-ready data point
interface ChartDataPoint {
  date: string;        // "2025-06-15"
  dateLabel: string;   // "Jun 15"
  value: number;       // The metric value
  timestamp: number;   // Date.getTime() for numeric x-axis
}

// Metric extraction mapping
const METRIC_EXTRACTORS: Record<MetricKey, (a: ActivityData) => number | undefined> = {
  pace: (a) => a.averagePaceSecondsPerKm || undefined,
  duration: (a) => a.actualDurationMinutes || undefined,
  heartRate: (a) => a.averageHeartRate,
  temperature: (a) => a.temperature,
  distance: (a) => a.actualDistanceKm || undefined,
};
```

### Linear Regression Formula

The trend line uses ordinary least squares:

```
slope = (n * Σ(xi*yi) - Σxi * Σyi) / (n * Σ(xi²) - (Σxi)²)
intercept = (Σyi - slope * Σxi) / n
```

Where `xi` = timestamp (days since first data point), `yi` = metric value.

## Correctness Properties

*A property is a characteristic or behavior that should hold true across all valid executions of a system — essentially, a formal statement about what the system should do. Properties serve as the bridge between human-readable specifications and machine-verifiable correctness guarantees.*

### Property 1: Activity button visibility for non-rest sessions

*For any* session whose type is not "rest", the DetailView SHALL display an activity button (either "Log Activity" or "Edit Activity"). *For any* session whose type is "rest", no activity button SHALL be displayed.

**Validates: Requirements 1.1**

### Property 2: Activity button label reflects activity existence

*For any* non-rest session, if an activity record exists for that session, the button label SHALL be "Edit Activity"; otherwise, the button label SHALL be "Log Activity".

**Validates: Requirements 1.3**

### Property 3: Metric extraction correctness

*For any* valid activity and any selected metric key, the `extractMetricValue` function SHALL return the corresponding numeric field from the activity (pace → averagePaceSecondsPerKm, duration → actualDurationMinutes, heartRate → averageHeartRate, temperature → temperature, distance → actualDistanceKm), or undefined if the field is not set.

**Validates: Requirements 3.3**

### Property 4: Pace formatting validity

*For any* positive integer representing seconds per kilometer, `formatMetricValue(value, 'pace')` SHALL produce a string matching the pattern `M:SS` (e.g., "5:30") where the seconds portion is zero-padded to two digits and is between 00 and 59.

**Validates: Requirements 3.4**

### Property 5: Run type filtering correctness

*For any* set of activities linked to sessions of various types, and *for any* selected run type filter: if the filter is a specific type, the transformed output SHALL contain only data points from activities whose linked session matches that type; if the filter is "all", the output SHALL contain only data points from running session types (easy_run, long_run, interval, tempo, threshold, recovery_run), excluding swim, strength, race, and rest.

**Validates: Requirements 4.2, 4.3**

### Property 6: Chronological ordering of data points

*For any* set of activities, the `transformStatsData` function SHALL return data points sorted in ascending chronological order by date (i.e., for all consecutive pairs, `dataPoints[i].timestamp <= dataPoints[i+1].timestamp`).

**Validates: Requirements 5.1**

### Property 7: Date label formatting

*For any* valid ISO date string, the generated `dateLabel` SHALL match the format "MMM DD" (three-letter month abbreviation followed by a space and day number, e.g., "Jun 15", "Dec 3").

**Validates: Requirements 5.2**

### Property 8: Undefined metric values are omitted

*For any* set of activities where some have undefined/null values for the selected metric, the transformed output SHALL exclude those activities from the data points array. The number of output data points SHALL equal the number of input activities that have a defined, non-null value for the selected metric.

**Validates: Requirements 5.4**

### Property 9: Trend line threshold

*For any* set of data points, `linearRegression` SHALL return a non-null result if and only if the input contains 3 or more points. For fewer than 3 points, it SHALL return null.

**Validates: Requirements 6.1, 6.3**

### Property 10: Tooltip content includes date and formatted value

*For any* data point with a known date and metric value, the tooltip content SHALL include both the date string and the formatted metric value with its unit.

**Validates: Requirements 7.4**

## Error Handling

| Scenario | Handling |
|----------|----------|
| No activities exist | StatsView shows empty state message: "No activity data available. Log activities from your session details to see stats here." |
| No activities match filter | StatsView shows filter-specific message: "No activities found for the selected run type." |
| Activity save fails in DetailView | Error message displayed in the modal; form data retained; user can retry or cancel. |
| Metric value undefined for a data point | Data point silently omitted from chart; connecting line skips to next valid point. |
| Plan not loaded yet | StatsView shows loading spinner (same pattern as DashboardView). |
| Fewer than 3 data points | Chart renders without trend line; no error message needed. |
| Invalid/corrupt activity data | `extractMetricValue` returns undefined; point excluded from chart. |

## Testing Strategy

### Unit Tests (Example-Based)

- **DetailView button rendering**: Verify button appears for non-rest sessions, correct label based on activity existence.
- **ActivityEntry pre-population**: Verify form opens with correct initial values from session or existing activity.
- **MetricSelector**: Verify all 5 options render, default is "pace".
- **RunTypeFilter**: Verify all 7 options render, default is "All".
- **Empty states**: Verify correct messages for no data and no filter matches.
- **Responsive layout**: Verify stacking behavior at different viewport widths.
- **Tooltip display/dismiss**: Verify tooltip shows on tap, dismisses on outside tap.

### Property-Based Tests (Universal Properties)

Property-based tests use `fast-check` (already installed) via `@fast-check/vitest`.

Each property test runs a minimum of 100 iterations and is tagged with its design property reference.

| Property | Test File | What's Generated |
|----------|-----------|-----------------|
| P1: Button visibility | `DetailView.stats.pbt.test.tsx` | Random sessions of all types |
| P2: Button label | `DetailView.stats.pbt.test.tsx` | Random sessions ± existing activities |
| P3: Metric extraction | `statsCalculator.pbt.test.ts` | Random ActivityData objects × all MetricKeys |
| P4: Pace formatting | `statsCalculator.pbt.test.ts` | Random positive integers (60–900 range) |
| P5: Run type filtering | `statsDataTransformer.pbt.test.ts` | Random activity sets with mixed session types |
| P6: Chronological ordering | `statsDataTransformer.pbt.test.ts` | Random activity sets with random dates |
| P7: Date label formatting | `statsDataTransformer.pbt.test.ts` | Random ISO date strings |
| P8: Undefined metric omission | `statsDataTransformer.pbt.test.ts` | Random activities with some undefined fields |
| P9: Trend line threshold | `statsCalculator.pbt.test.ts` | Random arrays of 0–20 numeric points |
| P10: Tooltip content | `StatsChart.pbt.test.ts` | Random data points with various metrics |

### Integration Tests

- **Full flow**: Navigate to Stats, select metric, apply filter, verify chart updates.
- **DetailView → ActivityEntry → save → button update**: End-to-end activity logging flow.
- **Navigation**: Verify /stats route is accessible from bottom nav.

### Test Configuration

```typescript
// Example property test structure
import { test } from '@fast-check/vitest';
import fc from 'fast-check';

test.prop([fc.array(fc.record({...}), { minLength: 0, maxLength: 20 })])(
  'Feature: activity-stats-graphs, Property 9: Trend line threshold',
  (points) => {
    const result = linearRegression(points);
    if (points.length >= 3) {
      expect(result).not.toBeNull();
    } else {
      expect(result).toBeNull();
    }
  },
  { numRuns: 100 }
);
```

