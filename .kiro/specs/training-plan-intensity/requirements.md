# Requirements Document

## Introduction

This feature updates the training plan generation engine to produce a progressive training plan for an experienced runner targeting a sub-4:00 min/km half marathon. The user's current fitness (10x800m @ 3:40/km intervals, 14km easy runs, 60-80km/week) represents the starting baseline — the plan must begin at this level and progressively build toward race-day sharpness. The existing plan generator starts too easy and does not provide the progressive stimulus needed to improve from the current level to the goal. This enhancement ensures sessions get harder over time through the base → build → peak → taper periodization, developing the speed, endurance, and race-specific fitness needed to run sub-4:00/km for 21.1km. The plan generator remains a pure function with no external dependencies.

## Glossary

- **Plan_Generator**: The pure function (`generatePlan`) that produces a complete TrainingPlan from a PlanConfig, scheduling all sessions across 19 weeks
- **Session**: A single training activity with type, duration, pace targets, and structured steps
- **Interval_Session**: A running session consisting of repeated high-intensity efforts with recovery jogs between repetitions
- **Tempo_Session**: A running session with sustained effort at or near half marathon race pace
- **Threshold_Session**: A running session at lactate threshold pace, slightly faster than tempo
- **Easy_Run**: A running session at conversational pace (4:30-5:00 min/km) for aerobic development
- **Long_Run**: The longest run of the week, performed at easy pace with optional elevation
- **Recovery_Run**: A short, very easy run for active recovery after hard sessions
- **Recovery_Week**: A scheduled down-week with reduced volume (70-80% of preceding week) and no high-intensity sessions
- **Progressive_Overload**: The principle of gradually increasing training stress from the athlete's current fitness baseline
- **Training_Block**: A multi-week phase (base, build, peak, taper) with distinct training objectives
- **Limited_Period**: The reduced-volume training window from July 15 to August 5, 2026

## Requirements

### Requirement 1: Easy Run Distance Minimum

**User Story:** As an experienced runner, I want easy runs to be at least 14km in standard training weeks, so that the plan matches my current aerobic base and provides adequate training stimulus.

#### Acceptance Criteria

1. WHILE a standard training week is active (not a Recovery_Week, not in Limited_Period, not in taper block), THE Plan_Generator SHALL schedule Easy_Run sessions with an estimated distance of at least 14.0 km each, where estimated distance is calculated as (durationMinutes × 60) ÷ midpoint_pace_seconds_per_km, with the midpoint being the average of the easy pace range bounds (270 and 300 seconds/km, i.e., 285 seconds/km)
2. WHILE a Recovery_Week is active, THE Plan_Generator SHALL schedule Easy_Run sessions with an estimated distance between 10.0 km and 12.0 km inclusive
3. WHILE the Limited_Period is active, THE Plan_Generator SHALL schedule Easy_Run sessions with an estimated distance between 10.0 km and 12.0 km inclusive
4. WHILE a standard training week is active (not a Recovery_Week, not in Limited_Period, not in taper block), THE Plan_Generator SHALL assign Easy_Run sessions a duration of at least 67 minutes, derived from the minimum distance of 14.0 km divided by the midpoint easy pace (285 seconds/km), yielding a minimum of 66.5 minutes rounded up to the nearest whole minute
5. WHILE a taper block is active, THE Plan_Generator SHALL schedule Easy_Run sessions with an estimated distance between 10.0 km and 14.0 km inclusive, reflecting the reduced volume of the taper period

### Requirement 2: Interval Session Progression

**User Story:** As an experienced runner who can already run 10x800m @ 3:40/km, I want interval sessions that start at my current ability and progressively get harder, so that I develop the speed needed to sustain sub-4:00/km over 21.1km.

#### Acceptance Criteria

