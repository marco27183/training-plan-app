# Detail View Button Overlap Bugfix Design

## Overview

The detail view header renders the session title, type label, and export button as inline-flowing elements without explicit layout rules. On mobile viewports (375–428px), the export button visually overlaps or collides with the adjacent text because there is no flexbox container separating the text group from the button. The fix applies a flexbox layout to `.detail-view__header` that places the text on the left and the export button on the right with guaranteed spacing, while allowing the text to shrink/wrap gracefully on narrow screens.

## Glossary

- **Bug_Condition (C)**: The condition that triggers the bug — when the detail view header renders an ExportButton alongside the title/type text on a mobile viewport (375–428px width), causing visual overlap
- **Property (P)**: The desired behavior — the export button is visually separated from the text with no overlap, regardless of title length or viewport width
- **Preservation**: Existing behavior that must remain unchanged — card-variant export button positioning, non-exportable session rendering, desktop layout, export functionality, and all detail content rendering
- **DetailView**: The component in `src/components/DetailView.tsx` that renders the session detail page with header, export button, and session-specific content
- **ExportButton**: The component in `src/components/ExportButton.tsx` that conditionally renders a FIT download button with `variant="card"` or `variant="detail"`
- **detail-view__header**: The `<header>` element in DetailView that contains the title (`<h2>`), type label (`<span>`), and ExportButton

## Bug Details

### Bug Condition

The bug manifests when a user opens a running session detail view on a mobile viewport (375–428px). The `.detail-view__header` element has no `display: flex` or other layout rule — it relies on default block/inline flow. The `<h2>` is block-level, but the `<span class="detail-view__type">` and the ExportButton's wrapper `<span>` are inline elements that flow together without spacing constraints. On narrow screens, the button either overlaps the type label or crowds against the title text.

**Formal Specification:**
```
FUNCTION isBugCondition(input)
  INPUT: input of type { sessionType: SessionType, viewportWidth: number, titleLength: number }
  OUTPUT: boolean
  
  RETURN fitExportService.canExport(input.sessionType)
         AND input.viewportWidth IN [320..428]
         AND headerRendersExportButton(input.sessionType)
         AND layoutOverlapOccurs(input.viewportWidth, input.titleLength)
END FUNCTION
```

### Examples

- **Short title, iPhone SE (375px)**: Session "Easy Run" with ExportButton — button overlaps the "Easy Run" type label because both are inline with no gap
- **Long title, iPhone 14 (390px)**: Session "Intervals: 6×800m @ 3:40/km" with ExportButton — button covers the end of the title text on the same line
- **Medium title, iPhone 14 Pro Max (428px)**: Session "Tempo: 25min @ 3:55/km" — button crowds against the type label with no breathing room
- **Non-exportable session (swim)**: No ExportButton renders — no overlap occurs (not a bug condition)

## Expected Behavior

### Preservation Requirements

**Unchanged Behaviors:**
- Non-exportable sessions (swim, strength) must continue to hide the ExportButton entirely
- The ExportButton in "card" variant on WorkoutCard must continue to display and position as it currently does
- Desktop/wide viewport layout must continue to display all header elements without issues
- Clicking the export button must continue to trigger the FIT file download without any change in functionality
- The back button, session content (RunningDetail, SwimDetail, StrengthDetail), and all existing information must continue to render correctly

**Scope:**
All inputs that do NOT involve the detail view header layout on mobile viewports with an exportable session should be completely unaffected by this fix. This includes:
- Card-variant ExportButton rendering on the week view
- Detail views for non-exportable sessions (no button rendered)
- Detail views on wide viewports (>428px) where space is sufficient
- All export functionality (download behavior, error handling)

## Hypothesized Root Cause

Based on the bug description and code analysis, the root cause is:

1. **Missing flexbox layout on header**: The `.detail-view__header` CSS class only sets `margin-bottom: 24px` — it has no `display: flex` or grid layout. The child elements (block `<h2>`, inline `<span>`, inline-flex `<span>`) flow according to default document flow without explicit positioning.

2. **Inline-flex ExportButton without spacing**: The ExportButton wrapper uses `display: inline-flex` with `position: relative`, which places it inline with the type label `<span>`. On narrow viewports, there is no `gap`, `margin`, or flex-based separation to prevent collision.

3. **No width constraints on text elements**: The title `<h2>` and type `<span>` have no `flex: 1`, `min-width: 0`, or `overflow` rules to allow them to shrink gracefully when the button needs space.

4. **No responsive breakpoint handling**: The CSS has no media queries or mobile-specific rules for the header layout, so the same unconstrained flow applies at all viewport widths.

## Correctness Properties

Property 1: Bug Condition - Export Button Does Not Overlap Text

_For any_ detail view rendering where the session is exportable (canExport returns true) and the viewport width is between 320px and 428px, the fixed layout SHALL ensure the export button and the text content (title + type label) do not visually overlap, with a minimum gap of 8px between the text group and the button.

**Validates: Requirements 2.1, 2.2, 2.3**

Property 2: Preservation - Non-Bug Input Behavior Unchanged

_For any_ detail view rendering where either (a) the session is not exportable, (b) the viewport is wider than 428px, or (c) the ExportButton variant is "card", the fixed code SHALL produce exactly the same visual output as the original code, preserving all existing layout, positioning, and functionality.

**Validates: Requirements 3.1, 3.2, 3.3, 3.4, 3.5**

## Fix Implementation

