# Implementation Plan

## Overview

Fix the export button overlapping with text in the detail view header on mobile viewports (320–428px). The fix adds flexbox layout to `.detail-view__header`, wraps title/type in a `.detail-view__header-text` div, and applies `flex-shrink: 0` to the export button wrapper.

## Tasks

- [x] 1. Write bug condition exploration test
  - **Property 1: Bug Condition** - Export Button Overlaps Text on Mobile Viewports
  - **CRITICAL**: This test MUST FAIL on unfixed code - failure confirms the bug exists
  - **DO NOT attempt to fix the test or the code when it fails**
  - **NOTE**: This test encodes the expected behavior - it will validate the fix when it passes after implementation
  - **GOAL**: Surface counterexamples that demonstrate the export button overlaps with header text on mobile viewports
  - **Scoped PBT Approach**: Scope the property to exportable running sessions rendered at mobile viewport widths (320–428px)
  - Bug Condition from design: `isBugCondition(input)` where `fitExportService.canExport(session) AND viewportWidth IN [320..428]`
  - Test file: `src/components/DetailView.bugCondition.pbt.test.tsx`
  - Use `@fast-check/vitest` with `fc.integer({ min: 320, max: 428 })` for viewport widths and arbitrary running sessions
  - Render `DetailView` with an exportable session at the generated mobile viewport width
  - Assert that the `.detail-view__header` uses flexbox layout (`display: flex`)
  - Assert that `.detail-view__header-text` wrapper exists as a separate flex child from the export button
  - Assert that the export button wrapper has `flex-shrink: 0` to prevent compression
  - Assert no visual overlap: the text group's right edge + gap ≤ the button's left edge
  - Run test on UNFIXED code
  - **EXPECTED OUTCOME**: Test FAILS (this is correct - it proves the bug exists because the header lacks flexbox layout and the wrapper div does not exist)
  - Document counterexamples found (e.g., "At 375px viewport, `.detail-view__header` has no `display: flex`, header-text wrapper missing")
  - Mark task complete when test is written, run, and failure is documented
  - _Requirements: 1.1, 1.2, 1.3_

- [x] 2. Write preservation property tests (BEFORE implementing fix)
  - **Property 2: Preservation** - Non-Bug Input Behavior Unchanged
  - **IMPORTANT**: Follow observation-first methodology
  - Test file: `src/components/DetailView.preservation.pbt.test.tsx`
  - Use `@fast-check/vitest` with arbitrary session generators
  - **Observe on UNFIXED code first, then write assertions:**
  - Observe: Non-exportable sessions (swim, strength) render without any ExportButton in the header on unfixed code
  - Observe: ExportButton with `variant="card"` on WorkoutCard renders and positions correctly on unfixed code
  - Observe: Detail view at desktop viewport (>768px) renders all header elements correctly on unfixed code
  - Write property-based test 1: For all non-exportable session types (swim, strength), assert no `.export-button-wrapper` is rendered in the detail view header regardless of viewport width
  - Write property-based test 2: For all sessions rendered at desktop viewports (>768px), assert the header content (title, type label) renders correctly and matches pre-fix behavior
  - Write property-based test 3: For all non-exportable sessions, assert the back button, session content (SwimDetail, StrengthDetail), and all existing information render correctly
  - Verify all preservation tests PASS on UNFIXED code
  - **EXPECTED OUTCOME**: Tests PASS (this confirms baseline behavior to preserve)
  - Mark task complete when tests are written, run, and passing on unfixed code
  - _Requirements: 3.1, 3.2, 3.3, 3.5_

