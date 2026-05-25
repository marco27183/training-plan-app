# Implementation Plan: Activity Stats Graphs

## Overview

This plan implements two capabilities: (1) a "Log Activity" / "Edit Activity" button in the session DetailView, and (2) a new Stats view at `/stats` with time-series charts, metric selection, run type filtering, trend lines, and responsive layout. Implementation proceeds from pure utilities → UI components → wiring → styling → tests.

## Tasks

- [x] 1. Install dependencies and create pure utility services
  - [x] 1.1 Install recharts dependency
    - Run `npm install recharts` to add the charting library
    - _Requirements: 5.1_

  - [x] 1.2 Create statsCalculator service
    - Create `src/services/statsCalculator.ts`
    - Implement `linearRegression(points)` — returns TrendLineResult or null if fewer than 3 points
    - Implement `extractMetricValue(activity, metric)` — maps MetricKey to the corresponding ActivityData field
    - Implement `formatMetricValue(value, metric)` — formats pace as "M:SS", duration in minutes, heart rate in bpm, temperature in °C, distance in km
    - Export `MetricKey` type and `TrendLineResult` interface
    - _Requirements: 3.1, 3.4, 3.5, 3.6, 3.7, 3.8, 6.1, 6.3_

  - [x] 1.3 Create statsDataTransformer service
    - Create `src/services/statsDataTransformer.ts`
    - Implement `transformStatsData(input: TransformInput): TransformOutput`
    - Join activities with sessions to resolve session type
    - Filter by run type (specific type or "all" running types, excluding swim/strength/race/rest)
    - Extract selected metric, omit activities with undefined/null metric values
    - Sort data points chronologically by date
    - Generate dateLabel in "MMM DD" format
    - Compute trend line via `linearRegression` if ≥3 valid data points
    - Export `ChartDataPoint`, `TransformInput`, `TransformOutput` interfaces
    - _Requirements: 4.2, 4.3, 5.1, 5.2, 5.4, 6.1, 6.3_

- [x] 2. Write property tests for utility services
  - [x] 2.1 Write property tests for statsCalculator
    - Create `src/services/statsCalculator.pbt.test.ts`
    - **Property 3: Metric extraction correctness** — for any valid ActivityData and MetricKey, extractMetricValue returns the correct field or undefined
    - **Property 4: Pace formatting validity** — for any positive integer (seconds/km), formatMetricValue produces "M:SS" pattern with zero-padded seconds 00–59
    - **Property 9: Trend line threshold** — linearRegression returns non-null iff input has ≥3 points, null otherwise
    - **Validates: Requirements 3.3, 3.4, 6.1, 6.3**

  - [x] 2.2 Write property tests for statsDataTransformer
    - Create `src/services/statsDataTransformer.pbt.test.ts`
    - **Property 5: Run type filtering correctness** — output contains only matching session types
    - **Property 6: Chronological ordering** — output dataPoints are sorted ascending by timestamp
    - **Property 7: Date label formatting** — dateLabel matches "MMM DD" format
    - **Property 8: Undefined metric omission** — output count equals input activities with defined metric values
    - **Validates: Requirements 4.2, 4.3, 5.1, 5.2, 5.4**

- [x] 3. Checkpoint - Verify utility services
  - Ensure all tests pass, ask the user if questions arise.

