# Requirements Document

## Introduction

A Progressive Web App (PWA) training planner for half marathon preparation targeting September 19, 2026. The application provides a periodized training plan combining running, swimming, and strength training sessions. It is installable on iPhone, works fully offline with persistent storage, and allows flexible session management through drag-and-drop rearrangement. The plan is tailored for a 29-year-old male runner with ~3 years experience, currently running 60-80km/week, targeting a 3:55-4:00 min/km race pace.

## Glossary

- **Planner**: The half marathon training planner PWA application
- **Session**: A single training activity (run, swim, or strength) scheduled on a specific day
- **Training_Plan**: The complete periodized schedule of sessions from the current date through race day
- **Week_View**: The primary UI displaying seven days of scheduled sessions
- **Service_Worker**: The background script enabling offline functionality and caching
- **IndexedDB_Store**: The client-side database used for persistent storage of plan data
- **Workout_Card**: A UI element representing a single session that can be moved between days
- **Garmin_Export**: A structured workout file compatible with Garmin Connect import
- **Training_Block**: A multi-week phase within the periodized plan (e.g., base, build, peak, taper)
- **Limited_Period**: The reduced-volume training window from July 15 to August 5, 2026
- **Taper_Period**: The final 2-3 weeks before race day with reduced training load

## Requirements

### Requirement 1: PWA Installation and Offline Support

**User Story:** As a runner, I want to install the app on my iPhone and use it without internet, so that I can check my training plan anywhere including during outdoor sessions.

#### Acceptance Criteria

1. THE Planner SHALL serve a valid Web App Manifest with name, icons (at least 192x192 and 512x512 PNG), start URL, and display mode set to standalone
2. THE Planner SHALL register a Service_Worker that caches all application shell assets (HTML, CSS, JavaScript, and icons) for offline use
3. WHILE the device has no network connection, THE Planner SHALL load and display all application views from the Service_Worker cache within 3 seconds
4. WHILE the device has no network connection, THE Planner SHALL allow all read and write operations on the Training_Plan with the same feature availability as when online
5. THE Planner SHALL meet Apple PWA requirements for Add to Home Screen installation on iOS Safari 16.4 or later, including apple-touch-icon meta tags and apple-mobile-web-app-capable declaration
6. WHEN the Service_Worker has finished caching all application assets, THE Planner SHALL indicate to the user that the application is ready for offline use

### Requirement 2: Persistent Storage

**User Story:** As a runner, I want my training plan and completion status to survive app restarts and phone reboots, so that I never lose my data.

#### Acceptance Criteria

1. THE Planner SHALL store all Training_Plan data in IndexedDB_Store, including session definitions, schedule assignments, completion states, and any user modifications
2. WHEN the application is closed and reopened, THE Planner SHALL restore the Training_Plan to its last persisted state including all Session completion marks, moved Sessions, and modified Sessions
3. WHEN the device is restarted, THE Planner SHALL restore the Training_Plan to its last persisted state including all Session completion marks, moved Sessions, and modified Sessions
4. WHEN a Session is modified, moved, or marked complete, THE Planner SHALL persist the change to IndexedDB_Store within 1 second of the user action completing
5. IF IndexedDB_Store is unavailable, THEN THE Planner SHALL fall back to localStorage and display a persistent non-blocking warning indicating that storage capacity is limited
6. IF a persist operation to IndexedDB_Store fails, THEN THE Planner SHALL retry the write up to 3 times and display an error message indicating that data may not be saved if all retries fail
7. IF localStorage is used as fallback and the data exceeds 4 MB, THEN THE Planner SHALL display an error message indicating that storage capacity has been reached and prevent further modifications until storage is available

### Requirement 3: Session Rearrangement

**User Story:** As a runner, I want to move training sessions between days, so that I can adapt my schedule to real-life constraints without losing the planned workouts.

#### Acceptance Criteria