- [x] 3. Fix for detail view header button overlap on mobile viewports

  - [x] 3.1 Add flexbox layout rules to `DetailView.css`
    - Add `display: flex` to `.detail-view__header` to create a flex container
    - Add `align-items: flex-start` to top-align text and button
    - Add `gap: 12px` to enforce minimum spacing between flex children
    - Add new `.detail-view__header-text` rule with `flex: 1` and `min-width: 0` so text shrinks gracefully
    - Add `.detail-view__header .export-button-wrapper` rule with `flex-shrink: 0` to prevent button compression
    - _Bug_Condition: isBugCondition(input) where canExport(session) AND viewportWidth IN [320..428] AND no flex layout on header_
    - _Expected_Behavior: Header uses flexbox with text group on left, button on right, minimum 12px gap, no overlap at any mobile width_
    - _Preservation: Non-exportable sessions unaffected (no button rendered), card variant unaffected (different parent), desktop layout unaffected (flex works at all widths)_
    - _Requirements: 2.1, 2.2, 2.3, 3.1, 3.2, 3.3_

  - [x] 3.2 Wrap title and type label in `DetailView.tsx`
    - In the `<header className="detail-view__header">` section, wrap `<h2>` and `<span className="detail-view__type">` in a `<div className="detail-view__header-text">`
    - This groups the text elements as a single flex child that can shrink independently of the ExportButton
    - Ensure the ExportButton remains a direct child of the header (not inside the wrapper)
    - _Bug_Condition: isBugCondition(input) where text and button are inline siblings without flex grouping_
    - _Expected_Behavior: Text elements grouped in wrapper div, button is separate flex child, layout prevents overlap_
    - _Preservation: No changes to component logic, props, or rendering conditions — only structural wrapper added_
    - _Requirements: 2.1, 2.2, 2.3_

  - [x] 3.3 Verify bug condition exploration test now passes
    - **Property 1: Expected Behavior** - Export Button Does Not Overlap Text
    - **IMPORTANT**: Re-run the SAME test from task 1 - do NOT write a new test
    - The test from task 1 encodes the expected behavior (flexbox layout, wrapper div, flex-shrink on button)
    - When this test passes, it confirms the expected behavior is satisfied
    - Run bug condition exploration test from step 1: `npx vitest --run src/components/DetailView.bugCondition.pbt.test.tsx`
    - **EXPECTED OUTCOME**: Test PASSES (confirms bug is fixed — header now has flex layout, text wrapper exists, button doesn't overlap)
    - _Requirements: 2.1, 2.2, 2.3_

  - [x] 3.4 Verify preservation tests still pass
    - **Property 2: Preservation** - Non-Bug Input Behavior Unchanged
    - **IMPORTANT**: Re-run the SAME tests from task 2 - do NOT write new tests
    - Run preservation property tests from step 2: `npx vitest --run src/components/DetailView.preservation.pbt.test.tsx`
    - **EXPECTED OUTCOME**: Tests PASS (confirms no regressions — non-exportable sessions still hide button, desktop layout unchanged, all content renders correctly)
    - Confirm all tests still pass after fix (no regressions)
    - _Requirements: 3.1, 3.2, 3.3, 3.5_

- [x] 4. Checkpoint - Ensure all tests pass
  - Run full test suite: `npx vitest --run`
  - Ensure all existing tests pass (DetailView.pbt.test.tsx, ExportButton.test.tsx, etc.)
  - Ensure new bug condition and preservation tests pass
  - Verify no regressions in other components
  - Ask the user if questions arise

## Task Dependency Graph

```json
{
  "waves": [
    { "id": 0, "tasks": ["1", "2"] },
    { "id": 1, "tasks": ["3.1", "3.2"] },
    { "id": 2, "tasks": ["3.3", "3.4"] },
    { "id": 3, "tasks": ["4"] }
  ]
}
```

## Notes

- Tests use `@fast-check/vitest` for property-based testing (already in project dependencies)
- The bug only affects the "detail" variant of ExportButton — the "card" variant on WorkoutCard is unaffected
- The fix is purely structural (CSS + wrapper div) with no logic changes to component behavior
- Exploration test (task 1) is expected to FAIL on unfixed code — this confirms the bug exists
- Preservation tests (task 2) are expected to PASS on unfixed code — this captures baseline behavior
