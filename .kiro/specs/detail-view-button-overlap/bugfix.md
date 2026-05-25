# Bugfix Requirements Document

## Introduction

When a user opens the activity/workout detail view, the download/export button (ExportButton with `variant="detail"`) overlaps with the adjacent text content (title and session type label) in the `detail-view__header`. This makes the text difficult to read on mobile viewports (primarily iPhone). The root cause is that the header lacks a layout rule to properly space the inline elements — the title, type label, and export button all flow without explicit positioning, causing the button to visually cover or collide with the text on narrow screens.

## Bug Analysis

### Current Behavior (Defect)

1.1 WHEN a running session detail view is opened on a mobile viewport THEN the system renders the ExportButton overlapping with the title and/or session type text in the header area

1.2 WHEN the detail view header contains a long session title (e.g., "Intervals: 6×800m @ 3:40/km") on a narrow screen THEN the system allows the export button to cover or obscure portions of the text content

1.3 WHEN the ExportButton renders in "detail" variant inside the header THEN the system does not enforce sufficient spacing or layout separation between the button and the preceding text elements

### Expected Behavior (Correct)

2.1 WHEN a running session detail view is opened on a mobile viewport THEN the system SHALL render the ExportButton with clear visual separation from the title and type text, with no overlapping of elements

2.2 WHEN the detail view header contains a long session title on a narrow screen THEN the system SHALL wrap or constrain the layout so that the export button does not cover or obscure any text content

2.3 WHEN the ExportButton renders in "detail" variant inside the header THEN the system SHALL enforce a layout that provides adequate spacing between the button and adjacent text elements, preventing any visual overlap

### Unchanged Behavior (Regression Prevention)

3.1 WHEN a non-exportable session (swim, strength) detail view is opened THEN the system SHALL CONTINUE TO hide the ExportButton entirely (no button rendered)

3.2 WHEN the ExportButton is rendered in "card" variant on the WorkoutCard THEN the system SHALL CONTINUE TO display and position the button as it currently does on the week view cards

3.3 WHEN the detail view is opened on a desktop/wide viewport THEN the system SHALL CONTINUE TO display all header elements (title, type, export button) without layout issues

3.4 WHEN the user clicks the export button in the detail view THEN the system SHALL CONTINUE TO trigger the FIT file download without any change in export functionality

3.5 WHEN the detail view is opened for any session type THEN the system SHALL CONTINUE TO display the back button, session content (RunningDetail, SwimDetail, or StrengthDetail), and all existing information correctly
