# Requirements Document

## Introduction

Manual Activity Entry extends the training planner PWA to allow runners to log activity data without uploading a full Garmin CSV export. The feature provides session-type-specific entry forms (easy runs, intervals, tempo, long runs, recovery runs) with relevant fields for each type, auto-computes duration from pace and distance, and introduces a "manual only" flag that protects manually entered data from being overwritten during subsequent Garmin CSV imports.

## Glossary

- **Manual_Entry_Form**: The component that presents session-type-specific input fields for manually recording activity data
- **Time_Calculator**: The service that computes activity duration from average pace and distance
- **Overwrite_Guard**: The logic within the Garmin CSV import process that checks the manual-only flag before overwriting an existing activity
- **Manual_Only_Flag**: A boolean property on an ActivityData record indicating that the activity must not be overwritten by Garmin CSV import
- **Session_Type**: The category of a training session (easy_run, interval, tempo, threshold, long_run, recovery_run) that determines which fields are presented in the manual entry form
- **Work_Pace**: The pace maintained during the effort portion of an interval session
- **Rest_Pace**: The pace maintained during the recovery portion of an interval session

## Requirements

### Requirement 1: Session-Type-Specific Manual Entry Form

**User Story:** As a runner, I want to manually enter activity stats with fields tailored to my session type, so that I can record the most relevant data without uploading a full Garmin export.

#### Acceptance Criteria

1. WHEN the user opens the manual entry form for an easy_run session, THE Manual_Entry_Form SHALL display input fields for average pace, distance, average heart rate, temperature, and time
2. WHEN the user opens the manual entry form for a long_run session, THE Manual_Entry_Form SHALL display input fields for average pace, distance, average heart rate, temperature, and time
3. WHEN the user opens the manual entry form for an interval session, THE Manual_Entry_Form SHALL display input fields for work pace, rest pace, distance, average heart rate, temperature, time, and number of repetitions
4. WHEN the user opens the manual entry form for a tempo or threshold session, THE Manual_Entry_Form SHALL display input fields for average pace, distance, average heart rate, temperature, and time
5. WHEN the user opens the manual entry form for a recovery_run session, THE Manual_Entry_Form SHALL display input fields for average pace, distance, average heart rate, and time
6. THE Manual_Entry_Form SHALL pre-populate the distance field with the session's estimatedDistanceKm value when available
7. THE Manual_Entry_Form SHALL mark the session as completed upon successful submission

### Requirement 2: Auto-Computation of Duration

**User Story:** As a runner, I want the form to automatically calculate my total time from pace and distance, so that I do not have to compute it manually.

#### Acceptance Criteria

1. WHEN the user enters both average pace and distance, THE Time_Calculator SHALL compute duration as average pace multiplied by distance and display the result in the time field
2. WHEN the user modifies either pace or distance after auto-computation, THE Time_Calculator SHALL recalculate and update the time field
3. WHEN the user manually edits the time field after auto-computation, THE Time_Calculator SHALL stop auto-computing and preserve the user-entered value
4. IF the user clears the manually entered time value, THEN THE Time_Calculator SHALL resume auto-computation from pace and distance

### Requirement 3: Manual-Only Flag on Activities

**User Story:** As a runner, I want to mark an activity as "manual only" so that a later Garmin CSV import does not overwrite my manually entered stats.

#### Acceptance Criteria

1. THE Manual_Entry_Form SHALL display a "Manual only" toggle on the entry form, defaulting to off
2. WHEN the user enables the "Manual only" toggle and submits the form, THE Manual_Entry_Form SHALL persist the activity with the manualOnly flag set to true
3. THE Manual_Entry_Form SHALL persist the manualOnly flag as part of the ActivityData record in IndexedDB storage
4. WHEN the user views an activity that has the manualOnly flag set to true, THE Manual_Entry_Form SHALL display a visual indicator showing the activity is protected from import overwrite

### Requirement 4: Garmin Import Respects Manual-Only Flag

**User Story:** As a runner, I want Garmin CSV imports to overwrite my manual entries only when I have not marked them as "manual only", so that I get accurate watch data without losing intentionally manual records.

#### Acceptance Criteria

1. WHEN the Garmin CSV import encounters an activity matching an existing manual entry that does not have the manualOnly flag set, THE Overwrite_Guard SHALL overwrite the existing activity with the Garmin data
2. WHEN the Garmin CSV import encounters an activity matching an existing manual entry that has the manualOnly flag set to true, THE Overwrite_Guard SHALL skip that activity and preserve the manual entry unchanged
3. THE Overwrite_Guard SHALL report the number of skipped activities due to manual-only protection in the import result summary
4. WHEN the Garmin CSV import creates a new activity that has no existing manual entry, THE Overwrite_Guard SHALL save the activity normally with source set to "garmin_csv"

### Requirement 5: Toggle Manual-Only Flag on Existing Activities

**User Story:** As a runner, I want to toggle the "manual only" flag on activities I have already recorded, so that I can protect or unprotect entries after the fact.

#### Acceptance Criteria

1. WHEN the user views an existing activity in the detail panel, THE Manual_Entry_Form SHALL display a toggle control to set or clear the manualOnly flag
2. WHEN the user enables the manualOnly flag on an existing activity, THE Manual_Entry_Form SHALL persist the updated flag to IndexedDB storage immediately
3. WHEN the user disables the manualOnly flag on an existing activity, THE Manual_Entry_Form SHALL persist the updated flag to IndexedDB storage immediately
4. THE Manual_Entry_Form SHALL display a confirmation prompt before disabling the manualOnly flag, warning that future Garmin imports may overwrite the activity data

### Requirement 6: Temperature Recording

**User Story:** As a runner, I want to record the temperature during my run, so that I can correlate weather conditions with performance over time.

#### Acceptance Criteria

1. THE Manual_Entry_Form SHALL accept temperature input in degrees Celsius as a numeric value
2. THE Manual_Entry_Form SHALL persist the temperature value as part of the ActivityData record
3. WHEN the user views an activity with a recorded temperature, THE Manual_Entry_Form SHALL display the temperature value alongside other activity stats

### Requirement 7: Interval-Specific Data Entry

**User Story:** As a runner, I want to record work pace, rest pace, and number of repetitions for interval sessions, so that I can track the structure of my speed work.

#### Acceptance Criteria

1. WHEN the user enters work pace and rest pace for an interval session, THE Manual_Entry_Form SHALL persist both values as part of the activity splits data
2. WHEN the user enters the number of repetitions, THE Manual_Entry_Form SHALL persist the repetition count as part of the ActivityData record
3. THE Time_Calculator SHALL compute interval session duration using work pace, rest pace, distance, and number of repetitions when all values are provided
4. IF the user provides only overall average pace and distance for an interval session, THEN THE Time_Calculator SHALL compute duration using the average pace and total distance
