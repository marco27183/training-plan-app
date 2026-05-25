# Requirements Document

## Introduction

Training Lifecycle Management adds schedule flexibility, training intelligence, post-session feedback, health signal tracking, and quality-of-life features to the half-marathon training planner PWA. These capabilities allow runners to adapt their plan to real-life disruptions (illness, travel, missed sessions), monitor training load and health trends, and maintain a journal of how training feels week-to-week. The feature builds on the existing multi-plan system, activity tracking, and IndexedDB storage.

## Glossary

- **Plan_Manager**: The service responsible for modifying, recalculating, and persisting training plan state
- **Schedule_Adjuster**: The component that handles week skipping, shifting, and limited-period management
- **Injury_Mode_Controller**: The component that pauses a plan and generates ramp-back protocols
- **Session_Advisor**: The service that suggests rescheduling options for missed key workouts
- **Volume_Tracker**: The service that computes weekly actual vs. planned distance
- **Load_Calculator**: The service that computes acute-to-chronic training load ratio (ACWR)
- **Survey_Collector**: The component that captures post-session feedback (feeling, pain, intensity)
- **Health_Monitor**: The service that tracks resting heart rate and body weight trends
- **Calendar_Exporter**: The service that generates .ics calendar files from training plan data
- **Undo_Manager**: The service that maintains an action history stack and supports reverting the last mutation
- **ACWR**: Acute-to-Chronic Workload Ratio — rolling 7-day load divided by rolling 28-day average load
- **Ramp-back_Protocol**: A reduced-volume schedule (typically 50-75% of normal volume) applied for 1-2 weeks after returning from injury or extended pause
- **Key_Workout**: A session of type long_run, interval, tempo, or threshold that is critical to training progression
- **Limited_Period**: A date range where training is restricted (e.g., only easy runs, no long runs)

## Requirements

### Requirement 1: Skip or Defer a Training Week

**User Story:** As a runner, I want to mark an entire training week as skipped due to holiday or illness, so that my plan adjusts to reflect the disruption without losing future structure.

#### Acceptance Criteria

1. WHEN the user selects a week and chooses "Skip Week", THE Schedule_Adjuster SHALL mark all sessions in that week as skipped and record the skip reason
2. WHEN the user selects "Shift remaining weeks" after skipping a week, THE Schedule_Adjuster SHALL move all subsequent week sessions forward by 7 days
3. WHEN the user skips a week without shifting, THE Schedule_Adjuster SHALL preserve the original dates of all subsequent weeks
4. THE Schedule_Adjuster SHALL persist the skip action as a PlanAdjustment record with reason "holiday" or the user-specified reason
5. IF the shifted plan extends beyond the race date, THEN THE Schedule_Adjuster SHALL display a warning indicating the conflict and the number of days of overlap

### Requirement 2: Injury Mode with Ramp-Back Protocol

**User Story:** As a runner, I want to pause my plan when injured and receive a gradual return-to-training protocol, so that I can resume safely without risking re-injury.

#### Acceptance Criteria

1. WHEN the user activates injury mode, THE Injury_Mode_Controller SHALL pause the plan and prompt for an expected return date
2. WHILE the plan is in injury mode, THE Injury_Mode_Controller SHALL display a visual indicator on the dashboard showing paused status and the return date
3. WHEN the return date arrives, THE Injury_Mode_Controller SHALL generate a Ramp-back_Protocol with volume reduced to 50% in week one and 75% in week two before resuming the original plan intensity
4. THE Injury_Mode_Controller SHALL shift all sessions after the pause period forward by the number of paused days
5. IF the user returns earlier than the expected return date, THEN THE Injury_Mode_Controller SHALL allow early resumption and recalculate the ramp-back from the actual return date
6. THE Injury_Mode_Controller SHALL persist the injury pause as a PlanAdjustment record with reason "injury" and the return date

### Requirement 3: Travel and Holiday Limited Periods

**User Story:** As a runner, I want to mark date ranges where my training is limited (e.g., travel), so that the plan only schedules easy runs during those periods.

#### Acceptance Criteria