### Changes Required

Assuming our root cause analysis is correct:

**File**: `src/components/DetailView.css`

**Selector**: `.detail-view__header`

**Specific Changes**:
1. **Add flexbox layout to header**: Set `display: flex` on `.detail-view__header` to create a flex container that separates the text group from the export button along the horizontal axis.

2. **Add alignment and spacing**: Set `align-items: flex-start` to top-align the text and button, and `gap: 12px` to enforce minimum spacing between flex children.

3. **Wrap text elements in a group**: In `DetailView.tsx`, wrap the `<h2>` and `<span>` in a `<div class="detail-view__header-text">` so they form a single flex child that can shrink independently of the button.

4. **Allow text group to shrink**: Add `flex: 1` and `min-width: 0` to `.detail-view__header-text` so long titles truncate or wrap rather than pushing the button off-screen or causing overlap.

5. **Prevent button from shrinking**: Add `flex-shrink: 0` to the `.export-button-wrapper` (or a new `.detail-view__header .export-button-wrapper` rule) so the button maintains its size and the text absorbs the compression.

**File**: `src/components/DetailView.tsx`

**Component**: `DetailView`

**Specific Changes**:
1. **Add wrapper div around text elements**: Wrap the `<h2>` and type `<span>` in a `<div className="detail-view__header-text">` to group them as a single flex child.

## Testing Strategy

### Validation Approach

The testing strategy follows a two-phase approach: first, surface counterexamples that demonstrate the bug on unfixed code, then verify the fix works correctly and preserves existing behavior.

### Exploratory Bug Condition Checking

**Goal**: Surface counterexamples that demonstrate the bug BEFORE implementing the fix. Confirm or refute the root cause analysis. If we refute, we will need to re-hypothesize.

**Test Plan**: Write component tests that render the DetailView with an exportable session at mobile viewport widths and assert that the export button and text elements do not overlap (using bounding rect calculations or computed style assertions). Run these tests on the UNFIXED code to observe failures.

**Test Cases**:
1. **Short title at 375px**: Render DetailView with a short-titled running session at 375px viewport — assert no overlap between type label and export button (will fail on unfixed code)
2. **Long title at 390px**: Render DetailView with a long interval session title at 390px — assert title text is not obscured by the button (will fail on unfixed code)
3. **Medium title at 428px**: Render DetailView with a medium-length tempo title at 428px — assert adequate gap exists (will fail on unfixed code)
4. **Extremely long title at 320px**: Render DetailView with a very long title at minimum viewport — assert layout does not break (will fail on unfixed code)

**Expected Counterexamples**:
- Export button bounding box overlaps with text element bounding boxes
- Possible causes: no flex layout, no gap enforcement, no width constraints on text

### Fix Checking

**Goal**: Verify that for all inputs where the bug condition holds, the fixed layout produces the expected behavior (no overlap, minimum gap).

**Pseudocode:**
```
FOR ALL input WHERE isBugCondition(input) DO
  result := renderDetailView_fixed(input.session, input.viewportWidth)
  textBounds := getBoundingRect(result.headerText)
  buttonBounds := getBoundingRect(result.exportButton)
  ASSERT noOverlap(textBounds, buttonBounds)
  ASSERT horizontalGap(textBounds, buttonBounds) >= 8
END FOR
```

### Preservation Checking

**Goal**: Verify that for all inputs where the bug condition does NOT hold, the fixed component produces the same result as the original component.

**Pseudocode:**
```
FOR ALL input WHERE NOT isBugCondition(input) DO
  ASSERT renderDetailView_original(input) = renderDetailView_fixed(input)
END FOR
```

**Testing Approach**: Property-based testing is recommended for preservation checking because:
- It generates many session configurations automatically (different types, title lengths)
- It catches edge cases where the CSS change might inadvertently affect non-bug scenarios
- It provides strong guarantees that non-exportable sessions and card-variant buttons are unchanged

**Test Plan**: Observe behavior on UNFIXED code first for non-exportable sessions and card-variant buttons, then write property-based tests capturing that behavior.

**Test Cases**:
1. **Non-exportable session rendering**: Observe that swim/strength sessions render without an export button on unfixed code, then verify this continues after fix
2. **Card variant positioning**: Observe that ExportButton with variant="card" renders correctly on unfixed code, then verify this continues after fix
3. **Desktop viewport layout**: Observe that wide viewport (>768px) renders correctly on unfixed code, then verify this continues after fix
4. **Export functionality**: Observe that clicking the export button triggers download on unfixed code, then verify this continues after fix

### Unit Tests

- Test that `.detail-view__header` has `display: flex` applied via computed styles
- Test that the header text wrapper and export button are separate flex children
- Test that non-exportable sessions do not render an ExportButton in the header
- Test that the export button has `flex-shrink: 0` to prevent compression

### Property-Based Tests

- Generate random session types and viewport widths; for exportable sessions at mobile widths, assert no overlap between text and button bounding rects
- Generate random session configurations (varying title lengths, types); for non-exportable sessions, assert no ExportButton is rendered regardless of viewport
- Generate random viewport widths; for widths > 428px, assert layout matches original behavior

### Integration Tests

- Test full detail view rendering flow: navigate to detail → verify header layout → verify export button clickable and separated from text
- Test responsive behavior: render at 375px, 390px, 428px, 768px — verify layout adapts correctly at each breakpoint
- Test that back navigation, session content, and all existing detail view features work after the CSS fix