1. THE Plan_Generator SHALL schedule Interval_Session workouts with a work pace target between 3:30 and 3:45 min/km (210-225 seconds/km)
2. THE Plan_Generator SHALL schedule Interval_Session workouts with repetition counts between 6 and 12
3. THE Plan_Generator SHALL schedule Interval_Session workouts with repetition distances selected from the distance ladder: 600m, 800m, 1000m, 1200m, and 1600m
4. WHEN generating intervals for the base Training_Block, THE Plan_Generator SHALL start with 8x800m @ 3:40/km with 60-90 seconds rest and progress within the block by adding 1-2 repetitions or increasing distance by one step on the distance ladder (600m → 800m → 1000m → 1200m → 1600m), changing only one variable per session
5. WHEN generating intervals for the build Training_Block, THE Plan_Generator SHALL produce sessions with a total interval volume (repetitions multiplied by distance) at least 10% greater than the final base block interval session, using pace targets between 3:35 and 3:40 min/km for distances up to 1000m and between 3:40 and 3:45 min/km for distances of 1200m or longer
6. WHEN generating intervals for the peak Training_Block, THE Plan_Generator SHALL produce sessions with pace targets at or faster than 3:42/km for all repetition distances, and with a total interval volume equal to or greater than the highest build block interval session
7. THE Plan_Generator SHALL schedule Interval_Session rest intervals between 60 and 90 seconds for repetitions up to 1000m, and between 90 and 120 seconds for repetitions of 1200m or longer
8. THE Plan_Generator SHALL increase interval difficulty within each Training_Block such that each subsequent interval session is equal to or harder than the previous session in exactly one variable (pace, repetitions, or distance), where harder means faster pace, more repetitions, or longer distance

### Requirement 3: Tempo and Threshold Session Progression

**User Story:** As a runner targeting sub-4:00/km race pace, I want tempo and threshold sessions that progressively build my ability to sustain race pace over longer distances, so that I develop the lactate clearance and mental toughness needed on race day.

#### Acceptance Criteria

1. THE Plan_Generator SHALL schedule Tempo_Session workouts with a pace target between 3:55 and 4:00 min/km (235-240 seconds/km), matching the goal race pace
2. THE Plan_Generator SHALL schedule Threshold_Session workouts with a pace target between 3:48 and 3:55 min/km (228-235 seconds/km), slightly faster than race pace to develop lactate threshold
3. WHEN generating tempo sessions for the base Training_Block, THE Plan_Generator SHALL use a continuous effort distance starting at 8 km and progressing to 10 km within the block
4. WHEN generating tempo sessions for the build Training_Block, THE Plan_Generator SHALL progress the continuous effort distance from 10 km to 12 km
5. WHEN generating tempo sessions for the peak Training_Block, THE Plan_Generator SHALL use race-simulation efforts of 10-12 km at goal race pace
6. THE Plan_Generator SHALL alternate between Tempo_Session and Threshold_Session types across weeks to provide variety and target different physiological adaptations

### Requirement 4: Long Run Progression

**User Story:** As an experienced runner whose long runs are currently ~18km with elevation, I want long runs that progressively build from my current level up to 28-30km, so that I develop the endurance and fueling strategies needed for a strong half marathon finish.

#### Acceptance Criteria

1. WHEN generating long runs for the first week, THE Plan_Generator SHALL schedule a Long_Run with an estimated distance of at least 18 km
2. THE Plan_Generator SHALL progressively increase Long_Run distance by 1-2 km per week across non-recovery, non-taper weeks that are not within the Limited_Period
3. WHILE the peak Training_Block is active, THE Plan_Generator SHALL cap Long_Run distance at 30 km
4. WHILE a Recovery_Week is active, THE Plan_Generator SHALL reduce Long_Run distance to 70-80% of the preceding non-recovery week's long run distance
5. THE Plan_Generator SHALL set Long_Run pace target to 4:40-5:10 min/km (280-310 seconds/km)
6. WHILE the taper block is active, THE Plan_Generator SHALL reduce Long_Run distance by 20-30% per week relative to the final peak week long run distance
7. THE Plan_Generator SHALL reach a Long_Run distance of at least 28 km by the end of the peak Training_Block before taper begins
8. WHILE the Limited_Period is active, THE Plan_Generator SHALL reduce Long_Run distance to 50-70% of the last pre-Limited_Period long run distance, and SHALL resume progression from the pre-Limited_Period distance after the Limited_Period ends