1. WHEN the user defines a limited period with start and end dates, THE Schedule_Adjuster SHALL set the isLimitedPeriod flag on all affected WeekPlan entries
2. WHILE a week is marked as a limited period, THE Plan_Manager SHALL restrict sessions to easy_run and recovery_run types only, removing or deferring long_run, interval, tempo, and threshold sessions
3. WHEN a limited period is removed, THE Schedule_Adjuster SHALL clear the isLimitedPeriod flag and restore the original session schedule for affected weeks
4. THE Schedule_Adjuster SHALL provide a UI control to set limited periods dynamically on the calendar view
5. IF a limited period overlaps with race week, THEN THE Schedule_Adjuster SHALL display a warning to the user

### Requirement 4: Missed Session Suggestions

**User Story:** As a runner, I want to receive suggestions for rescheduling missed key workouts, so that I can maintain training quality without guessing where to fit them in.

#### Acceptance Criteria

1. WHEN a Key_Workout is not completed by end of its scheduled day, THE Session_Advisor SHALL generate rescheduling suggestions within the next 3 days
2. THE Session_Advisor SHALL evaluate each candidate day for conflicts with existing sessions and recovery requirements before suggesting it
3. WHEN the user accepts a suggestion, THE Plan_Manager SHALL move the missed session to the selected date
4. WHEN the user declines all suggestions, THE Session_Advisor SHALL mark the session as skipped and record the decision
5. THE Session_Advisor SHALL limit suggestions to days that do not already contain a Key_Workout to avoid overloading

### Requirement 5: Weekly Volume Tracking

**User Story:** As a runner, I want to see my actual weekly distance compared to the planned target, so that I can identify under- or over-training early.

#### Acceptance Criteria

1. THE Volume_Tracker SHALL compute the sum of actualDistanceKm from all recorded activities for the current week
2. THE Volume_Tracker SHALL display actual distance alongside the planned targetVolumeKm for the current week
3. WHEN actual volume exceeds planned volume by more than 20%, THE Volume_Tracker SHALL display an over-training warning
4. WHEN actual volume is below planned volume by more than 30%, THE Volume_Tracker SHALL display an under-training warning
5. THE Volume_Tracker SHALL display a weekly volume history chart for the past 4 weeks showing planned vs. actual

### Requirement 6: Fatigue and Training Load Indicator

**User Story:** As a runner, I want to see my acute-to-chronic training load ratio, so that I can avoid ramping too fast or tapering too aggressively.

#### Acceptance Criteria

1. THE Load_Calculator SHALL compute ACWR as the ratio of 7-day rolling total distance to the 28-day rolling average weekly distance
2. WHEN ACWR exceeds 1.5, THE Load_Calculator SHALL display a "high injury risk — ramping too fast" warning
3. WHEN ACWR falls below 0.8 outside of a designated taper block, THE Load_Calculator SHALL display a "detraining risk — volume dropping" warning
4. WHILE the current training block is "taper", THE Load_Calculator SHALL suppress the low-ACWR warning
5. THE Load_Calculator SHALL display the current ACWR value on the dashboard with a color-coded indicator (green: 0.8-1.3, amber: 1.3-1.5 or below 0.8, red: above 1.5)

### Requirement 7: Plan Recalculation

**User Story:** As a runner, I want to recalculate my training plan after missed sessions or weeks, so that the remaining plan is realistic and progressive.

#### Acceptance Criteria

1. WHEN the user triggers "Recalculate Plan", THE Plan_Manager SHALL regenerate remaining weeks based on current fitness level inferred from recent activity data
2. THE Plan_Manager SHALL preserve all completed sessions and their activity data during recalculation
3. THE Plan_Manager SHALL maintain the race date and taper timing during recalculation
4. WHEN recalculating after missed weeks, THE Plan_Manager SHALL reduce peak volume targets proportionally to the remaining training time
5. THE Plan_Manager SHALL persist the recalculation as a PlanAdjustment record with reason "missed_sessions" or "manual"

### Requirement 8: Post-Session Survey

**User Story:** As a runner, I want to record how I felt after each session, so that I can track fatigue patterns and catch niggles early.

#### Acceptance Criteria

1. WHEN a session is marked as completed, THE Survey_Collector SHALL prompt the user with a short survey containing three rating scales: feeling (1-5), pain (0-5), and perceived intensity (1-5)
2. THE Survey_Collector SHALL allow the user to optionally specify a pain location as free text when pain level is greater than 0
3. THE Survey_Collector SHALL persist the survey response as a SessionSurvey record linked to the session
4. WHEN pain level is recorded as 3 or higher for two consecutive sessions, THE Survey_Collector SHALL suggest reducing training intensity for the next 3 days
5. THE Survey_Collector SHALL allow the user to dismiss the survey without completing it

