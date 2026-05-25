import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { RunningDetail } from './RunningDetail';
import type { Session, ActivityData, PlanState } from '../types/index';

/**
 * Tests for DetailView manualOnly toggle
 * Validates: Requirements 5.1, 5.4
 */

// Mock usePlan hook
const mockDispatch = vi.fn();
let mockState: Partial<PlanState>;

vi.mock('../context/PlanContext', () => ({
  usePlan: () => ({ state: mockState, dispatch: mockDispatch }),
}));

// Helper to create a session
function createSession(overrides: Partial<Session> = {}): Session {
  return {
    id: 'session-1',
    type: 'easy_run',
    title: 'Easy Run',
    durationMinutes: 45,
    isCompleted: false,
    originalDate: '2026-06-15',
    scheduledDate: '2026-06-15',
    weekNumber: 5,
    trainingBlock: 'build',
    ...overrides,
  };
}

// Helper to create an activity
function createActivity(overrides: Partial<ActivityData> = {}): ActivityData {
  return {
    id: 'activity-1',
    sessionId: 'session-1',
    recordedDate: '2026-06-15',
    actualDistanceKm: 10,
    actualDurationMinutes: 50,
    averagePaceSecondsPerKm: 300,
    source: 'manual',
    ...overrides,
  };
}

describe('DetailView manualOnly toggle', () => {
  beforeEach(() => {
    mockDispatch.mockClear();
  });

  it('renders toggle when an activity exists for the session', () => {
    const session = createSession();
    const activity = createActivity({ sessionId: session.id });

    mockState = {
      activities: [activity],
    };

    render(<RunningDetail session={session} />);

    const toggle = screen.getByLabelText('Toggle manual-only protection');
    expect(toggle).toBeInTheDocument();
  });

  it('shows "Protected" badge when manualOnly is true', () => {
    const session = createSession();
    const activity = createActivity({ sessionId: session.id, manualOnly: true });

    mockState = {
      activities: [activity],
    };

    render(<RunningDetail session={session} />);

    const badge = screen.getByLabelText('Protected from import overwrite');
    expect(badge).toBeInTheDocument();
    expect(badge.textContent).toContain('Protected');
  });

  it('does not show "Protected" badge when manualOnly is false', () => {
    const session = createSession();
    const activity = createActivity({ sessionId: session.id, manualOnly: false });

    mockState = {
      activities: [activity],
    };

    render(<RunningDetail session={session} />);

    expect(screen.queryByLabelText('Protected from import overwrite')).not.toBeInTheDocument();
  });

  it('does not show "Protected" badge when manualOnly is undefined', () => {
    const session = createSession();
    const activity = createActivity({ sessionId: session.id });
    // manualOnly is not set (undefined)

    mockState = {
      activities: [activity],
    };

    render(<RunningDetail session={session} />);

    expect(screen.queryByLabelText('Protected from import overwrite')).not.toBeInTheDocument();
  });

  it('shows confirmation dialog when clicking toggle while manualOnly is true', () => {
    const session = createSession();
    const activity = createActivity({ sessionId: session.id, manualOnly: true });

    mockState = {
      activities: [activity],
    };

    render(<RunningDetail session={session} />);

    const toggle = screen.getByLabelText('Toggle manual-only protection');
    fireEvent.click(toggle);

    // Confirmation dialog should appear
    const dialog = screen.getByRole('dialog', { name: 'Confirm disable protection' });
    expect(dialog).toBeInTheDocument();
    expect(screen.getByText('Disable Import Protection?')).toBeInTheDocument();
  });

  it('confirming in the dialog dispatches SAVE_ACTIVITY with manualOnly: false', () => {
    const session = createSession();
    const activity = createActivity({ sessionId: session.id, manualOnly: true });

    mockState = {
      activities: [activity],
    };

    render(<RunningDetail session={session} />);

    // Click toggle to open dialog
    const toggle = screen.getByLabelText('Toggle manual-only protection');
    fireEvent.click(toggle);

    // Click confirm button
    const confirmBtn = screen.getByText('Disable Protection');
    fireEvent.click(confirmBtn);

    expect(mockDispatch).toHaveBeenCalledWith({
      type: 'SAVE_ACTIVITY',
      activity: { ...activity, manualOnly: false },
    });
  });

  it('canceling the dialog does not change the flag', () => {
    const session = createSession();
    const activity = createActivity({ sessionId: session.id, manualOnly: true });

    mockState = {
      activities: [activity],
    };

    render(<RunningDetail session={session} />);

    // Click toggle to open dialog
    const toggle = screen.getByLabelText('Toggle manual-only protection');
    fireEvent.click(toggle);

    // Click cancel button
    const cancelBtn = screen.getByText('Cancel');
    fireEvent.click(cancelBtn);

    // Dispatch should NOT have been called
    expect(mockDispatch).not.toHaveBeenCalled();

    // Dialog should be closed
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('clicking toggle when manualOnly is false dispatches SAVE_ACTIVITY with manualOnly: true immediately', () => {
    const session = createSession();
    const activity = createActivity({ sessionId: session.id, manualOnly: false });

    mockState = {
      activities: [activity],
    };

    render(<RunningDetail session={session} />);

    const toggle = screen.getByLabelText('Toggle manual-only protection');
    fireEvent.click(toggle);

    // Should dispatch immediately without showing dialog
    expect(mockDispatch).toHaveBeenCalledWith({
      type: 'SAVE_ACTIVITY',
      activity: { ...activity, manualOnly: true },
    });

    // No dialog should appear
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });
});
