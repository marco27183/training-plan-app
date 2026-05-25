# Requirements Document

## Introduction

This feature adds two capabilities to the training planner PWA: (1) the ability to log activity data directly from the session detail view, and (2) a new activity statistics graphs view where users can visualize their training metrics over time with filtering by run type.

## Glossary

- **Detail_View**: The session detail page rendered at `/detail/:sessionId` showing session information (RunningDetail, SwimDetail, StrengthDetail)
- **Activity_Entry_Form**: The modal dialog component (`ActivityEntry`) used to record actual activity data for a session
- **Stats_View**: A new page/section displaying activity data as time-series charts
- **Activity_Data**: A recorded activity linked to a session, containing metrics such as pace, duration, heart rate, temperature, and distance
- **Run_Type_Filter**: A control allowing users to filter displayed chart data by session type (easy_run, long_run, interval, tempo, threshold, recovery_run)
- **Metric**: A numeric value from ActivityData plotted on the y-axis (pace, duration, heart rate, temperature, distance)
- **Training_Period**: The date range from the plan start date to the plan race date

## Requirements

### Requirement 1: Log Activity from Detail View

**User Story:** As a runner, I want to log activity data from the session detail view, so that I can record my workout without navigating back to the calendar view.

#### Acceptance Criteria

1. WHEN a user opens the Detail_View for a session that is not of type "rest", THE Detail_View SHALL display a "Log Activity" button
2. WHEN the user clicks the "Log Activity" button, THE Detail_View SHALL open the Activity_Entry_Form pre-populated with the session's estimated distance
3. IF an activity already exists for the session, THEN THE Detail_View SHALL display an "Edit Activity" button instead of "Log Activity"
4. WHEN the user clicks the "Edit Activity" button, THE Detail_View SHALL open the Activity_Entry_Form pre-populated with the existing Activity_Data
5. WHEN the user submits the Activity_Entry_Form from the Detail_View, THE Detail_View SHALL save the activity, close the Activity_Entry_Form, remain on the Detail_View page, and update the displayed button from "Log Activity" to "Edit Activity"
6. IF the activity save fails, THEN THE Detail_View SHALL display an error message indicating the save was unsuccessful and retain the user's entered data in the Activity_Entry_Form

### Requirement 2: Activity Stats Navigation

**User Story:** As a runner, I want to access an activity statistics view from the app navigation, so that I can review my training trends.

#### Acceptance Criteria

1. THE Stats_View SHALL be accessible via a navigation item in the application bottom navigation bar, consistent with existing navigation items (Dashboard, Plan)
2. WHEN the user taps the Stats navigation item, THE application SHALL navigate to the Stats_View route
3. IF no Activity_Data exists for any session in the plan, THEN THE Stats_View SHALL display a text message indicating that no activity data is available to plot, in place of the chart area
4. IF Activity_Data exists but no data matches the currently applied Run_Type_Filter, THEN THE Stats_View SHALL display a text message indicating no data matches the selected filter

### Requirement 3: Metric Selection

**User Story:** As a runner, I want to choose which metric to plot, so that I can focus on the training aspect I care about.

#### Acceptance Criteria

1. THE Stats_View SHALL provide a metric selector with the following options: pace (averagePaceSecondsPerKm), duration (actualDurationMinutes), heart rate (averageHeartRate), temperature (temperature), and distance (actualDistanceKm)
2. THE Stats_View SHALL default the metric selector to pace on initial load
3. WHEN the user selects a Metric, THE Stats_View SHALL re-render the chart to plot that metric on the y-axis against date on the x-axis within 1 second of selection
4. THE Stats_View SHALL display pace values in min:sec per km format on the y-axis
5. THE Stats_View SHALL display duration values in minutes on the y-axis
6. THE Stats_View SHALL display heart rate values in bpm on the y-axis
7. THE Stats_View SHALL display temperature values in °C on the y-axis
8. THE Stats_View SHALL display distance values in km on the y-axis

### Requirement 4: Run Type Filtering

**User Story:** As a runner, I want to filter my stats by run type, so that I can compare performance within specific workout categories.

#### Acceptance Criteria

1. THE Stats_View SHALL provide a Run_Type_Filter with options: All, Easy Run, Long Run, Interval, Tempo, Threshold, Recovery Run
2. WHEN the user selects a run type filter other than "All", THE Stats_View SHALL update the chart to display only Activity_Data linked to sessions whose type matches the selected filter value
3. WHEN "All" is selected, THE Stats_View SHALL display Activity_Data from sessions of type easy_run, long_run, interval, tempo, threshold, and recovery_run, excluding non-running types (swim, strength, race, rest)
4. THE Run_Type_Filter SHALL default to "All" on initial load
5. IF the selected run type filter yields no matching Activity_Data, THEN THE Stats_View SHALL display a message indicating no activities exist for the selected run type

### Requirement 5: Chart Rendering

**User Story:** As a runner, I want to see my data plotted as a line or scatter chart, so that I can visually identify trends and patterns.

#### Acceptance Criteria

1. THE Stats_View SHALL render data points as a scatter plot with connecting lines ordered chronologically by date
2. THE Stats_View SHALL plot the x-axis as dates spanning the Training_Period in "MMM DD" format (e.g., "Jun 15")
3. THE Stats_View SHALL label the y-axis with the selected Metric unit
4. WHEN a data point has an undefined or null value for the selected Metric, THE Stats_View SHALL omit that data point from the chart without breaking the connecting line
5. WHILE the viewport width is below 600px, THE Stats_View SHALL render the chart area with a minimum width of 300px using horizontal scroll if needed

### Requirement 6: Trend Visualization

**User Story:** As a runner, I want to see a trend line over my data, so that I can understand whether my performance is improving.

#### Acceptance Criteria

1. WHEN the Stats_View displays 3 or more data points for the selected Metric and Run_Type_Filter combination, THE Stats_View SHALL display a linear regression trend line overlaid on the data points
2. THE Stats_View SHALL visually distinguish the trend line from individual data points using a dashed line style or a distinct color from the data point markers
3. IF fewer than 3 data points are available for the selected Metric and Run_Type_Filter combination, THEN THE Stats_View SHALL not display a trend line

### Requirement 7: Responsive Layout

**User Story:** As a runner, I want to view my stats graphs on my phone, so that I can check my progress on the go.

#### Acceptance Criteria

1. THE Stats_View SHALL render a usable layout at any viewport width from 320px to 1200px without horizontal scrolling or content overflow
2. WHILE the viewport width is below 600px, THE Stats_View SHALL stack the filter controls above the chart vertically
3. WHILE the viewport width is 600px or above, THE Stats_View SHALL display filter controls alongside the chart horizontally
4. WHEN a user taps a data point on a touch device, THE Stats_View SHALL display a tooltip showing the date and the numeric value (with unit) of that data point
5. WHEN a user taps outside the tooltip or taps another data point, THE Stats_View SHALL dismiss the currently displayed tooltip
6. THE Stats_View SHALL render touch targets for data points at a minimum size of 44×44 CSS pixels
7. WHILE the viewport width is below 600px, THE Stats_View SHALL render the chart area with a minimum height of 200px