### Requirement 9: Weekly Notes and Journal

**User Story:** As a runner, I want to write weekly notes about how training felt, sleep quality, and any niggles, so that I can review patterns over time.

#### Acceptance Criteria

1. THE Plan_Manager SHALL provide a weekly notes input for each training week accepting free-text content, overall feeling (1-5), sleep quality (1-5), and stress level (1-5)
2. WHEN the user saves a weekly note, THE Plan_Manager SHALL persist it as a WeeklyNote record linked to the week number and plan
3. THE Plan_Manager SHALL display saved weekly notes in the week view with a visual indicator showing that a note exists
4. THE Plan_Manager SHALL allow editing and updating of previously saved weekly notes

### Requirement 10: Session Notes in Calendar View

**User Story:** As a runner, I want to see session notes at a glance in the calendar, so that I can quickly recall what went well or poorly.

#### Acceptance Criteria

1. WHEN an activity has notes recorded, THE Calendar_Exporter SHALL display a truncated preview (first 50 characters) of the notes on the session card in calendar view
2. WHEN the user taps a session card with notes, THE Calendar_Exporter SHALL display the full notes content in the detail panel
3. THE Calendar_Exporter SHALL display a visual indicator (icon) on session cards that have associated notes

### Requirement 11: Undo Last Action

**User Story:** As a runner, I want to undo my last action (e.g., accidental session deletion or completion toggle), so that I can recover from mistakes quickly.

#### Acceptance Criteria

1. THE Undo_Manager SHALL maintain a stack of the last 10 reversible actions performed by the user
2. WHEN the user triggers "Undo", THE Undo_Manager SHALL revert the most recent action and restore the previous state
3. THE Undo_Manager SHALL support undoing these action types: session deletion, session completion toggle, session move, week skip, and activity deletion
4. WHEN an undo is performed, THE Undo_Manager SHALL persist the restored state to storage
5. IF no actions exist in the undo stack, THEN THE Undo_Manager SHALL disable the undo control and display no action available

### Requirement 12: Export Plan to Calendar

**User Story:** As a runner, I want to export my training plan as an .ics file, so that I can overlay sessions in Google Calendar or Apple Calendar.

#### Acceptance Criteria

1. WHEN the user triggers "Export to Calendar", THE Calendar_Exporter SHALL generate a valid .ics file containing all future sessions as calendar events
2. THE Calendar_Exporter SHALL include session title, description, scheduled date, and estimated duration in each calendar event
3. THE Calendar_Exporter SHALL set the event duration based on the session durationMinutes field
4. THE Calendar_Exporter SHALL trigger a file download of the generated .ics file with filename format "training-plan-{planId}.ics"
5. THE Calendar_Exporter SHALL encode the .ics file in UTF-8 with proper VCALENDAR and VEVENT formatting per RFC 5545

### Requirement 13: Resting Heart Rate Trend Tracking

**User Story:** As a runner, I want to track my morning resting heart rate over time, so that I can detect early signs of overtraining or illness.

#### Acceptance Criteria

1. THE Health_Monitor SHALL provide a daily input for recording resting heart rate in beats per minute
2. THE Health_Monitor SHALL display a trend chart of resting HR values over the past 28 days
3. WHEN resting HR increases by more than 7 bpm above the 7-day rolling average, THE Health_Monitor SHALL display an elevated HR warning suggesting possible overtraining or illness
4. THE Health_Monitor SHALL persist each entry as a HealthEntry record with the date and restingHR value
5. THE Health_Monitor SHALL display the current 7-day average resting HR on the dashboard

### Requirement 14: Body Weight Tracking

**User Story:** As a runner, I want to optionally track my body weight during training, so that I can monitor changes during taper and peak phases.

#### Acceptance Criteria

1. WHERE body weight tracking is enabled, THE Health_Monitor SHALL provide a daily input for recording weight in kilograms
2. WHERE body weight tracking is enabled, THE Health_Monitor SHALL display a trend chart of weight values over the past 28 days
3. THE Health_Monitor SHALL persist each weight entry as a HealthEntry record with the date and weight value
4. THE Health_Monitor SHALL allow the user to enable or disable body weight tracking in settings