1. THE Planner SHALL display each Session as a Workout_Card within the Week_View
2. WHEN the user drags a Workout_Card to a different day, THE Planner SHALL move that Session to the target day and append it after any existing sessions on that day
3. WHEN the user long-presses a Workout_Card on a touch device for at least 500 milliseconds, THE Planner SHALL initiate drag mode for that card
4. WHEN a Session is moved to a different day, THE Planner SHALL persist the new schedule to IndexedDB_Store
5. WHEN a Session is being dragged, THE Planner SHALL display a visual preview of the card following the pointer or touch point and highlight the drop target day
6. THE Planner SHALL allow moving Sessions between days within the same week and across different weeks
7. IF the user drops a Workout_Card on an invalid target or cancels the drag, THEN THE Planner SHALL return the Workout_Card to its original position without modifying the schedule

### Requirement 4: Session Completion Tracking

**User Story:** As a runner, I want to mark sessions as completed, so that I can track my adherence to the training plan.

#### Acceptance Criteria

1. WHEN the user taps the completion control on a Workout_Card, THE Planner SHALL toggle the Session between completed and not-completed states
2. WHEN a Session is toggled to completed, THE Planner SHALL display a distinct visual indicator differentiating it from not-completed sessions, and WHEN a Session is toggled back to not-completed, THE Planner SHALL remove that visual indicator
3. WHEN a Session completion state changes, THE Planner SHALL persist the updated state to IndexedDB_Store within 1 second
4. THE Planner SHALL display a weekly summary showing the count of completed sessions versus total planned sessions, updated immediately when a Session is toggled
5. WHEN a new Session is created, THE Planner SHALL set its completion state to not-completed by default

### Requirement 5: Garmin Connect Export

**User Story:** As a runner who uses a Garmin watch, I want to export structured workouts to Garmin Connect, so that I can follow guided workouts during my sessions.

#### Acceptance Criteria

1. WHEN the user selects export on a running Session, THE Garmin_Export SHALL generate a workout file in FIT format containing the structured workout steps
2. THE Garmin_Export SHALL include workout steps with target paces (in min/km), durations (in minutes or seconds), and rest intervals (in minutes or seconds) corresponding to the values defined in the Session
3. WHEN the user selects export on a running Session, THE Planner SHALL trigger a file download of the generated Garmin_Export file to the device for manual upload to Garmin Connect
4. THE Garmin_Export SHALL support interval, tempo, threshold, and easy run session types, mapping each to the corresponding Garmin workout step structure (repeat steps for intervals, target pace steps for tempo/threshold, and open pace range steps for easy runs)
5. IF a Session has no structured pace targets (e.g., swim or strength), THEN THE Planner SHALL hide or disable the export control for that Session so that the user cannot initiate an export
6. IF the Garmin_Export file generation fails, THEN THE Planner SHALL display an error message indicating the export could not be completed and SHALL not download a file to the device

### Requirement 6: Periodized Training Plan Generation

**User Story:** As a runner targeting a half marathon on September 19, 2026, I want a well-structured periodized plan, so that I can progressively build fitness and peak on race day.

#### Acceptance Criteria

1. THE Training_Plan SHALL span from May 12, 2026 to September 19, 2026 (19 weeks and 2 days)
2. THE Training_Plan SHALL organize weeks into Training_Blocks in the following order: base building (minimum 4 weeks), build (minimum 4 weeks), peak (minimum 2 weeks), and taper (2-3 weeks)
3. THE Training_Plan SHALL apply progressive overload by increasing weekly running volume by no more than 10% per week within each Training_Block, with a recovery week every 3rd or 4th week that reduces volume by 20-30% relative to the preceding week
4. THE Training_Plan SHALL include a Taper_Period of 2-3 weeks immediately before race day, reducing weekly running volume by 20-40% per week relative to the final peak week
5. WHILE the Limited_Period is active (July 15 - August 5, 2026), THE Training_Plan SHALL reduce weekly running volume to 50-70% of the preceding week
6. THE Training_Plan SHALL schedule 6 running sessions per week
7. THE Training_Plan SHALL not schedule running sessions on Tuesdays by default
8. THE Training_Plan SHALL target a race pace of 3:55-4:00 min/km for pace-specific workouts

### Requirement 7: Running Session Variety

**User Story:** As a runner, I want a mix of workout types in my plan, so that I can develop all the physiological systems needed for half marathon performance.