### Requirement 5: Weekly Volume Baseline

**User Story:** As a runner currently training at 60-80km/week, I want the plan to start from my current volume rather than building up from a lower base, so that I maintain my fitness throughout the training period.

#### Acceptance Criteria

1. THE Plan_Generator SHALL use an initial weekly running volume of 65 km for the first week that is not a Recovery_Week, not within the Limited_Period, and not within the Taper_Period
2. THE Plan_Generator SHALL apply progressive overload by increasing weekly volume by no more than 10% relative to the most recent non-recovery, non-limited-period week's volume, and SHALL not exceed 95 km in any week
3. WHILE the peak Training_Block is active, THE Plan_Generator SHALL target a weekly volume between 80 km and 95 km
4. WHILE a Recovery_Week is active, THE Plan_Generator SHALL reduce weekly volume to 70-80% of the immediately preceding week's volume
5. WHILE the Limited_Period is active, THE Plan_Generator SHALL reduce weekly volume to 50-70% of the last week's volume that was not a Recovery_Week and not within the Limited_Period
6. WHEN the Limited_Period ends, THE Plan_Generator SHALL resume progressive overload from the volume of the last non-recovery, non-limited-period week before the Limited_Period began

### Requirement 6: Progressive Overload From Current Fitness

**User Story:** As an experienced runner, I want the plan to treat my current fitness as the starting point and build progressively from there, so that every week provides appropriate stimulus without risking injury from sudden jumps in load.

#### Acceptance Criteria

1. THE Plan_Generator SHALL use the user's current interval capability (10x800m @ 3:40/km) as the starting baseline for interval session difficulty in the base Training_Block
2. THE Plan_Generator SHALL use the user's current easy run distance (14 km) as the starting baseline for easy run distance in standard weeks
3. THE Plan_Generator SHALL use the user's current long run distance (18 km) as the starting point for long run progression
4. WHEN progressing interval difficulty across Training_Blocks, THE Plan_Generator SHALL increase training load by manipulating one variable at a time — adding repetitions, increasing repetition distance, or reducing pace targets — to manage injury risk while ensuring continuous improvement
5. WHEN progressing tempo effort across Training_Blocks, THE Plan_Generator SHALL increase continuous effort distance from 8 km toward 12 km while maintaining the pace target of 3:55-4:00 min/km
6. THE Plan_Generator SHALL ensure that no standard training week is easier than the preceding standard training week within the same Training_Block, except during Recovery_Weeks or the Limited_Period

### Requirement 7: Recovery and Down-Week Adjustments

**User Story:** As a runner following a high-volume plan, I want recovery weeks and the limited period to provide genuine recovery while still maintaining fitness, so that I avoid overtraining and arrive at race day fresh.

#### Acceptance Criteria

1. WHILE a Recovery_Week is active, THE Plan_Generator SHALL replace Interval_Session and Tempo_Session workouts with Easy_Run sessions
2. WHILE a Recovery_Week is active, THE Plan_Generator SHALL reduce Easy_Run distance to 10-12 km per session
3. WHILE a Recovery_Week is active, THE Plan_Generator SHALL reduce Long_Run distance to 70-80% of the preceding week's long run
4. WHILE the Limited_Period is active, THE Plan_Generator SHALL reduce all session distances proportionally to achieve 50-70% of normal weekly volume
5. IF a Recovery_Week falls immediately after a peak-intensity week, THEN THE Plan_Generator SHALL schedule at least one Recovery_Run session (shorter than 10 km at very easy pace) in addition to the standard easy runs
