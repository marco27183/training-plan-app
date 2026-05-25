# Requirements Document

## Introduction

A monthly calendar grid view for the Half Marathon Training Planner PWA that replaces or supplements the existing week-based list view. The monthly view displays all days of a month in an Outlook-style grid layout (7 columns for Monday through Sunday, rows for each week), providing an at-a-glance overview of the entire training month. Each day cell shows compact session indicators, and users can tap a day to see full details. The view supports drag-and-drop session rearrangement, completion tracking, and month-to-month navigation. The design is optimized for mobile viewports (375-428px) where space is limited.

## Glossary

- **Month_View**: The calendar grid component displaying all days of a selected month in a 7-column layout
- **Day_Cell**: A single cell within the Month_View grid representing one calendar day
- **Session_Indicator**: A compact visual element (colored dot, icon, or abbreviated label) within a Day_Cell representing a scheduled session
- **Month_Navigation**: The controls allowing the user to move between months (forward and back)
- **Day_Detail_Panel**: An expanded view showing full session details for a selected day
- **Planner**: The half marathon training planner PWA application
- **Session**: A single training activity (run, swim, or strength) scheduled on a specific day
- **Training_Plan**: The complete periodized schedule of sessions from the current date through race day
- **Workout_Card**: A UI element representing a single session that can be moved between days
- **IndexedDB_Store**: The client-side database used for persistent storage of plan data

## Requirements

### Requirement 1: Monthly Grid Layout

**User Story:** As a runner, I want to see my entire training month in a calendar grid, so that I can get an overview of my training load and plan ahead.

#### Acceptance Criteria

1. THE Month_View SHALL display days in a grid with 7 columns representing Monday through Sunday and one row per calendar week of the displayed month
2. THE Month_View SHALL display all days belonging to the selected month, including leading days from the previous month and trailing days from the next month needed to complete the first and last grid rows
3. THE Month_View SHALL visually distinguish days belonging to the current month from leading and trailing days of adjacent months by rendering adjacent-month days at an opacity between 0.4 and 0.6 relative to current-month days
4. THE Month_View SHALL render the grid to fit within a mobile viewport of 375-428px width without requiring horizontal scrolling, with each Day_Cell maintaining a minimum tap target size of 44x44 pixels
5. WHEN the Month_View is displayed, THE Planner SHALL show column headers indicating the day names (Mon, Tue, Wed, Thu, Fri, Sat, Sun) above the grid
6. THE Month_View SHALL display the calendar day number (1-31) within each Day_Cell so that the user can identify the date represented by each cell
7. WHEN the Month_View is displayed for the first time in a session, THE Planner SHALL show the month containing the current date as the initially selected month

### Requirement 2: Session Indicators in Day Cells

**User Story:** As a runner, I want to see at a glance which days have sessions and what type they are, so that I can quickly assess my training distribution across the month.

#### Acceptance Criteria

1. WHEN a day has one or more scheduled sessions, THE Day_Cell SHALL display a Session_Indicator for each session on that day
2. THE Session_Indicator SHALL use a distinct color for each session type: one color for running sessions, one color for swim sessions, and one color for strength sessions
3. THE Session_Indicator SHALL display as a compact element (colored dot or small icon) that fits within the constrained Day_Cell dimensions on mobile viewports
4. WHEN a day has more than 3 sessions, THE Day_Cell SHALL display indicators for the first 3 sessions and a numeric overflow label indicating the count of additional sessions
5. WHEN a session is marked as completed, THE Session_Indicator SHALL display a visual distinction from non-completed sessions (such as reduced opacity or a checkmark overlay)
6. WHEN a day has no scheduled sessions, THE Day_Cell SHALL remain empty without any session indicators

### Requirement 3: Current Day Highlighting

**User Story:** As a runner, I want to see which day is today in the calendar, so that I can quickly orient myself within the training plan.

#### Acceptance Criteria

1. WHEN the displayed month contains the current date, THE Month_View SHALL highlight the Day_Cell for today with a distinct background color or border that differentiates it from other days
2. WHEN the displayed month does not contain the current date, THE Month_View SHALL not highlight any Day_Cell

### Requirement 4: Month Navigation

**User Story:** As a runner, I want to navigate between months, so that I can review past training and preview upcoming weeks.

#### Acceptance Criteria

1. THE Month_Navigation SHALL display the currently selected month and year as a header label (e.g., "May 2026")
2. WHEN the user taps the forward navigation control, THE Planner SHALL display the next month in the Month_View
3. WHEN the user taps the back navigation control, THE Planner SHALL display the previous month in the Month_View
4. WHEN the user swipes left on the Month_View, THE Planner SHALL navigate to the next month
5. WHEN the user swipes right on the Month_View, THE Planner SHALL navigate to the previous month
6. THE Month_Navigation SHALL constrain navigation to months that overlap with the Training_Plan date range (May 2026 through September 2026)
7. IF the user attempts to navigate beyond the Training_Plan date range, THEN THE Month_Navigation SHALL disable the corresponding navigation control and not change the displayed month