- [x] 4. Add Log Activity button to DetailView
  - [x] 4.1 Enhance DetailView with activity button
    - Modify `src/components/DetailView.tsx`
    - Look up existing activity for the session from `state.activities`
    - If session type is not "rest", render a "Log Activity" button (or "Edit Activity" if activity exists)
    - On click, open the existing `ActivityEntry` modal with appropriate pre-population (session's estimatedDistanceKm for new, existing ActivityData for edit)
    - On save, close modal, remain on DetailView, button label updates
    - On save failure, display error message and retain form data
    - _Requirements: 1.1, 1.2, 1.3, 1.4, 1.5, 1.6_

  - [x] 4.2 Write property tests for DetailView activity button
    - Create `src/components/DetailView.stats.pbt.test.tsx`
    - **Property 1: Activity button visibility** — button shown for non-rest sessions, hidden for rest
    - **Property 2: Activity button label** — "Edit Activity" when activity exists, "Log Activity" otherwise
    - **Validates: Requirements 1.1, 1.3**

- [x] 5. Create Stats view components
  - [x] 5.1 Create MetricSelector component
    - Create `src/components/MetricSelector.tsx`
    - Render 5 metric options: pace, duration, heart rate, temperature, distance
    - Accept `selected` and `onChange` props
    - Default selection is "pace"
    - Use accessible radio group or segmented control pattern
    - _Requirements: 3.1, 3.2_

  - [x] 5.2 Create RunTypeFilter component
    - Create `src/components/RunTypeFilter.tsx`
    - Render 7 filter options: All, Easy Run, Long Run, Interval, Tempo, Threshold, Recovery Run
    - Accept `selected` and `onChange` props
    - Default selection is "All"
    - Use accessible radio group or button group pattern
    - _Requirements: 4.1, 4.4_

  - [x] 5.3 Create StatsChart component
    - Create `src/components/StatsChart.tsx`
    - Use Recharts `ComposedChart` with `Scatter` and `Line` for data points with connecting lines
    - Accept `data: ChartDataPoint[]`, `metric: MetricKey`, `trendLine`, and `invertYAxis` props
    - Render x-axis with "MMM DD" date labels, y-axis with metric unit
    - Invert y-axis for pace (lower pace = higher on chart)
    - Render dashed trend line as `ReferenceLine` or `Line` when provided
    - Implement tooltip showing date and formatted metric value on data point tap
    - Dismiss tooltip on outside tap or another data point tap
    - Set minimum touch target size of 44×44px for data points
    - Handle empty data gracefully (no crash)
    - _Requirements: 5.1, 5.2, 5.3, 6.1, 6.2, 7.4, 7.5, 7.6_

  - [x] 5.4 Create StatsView container component
    - Create `src/components/StatsView.tsx`
    - Read activities and plan sessions from `PlanContext`
    - Manage state for selectedMetric (default: 'pace') and selectedRunType (default: 'all')
    - Call `transformStatsData` with current selections
    - Render MetricSelector, RunTypeFilter, and StatsChart
    - Show empty state message when no activities exist: "No activity data available. Log activities from your session details to see stats here."
    - Show filter-specific message when no data matches: "No activities found for the selected run type."
    - Show loading spinner while plan is loading
    - _Requirements: 2.3, 2.4, 3.2, 3.3, 4.4, 4.5_

- [x] 6. Wire up navigation and routing
  - [x] 6.1 Add Stats nav item and route
    - Modify `src/components/Layout.tsx` — add `{ path: '/stats', label: 'Stats', icon: '📊' }` to NAV_ITEMS
    - Modify `src/App.tsx` — import StatsView and add `<Route path="/stats" element={<StatsView />} />`
    - _Requirements: 2.1, 2.2_

- [x] 7. Add CSS styling with responsive layout and dark mode
  - [x] 7.1 Create StatsView styles
    - Create `src/components/StatsView.css`
    - Stack filter controls above chart vertically when viewport < 600px
    - Display filter controls alongside chart horizontally when viewport ≥ 600px
    - Set chart area minimum height of 200px on mobile
    - Set chart area minimum width of 300px with horizontal scroll if needed on mobile
    - Ensure usable layout from 320px to 1200px without overflow
    - Support dark mode via existing CSS custom properties / media query pattern
    - Style MetricSelector and RunTypeFilter with consistent button/radio appearance
    - _Requirements: 7.1, 7.2, 7.3, 7.7, 5.5_

- [x] 8. Checkpoint - Full integration verification
  - Ensure all tests pass, ask the user if questions arise.

- [x] 9. Write component and integration tests
  - [x] 9.1 Write unit tests for StatsView components
    - Create `src/components/StatsView.test.tsx`
    - Test MetricSelector renders all 5 options, defaults to pace
    - Test RunTypeFilter renders all 7 options, defaults to All
    - Test empty state messages display correctly
    - Test metric selection triggers chart re-render
    - Test run type filter updates chart data
    - _Requirements: 2.3, 2.4, 3.1, 3.2, 4.1, 4.4, 4.5_

  - [x] 9.2 Write unit tests for DetailView activity button
    - Create `src/components/DetailView.activity.test.tsx`
    - Test button appears for non-rest sessions
    - Test button hidden for rest sessions
    - Test "Log Activity" label when no activity exists
    - Test "Edit Activity" label when activity exists
    - Test modal opens on button click with correct pre-population
    - _Requirements: 1.1, 1.2, 1.3, 1.4_

  - [x] 9.3 Write property test for StatsChart tooltip
    - Create `src/components/StatsChart.pbt.test.tsx`
    - **Property 10: Tooltip content includes date and formatted value**
    - **Validates: Requirements 7.4**

- [x] 10. Final checkpoint - Ensure all tests pass
  - Ensure all tests pass, ask the user if questions arise.

## Notes

- Tasks marked with `*` are optional and can be skipped for faster MVP
- Each task references specific requirements for traceability
- Checkpoints ensure incremental validation
- Property tests validate universal correctness properties from the design document
- Unit tests validate specific examples and edge cases
- The existing `ActivityEntry` component is reused — no new modal needs to be built
- Recharts is the only new dependency; all other libraries are already installed

## Task Dependency Graph

```json
{
  "waves": [
    { "id": 0, "tasks": ["1.1"] },
    { "id": 1, "tasks": ["1.2", "1.3"] },
    { "id": 2, "tasks": ["2.1", "2.2", "4.1"] },
    { "id": 3, "tasks": ["4.2", "5.1", "5.2", "5.3"] },
    { "id": 4, "tasks": ["5.4"] },
    { "id": 5, "tasks": ["6.1", "7.1"] },
    { "id": 6, "tasks": ["9.1", "9.2", "9.3"] }
  ]
}
```