#### Acceptance Criteria

1. THE Training_Plan SHALL include at least 3 easy/recovery runs per week at 4:30-5:00 min/km pace
2. THE Training_Plan SHALL include at least 1 interval session per week with 4-10 repetitions of 400m-1600m at 3:30-3:50 min/km pace, with recovery jog intervals of 60-120 seconds between repetitions
3. THE Training_Plan SHALL include at least 1 tempo/threshold session per week at 3:55-4:10 min/km pace with a continuous effort duration of 15-40 minutes
4. THE Training_Plan SHALL include a weekly long run at 4:40-5:10 min/km pace, progressing from 90 minutes to 120 minutes by increasing duration by no more than 10 minutes per week
5. THE Training_Plan SHALL include 4-8 strides of 80-100 meters within easy runs at least twice per week
6. WHEN a recovery week is scheduled, THE Training_Plan SHALL reduce weekly running volume by 20-30% compared to the preceding week and replace interval or tempo sessions with easy-paced running

### Requirement 8: Swimming Sessions

**User Story:** As a runner who cross-trains with swimming, I want swim sessions integrated into my plan, so that I can maintain cardiovascular fitness with low impact.

#### Acceptance Criteria

1. THE Training_Plan SHALL schedule 2 swim sessions per week by default, scheduled on Tuesdays and Thursdays
2. IF a swim session day conflicts with a higher-priority running or strength session, THEN THE Training_Plan SHALL reschedule the swim session to the nearest available weekday within the same week
3. THE Training_Plan SHALL define each swim session with a duration between 40 and 50 minutes
4. THE Planner SHALL display swim sessions with a unique color or icon that is visually distinguishable from both running and strength sessions
5. IF the user configures 3 swim sessions per week, THEN THE Training_Plan SHALL schedule the third session on a weekday that does not already contain a running or strength session

### Requirement 9: Strength Training Sessions

**User Story:** As a runner, I want strength training included in my plan, so that I can reduce injury risk and improve running economy.

#### Acceptance Criteria

1. THE Training_Plan SHALL include 2-3 strength training sessions per week, each approximately 30-45 minutes in duration
2. THE Training_Plan SHALL schedule strength sessions on days that do not include interval or tempo/threshold running sessions
3. THE Planner SHALL display strength sessions with a distinct visual style differentiating them from running and swim sessions
4. WHILE the Taper_Period is active, THE Training_Plan SHALL reduce strength training session duration by 30-50% while maintaining 2-3 sessions per week
5. WHILE the Limited_Period is active, THE Training_Plan SHALL reduce strength training frequency to 1-2 sessions per week

### Requirement 10: Week View Navigation

**User Story:** As a runner, I want to navigate between weeks easily, so that I can review upcoming and past training.

#### Acceptance Criteria

1. THE Planner SHALL display one week at a time in the Week_View starting from Monday, showing all seven days with their scheduled sessions
2. WHEN the user swipes left or taps a forward control, THE Planner SHALL navigate to the next week
3. WHEN the user swipes right or taps a back control, THE Planner SHALL navigate to the previous week
4. THE Planner SHALL visually highlight the current day within the Week_View when the displayed week contains today's date
5. THE Planner SHALL display the week number and date range (start date - end date) in the Week_View header

### Requirement 11: Workout Detail Display

**User Story:** As a runner, I want to see the details of each workout, so that I can understand exactly what to do during the session.

#### Acceptance Criteria

1. WHEN the user taps a Workout_Card, THE Planner SHALL display the full session details including workout type, duration, and structured steps
2. WHEN the user taps a close or back control on the detail view, THE Planner SHALL return to the Week_View
3. WHILE displaying a running Session detail, THE Planner SHALL display pace targets in min/km format
4. WHILE displaying an interval running Session detail, THE Planner SHALL display repetition count, distance or duration per repetition, target pace in min/km, and rest duration between repetitions
5. WHILE displaying a running Session detail, THE Planner SHALL display the estimated total distance in kilometres and total duration in minutes
6. WHILE displaying a swim or strength Session detail, THE Planner SHALL display the session type, scheduled duration, and any descriptive notes associated with the session
