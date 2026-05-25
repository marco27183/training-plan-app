# Requirements Document

## Introduction

A dashboard home page for the half marathon training planner PWA that serves as the default landing page when opening the app. The dashboard provides an at-a-glance overview of the user's training status, including today's sessions, current training block and week, overall progress, and upcoming sessions for the next few days. The goal is to motivate the user by surfacing progress and making daily training information immediately accessible without navigation.

## Glossary

- **Dashboard**: The main landing page component displayed at the root route (/) of the application
- **Planner**: The half marathon training planner PWA application
- **Session**: A single training activity (run, swim, or strength) scheduled on a specific day
- **Training_Plan**: The complete periodized schedule of sessions from start date through race day
- **Training_Block**: A multi-week phase within the periodized plan (base, build, peak, taper)
- **Today_Section**: The dashboard area displaying sessions scheduled for the current date
- **Progress_Summary**: The dashboard area showing overall training completion and current position in the plan
- **Upcoming_Section**: The dashboard area showing sessions for the next 2-3 days after today
- **Week_View**: The existing weekly calendar view showing seven days of scheduled sessions

## Requirements

### Requirement 1: Dashboard as Default Landing Page

**User Story:** As a runner, I want the dashboard to be the first thing I see when opening the app, so that I immediately know what training I have today without navigating.

#### Acceptance Criteria

1. WHEN the user opens the application, THE Planner SHALL render the Dashboard view at the root route (/) displaying all Sessions scheduled for the current date, including each Session's type, title, and duration
2. THE Planner SHALL make the Week_View accessible at a dedicated route (/week) via navigation controls
3. IF no Sessions are scheduled for the current date, THEN THE Dashboard SHALL display a message indicating that no training is planned for today
4. THE Dashboard SHALL include a labeled navigation element that allows the user to switch to the Week_View, and THE Week_View SHALL include a labeled navigation element that allows the user to return to the Dashboard
5. WHEN the user navigates from the Dashboard to the Week_View, THE Planner SHALL display the week containing the current date

### Requirement 2: Today's Sessions Display

**User Story:** As a runner, I want to see today's sessions prominently on the dashboard, so that I know exactly what workouts I need to do today.

#### Acceptance Criteria

1. THE Dashboard SHALL display all sessions scheduled for the current device-local date in a Today_Section positioned at the top of the page content, ordered by session type in the following priority: running sessions first, then swim, then strength
2. WHEN today has one or more sessions, THE Today_Section SHALL display each session with its type, title, duration in minutes, and completion status
3. WHEN today has no scheduled sessions, THE Today_Section SHALL display a message indicating that today is a rest day
4. WHEN a running session (easy_run, long_run, interval, tempo, threshold, or recovery_run) that has a defined pace target is displayed in the Today_Section, THE Dashboard SHALL include the target pace range in min:sec/km format
5. WHEN the user taps a session in the Today_Section, THE Dashboard SHALL navigate to the detail view for that session
6. THE Today_Section SHALL display a completion control for each session that allows the user to toggle the session between completed and not-completed states
7. WHEN the user toggles a session completion state in the Today_Section, THE Dashboard SHALL persist the change to storage within 1 second

### Requirement 3: Training Progress Summary

**User Story:** As a runner, I want to see where I am in my training plan, so that I feel motivated by my progress and understand the current training phase.

#### Acceptance Criteria

1. THE Progress_Summary SHALL display the Training_Block name (base, build, peak, or taper) corresponding to the week that contains today's date
2. THE Progress_Summary SHALL display the week number that contains today's date out of the total number of weeks in the plan (e.g., "Week 7 of 19")
3. THE Progress_Summary SHALL display the overall completion percentage, rounded to the nearest whole number, calculated as the number of completed sessions divided by the total number of sessions scheduled up to and including the current date
4. THE Progress_Summary SHALL display a visual progress indicator (progress bar or similar) representing the elapsed proportion of the total training plan duration, calculated as the number of days elapsed since the plan start date divided by the total number of days in the plan, capped at 100%
5. THE Progress_Summary SHALL display the number of days remaining until race day, showing 0 on race day itself
6. WHEN all sessions scheduled up to and including the current date are marked completed, THE Progress_Summary SHALL display a visual indicator acknowledging full adherence
7. IF one or more sessions scheduled up to and including the current date are not completed, THEN THE Progress_Summary SHALL hide the full adherence indicator

### Requirement 4: Upcoming Sessions Preview

**User Story:** As a runner, I want to see what's coming up in the next few days, so that I can mentally prepare and plan my schedule ahead.

#### Acceptance Criteria

1. THE Upcoming_Section SHALL display sessions scheduled for the next 3 calendar days after today
2. THE Upcoming_Section SHALL group sessions by date with a date label showing the weekday name and calendar date for each group, and display sessions within each group in chronological order based on their scheduled position
3. WHEN an upcoming day has no scheduled sessions, THE Upcoming_Section SHALL display that day with a rest day indicator that is visually distinct from days containing sessions
4. THE Upcoming_Section SHALL display each session with its type, title, and duration in minutes
5. WHEN the user taps a session in the Upcoming_Section, THE Planner SHALL navigate to the detail view for that session
6. WHEN the current date is within 3 days of the end of the training plan, THE Upcoming_Section SHALL display only the remaining days up to and including race day

### Requirement 5: Mobile-First Layout

**User Story:** As a runner using an iPhone, I want the dashboard to be optimized for mobile viewing, so that I can quickly glance at my training status on my phone.

#### Acceptance Criteria

1. THE Planner SHALL render all content within a single scrollable column layout for viewport widths from 375 pixels to 428 pixels, with no content clipped or hidden beyond the viewport width
2. THE Planner SHALL display today's scheduled Sessions, the weekly completion summary, and the upcoming Sessions in a vertical stack without requiring horizontal scrolling at any viewport width of 375 pixels or above
3. THE Planner SHALL use tap targets with a minimum size of 44x44 CSS pixels for all interactive elements, including Workout_Cards, navigation controls, and completion controls
4. THE Planner SHALL render today's scheduled Sessions and the weekly completion summary entirely within the visible viewport on devices with a viewport height of 667 CSS pixels or greater, without requiring the user to scroll
5. WHILE the device has no network connection, THE Planner SHALL display all sections using data persisted in IndexedDB_Store, with no section showing empty or missing content if data was previously stored

### Requirement 6: Session Type Visual Differentiation

**User Story:** As a runner, I want to quickly distinguish between session types on the dashboard, so that I can identify my workouts at a glance.

#### Acceptance Criteria

1. THE Dashboard SHALL display each session with a unique combination of border color, background color, and icon that distinguishes each session type (easy_run, long_run, interval, tempo, threshold, recovery_run, swim, strength) from all other session types
2. THE Dashboard SHALL use the same session type color, background color, and icon mapping as the existing Week_View so that a given session type is visually identical in both views
3. WHEN a session is marked as completed, THE Dashboard SHALL display the session with reduced opacity and a strikethrough on the session title, while preserving the session type visual indicators
4. WHEN a session is marked as completed, THE Dashboard SHALL display a filled checkmark indicator on the session card that is visually distinct from the unfilled circle shown on non-completed sessions