### Requirement 5: Day Detail Interaction

**User Story:** As a runner, I want to tap a day to see the full details of that day's sessions, so that I can understand exactly what workouts are planned.

#### Acceptance Criteria

1. WHEN the user taps a Day_Cell that contains one or more sessions, THE Planner SHALL display the Day_Detail_Panel showing all sessions for that day as Workout_Cards, each displaying the session type icon, type label, title, duration in minutes, completion state, and export button (when applicable), ordered by session type: running sessions first, then swim, then strength
2. WHEN the user taps a Day_Cell that contains no sessions, THE Planner SHALL display the Day_Detail_Panel with an empty state message indicating no sessions are scheduled
3. WHILE the Day_Detail_Panel is displayed, THE Planner SHALL show the selected date as a header within the panel in a human-readable format including the day of week and full date (e.g., "Monday, May 18, 2026")
4. WHEN the user taps a close control or swipes down on the Day_Detail_Panel by at least 80px, THE Planner SHALL dismiss the panel and return to the Month_View
5. WHILE the Day_Detail_Panel is displayed, THE Planner SHALL allow the user to toggle session completion by tapping the completion control on a Workout_Card
6. WHEN a session completion state is toggled in the Day_Detail_Panel, THE Planner SHALL update the corresponding Session_Indicator in the Month_View grid within 200 milliseconds without requiring the user to dismiss the panel
7. IF the user navigates to a different month while the Day_Detail_Panel is displayed, THEN THE Planner SHALL dismiss the Day_Detail_Panel before displaying the new month

### Requirement 6: Drag-and-Drop Session Rearrangement

**User Story:** As a runner, I want to drag sessions between days in the monthly view, so that I can rearrange my schedule without switching to the week view.

#### Acceptance Criteria

1. WHEN the user long-presses a Session_Indicator in a Day_Cell for at least 500 milliseconds with no more than 5px movement during the press, THE Planner SHALL initiate drag mode for that session
2. WHILE a session is being dragged, THE Planner SHALL display a visual preview following the touch point and highlight the Day_Cell currently under the pointer with a distinct background or border style
3. WHEN the user drops a session on a different Day_Cell that falls within the Training_Plan date range, THE Planner SHALL move that session to the target date, append it after any existing sessions on that day, and persist the change to IndexedDB_Store within 1 second
4. WHEN a session is moved to a different day via drag-and-drop, THE Planner SHALL update the Session_Indicators in both the source and target Day_Cells before the next user interaction is accepted
5. IF the user drops a session on a Day_Cell that falls outside the Training_Plan date range, on a non-Day_Cell area, or cancels the drag by lifting without a valid target, THEN THE Planner SHALL return the session to its original position without modifying the schedule
6. THE Planner SHALL allow dragging sessions between any Day_Cells within the visible Month_View grid that fall within the Training_Plan date range, including days in adjacent months shown as leading or trailing days

### Requirement 7: View Toggle

**User Story:** As a runner, I want to switch between the monthly calendar view and the weekly list view, so that I can use whichever layout suits my current needs.

#### Acceptance Criteria

1. THE Planner SHALL provide a view toggle control visible in both Month_View and Week_View that allows switching between the two views
2. WHEN the user selects the Month_View from the toggle control, THE Planner SHALL display the monthly calendar grid for the month containing the previously viewed week
3. WHEN the user selects the Week_View from the toggle control and a day has been selected in the Month_View, THE Planner SHALL display the week containing that selected day
4. WHEN the user selects the Week_View from the toggle control and no day has been selected in the Month_View, THE Planner SHALL display the week containing the first day of the currently displayed month
5. THE Planner SHALL persist the user's last selected view preference to IndexedDB_Store so that the same view is displayed on subsequent app launches
6. IF no persisted view preference exists, THEN THE Planner SHALL default to displaying the Week_View on first launch
7. WHEN the user taps a Day_Cell in the Month_View and then selects the Week_View toggle, THE Planner SHALL navigate to the week containing the tapped day

### Requirement 8: Training Plan Date Range Display

**User Story:** As a runner, I want the calendar to clearly show which days are within my training plan, so that I can distinguish training days from days outside the plan.

#### Acceptance Criteria

1. THE Month_View SHALL visually distinguish days that fall within the Training_Plan date range (May 12 - September 19, 2026) from days that fall outside the plan
2. WHEN a day falls outside the Training_Plan date range, THE Day_Cell SHALL display with a muted or disabled appearance and SHALL not accept drag-and-drop targets
3. WHEN a day falls within the Training_Plan date range but has no sessions, THE Day_Cell SHALL display as an active rest day without muted styling
