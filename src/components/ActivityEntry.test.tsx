import { render, screen, fireEvent, act } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { ActivityEntry } from './ActivityEntry';
import type { Session } from '../types';

// Mock usePlan hook
const mockDispatch = vi.fn();

vi.mock('../context/PlanContext', () => ({
  usePlan: () => ({ state: { activities: [] }, dispatch: mockDispatch }),
}));

// Mock uuid
vi.mock('uuid', () => ({
  v4: () => 'test-uuid-1234',
}));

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

describe('ActivityEntry', () => {
  const mockOnClose = vi.fn();

  beforeEach(() => {
    mockDispatch.mockClear();
    mockOnClose.mockClear();
  });

  describe('Field rendering by session type', () => {
    it('renders averagePace, distance, averageHeartRate, temperature, and time fields for easy_run', () => {
      const session = createSession({ type: 'easy_run' });

      render(
        <ActivityEntry session={session} onClose={mockOnClose} />
      );

      expect(screen.getByText(/Average Pace/)).toBeInTheDocument();
      expect(screen.getByText(/Distance/)).toBeInTheDocument();
      expect(screen.getByText(/Average Heart Rate/)).toBeInTheDocument();
      expect(screen.getByText(/Temperature/)).toBeInTheDocument();
      expect(screen.getByText(/^Time$/)).toBeInTheDocument();
    });

    it('renders distance, temperature, time, and repetitions fields for interval, with per-rep section', () => {
      const session = createSession({ type: 'interval', title: 'Intervals' });

      render(
        <ActivityEntry session={session} onClose={mockOnClose} />
      );

      expect(screen.getByText(/Distance/)).toBeInTheDocument();
      expect(screen.getByText(/Temperature/)).toBeInTheDocument();
      expect(screen.getByText(/^Time$/)).toBeInTheDocument();
      expect(screen.getByText(/Repetitions/)).toBeInTheDocument();
      // Work Pace and Rest Pace are no longer shown for intervals (replaced by per-rep entry)
      expect(screen.queryByText(/Work Pace/)).not.toBeInTheDocument();
      expect(screen.queryByText(/Rest Pace/)).not.toBeInTheDocument();
    });

    it('does NOT render temperature field for recovery_run', () => {
      const session = createSession({ type: 'recovery_run', title: 'Recovery Run' });

      render(
        <ActivityEntry session={session} onClose={mockOnClose} />
      );

      expect(screen.getByText(/Average Pace/)).toBeInTheDocument();
      expect(screen.getByText(/Distance/)).toBeInTheDocument();
      expect(screen.getByText(/Average Heart Rate/)).toBeInTheDocument();
      expect(screen.getByText(/^Time$/)).toBeInTheDocument();
      // Temperature should NOT be in the field-config-driven fields
      // Note: we check that the label "Temperature (°C)" is not rendered by field config
      const temperatureLabels = screen.queryAllByText(/Temperature \(°C\)/);
      expect(temperatureLabels).toHaveLength(0);
    });
  });

  describe('Distance pre-population', () => {
    it('pre-populates distance from session.estimatedDistanceKm', () => {
      const session = createSession({ estimatedDistanceKm: 8.5 });

      render(
        <ActivityEntry session={session} onClose={mockOnClose} />
      );

      const distanceInput = screen.getByPlaceholderText('10.0');
      expect(distanceInput).toHaveValue(8.5);
    });
  });

  describe('Auto-computation of time', () => {
    it('auto-fills time field when pace and distance are entered', async () => {
      const session = createSession({ type: 'easy_run' });

      render(
        <ActivityEntry session={session} onClose={mockOnClose} />
      );

      // Enter average pace: 5 min 30 sec per km = 330 seconds/km
      const paceInputs = screen.getAllByPlaceholderText('min');
      const paceMinInput = paceInputs[0]; // first "min" placeholder is for pace
      const paceSecInputs = screen.getAllByPlaceholderText('sec');
      const paceSecInput = paceSecInputs[0]; // first "sec" placeholder is for pace

      // Enter distance: 10 km
      const distanceInput = screen.getByPlaceholderText('10.0');

      await act(async () => {
        fireEvent.change(paceMinInput, { target: { value: '5' } });
        fireEvent.change(paceSecInput, { target: { value: '30' } });
        fireEvent.change(distanceInput, { target: { value: '10' } });
      });

      // Expected: 330 s/km * 10 km = 3300 seconds = 55 minutes 0 seconds
      // The time field should show 55 min and 0 sec
      const timeMinInputs = screen.getAllByPlaceholderText('min');
      // The time field's min input is the last one for easy_run (pace min, time min)
      const timeMinInput = timeMinInputs[timeMinInputs.length - 1];
      expect(timeMinInput).toHaveValue(55);
    });

    it('stops auto-computation when user manually edits time field', async () => {
      const session = createSession({ type: 'easy_run' });

      render(
        <ActivityEntry session={session} onClose={mockOnClose} />
      );

      // Enter pace and distance first
      const paceInputs = screen.getAllByPlaceholderText('min');
      const paceMinInput = paceInputs[0];
      const distanceInput = screen.getByPlaceholderText('10.0');

      await act(async () => {
        fireEvent.change(paceMinInput, { target: { value: '5' } });
        fireEvent.change(distanceInput, { target: { value: '10' } });
      });

      // Now manually edit the time field
      const timeMinInputs = screen.getAllByPlaceholderText('min');
      const timeMinInput = timeMinInputs[timeMinInputs.length - 1];

      await act(async () => {
        fireEvent.change(timeMinInput, { target: { value: '42' } });
      });

      // Change pace - time should NOT update because manual override is active
      await act(async () => {
        fireEvent.change(paceMinInput, { target: { value: '6' } });
      });

      // Time should still be 42 (manual override)
      expect(timeMinInput).toHaveValue(42);
    });

    it('resumes auto-computation when user clears time field', async () => {
      const session = createSession({ type: 'easy_run' });

      render(
        <ActivityEntry session={session} onClose={mockOnClose} />
      );

      // Enter pace and distance
      const paceInputs = screen.getAllByPlaceholderText('min');
      const paceMinInput = paceInputs[0];
      const paceSecInputs = screen.getAllByPlaceholderText('sec');
      const paceSecInput = paceSecInputs[0];
      const distanceInput = screen.getByPlaceholderText('10.0');

      await act(async () => {
        fireEvent.change(paceMinInput, { target: { value: '5' } });
        fireEvent.change(paceSecInput, { target: { value: '0' } });
        fireEvent.change(distanceInput, { target: { value: '10' } });
      });

      // Manually edit time
      const timeMinInputs = screen.getAllByPlaceholderText('min');
      const timeMinInput = timeMinInputs[timeMinInputs.length - 1];
      const timeSecInputs = screen.getAllByPlaceholderText('sec');
      const timeSecInput = timeSecInputs[timeSecInputs.length - 1];

      await act(async () => {
        fireEvent.change(timeMinInput, { target: { value: '42' } });
      });

      // Clear both time fields to resume auto-computation
      await act(async () => {
        fireEvent.change(timeMinInput, { target: { value: '' } });
      });
      await act(async () => {
        fireEvent.change(timeSecInput, { target: { value: '' } });
      });

      // Auto-computation should resume: 300 s/km * 10 km = 3000 seconds = 50 min 0 sec
      expect(timeMinInput).toHaveValue(50);
    });
  });

  describe('ManualOnly toggle', () => {
    it('defaults to off and can be toggled on', () => {
      const session = createSession({ type: 'easy_run' });

      render(
        <ActivityEntry session={session} onClose={mockOnClose} />
      );

      // The component renders a "Manual Only" toggle (always shown at the bottom)
      const toggles = screen.getAllByRole('checkbox');
      // Find the Manual Only checkbox - it's the one with "Manual Only" label text nearby
      const manualOnlyToggle = toggles.find((toggle) => {
        const label = toggle.closest('label');
        return label?.textContent?.includes('Manual Only');
      });

      expect(manualOnlyToggle).toBeDefined();
      expect(manualOnlyToggle).not.toBeChecked();

      // Toggle it on
      fireEvent.click(manualOnlyToggle!);
      expect(manualOnlyToggle).toBeChecked();
    });
  });

  describe('Temperature field', () => {
    it('accepts numeric input', async () => {
      const session = createSession({ type: 'easy_run' });

      render(
        <ActivityEntry session={session} onClose={mockOnClose} />
      );

      const temperatureInput = screen.getByPlaceholderText('20');

      await act(async () => {
        fireEvent.change(temperatureInput, { target: { value: '22.5' } });
      });

      expect(temperatureInput).toHaveValue(22.5);
    });
  });
});
