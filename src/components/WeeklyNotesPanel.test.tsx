import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { WeeklyNotesPanel } from './WeeklyNotesPanel';

// Mock the PlanContext
vi.mock('../context/PlanContext', () => ({
  usePlan: vi.fn(),
}));

import { usePlan } from '../context/PlanContext';

const mockUsePlan = usePlan as ReturnType<typeof vi.fn>;

describe('WeeklyNotesPanel', () => {
  const mockDispatch = vi.fn();

  beforeEach(() => {
    mockDispatch.mockReset();
    mockUsePlan.mockReset();
  });

  it('renders the form when no existing note exists', () => {
    mockUsePlan.mockReturnValue({
      state: { weeklyNotes: [] },
      dispatch: mockDispatch,
    });

    render(<WeeklyNotesPanel weekNumber={3} planId="plan-1" />);

    expect(screen.getByText('Week 3 Notes')).toBeInTheDocument();
    expect(screen.getByLabelText('Notes')).toBeInTheDocument();
    expect(screen.getByText('Overall Feeling')).toBeInTheDocument();
    expect(screen.getByText('Sleep Quality')).toBeInTheDocument();
    expect(screen.getByText('Stress Level')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /save note/i })).toBeInTheDocument();
  });

  it('dispatches SAVE_WEEKLY_NOTE on save', () => {
    mockUsePlan.mockReturnValue({
      state: { weeklyNotes: [] },
      dispatch: mockDispatch,
    });

    render(<WeeklyNotesPanel weekNumber={2} planId="plan-1" />);

    const textarea = screen.getByLabelText('Notes');
    fireEvent.change(textarea, { target: { value: 'Great week of training' } });

    fireEvent.click(screen.getByRole('button', { name: /save note/i }));

    expect(mockDispatch).toHaveBeenCalledWith(
      expect.objectContaining({
        type: 'SAVE_WEEKLY_NOTE',
        note: expect.objectContaining({
          weekNumber: 2,
          planId: 'plan-1',
          notes: 'Great week of training',
          overallFeeling: 3,
          sleepQuality: 3,
          stressLevel: 3,
        }),
      })
    );
  });

  it('displays existing note in read mode with indicator', () => {
    mockUsePlan.mockReturnValue({
      state: {
        weeklyNotes: [
          {
            id: 'note-1',
            weekNumber: 5,
            planId: 'plan-1',
            date: '2026-02-01',
            overallFeeling: 4,
            sleepQuality: 5,
            stressLevel: 2,
            notes: 'Felt strong this week',
          },
        ],
      },
      dispatch: mockDispatch,
    });

    render(<WeeklyNotesPanel weekNumber={5} planId="plan-1" />);

    // Should show the note text
    expect(screen.getByText('Felt strong this week')).toBeInTheDocument();
    // Should show the indicator
    expect(screen.getByLabelText('Note exists for this week')).toBeInTheDocument();
    // Should show ratings
    expect(screen.getByText(/4\/5/)).toBeInTheDocument();
    // Should show edit button
    expect(screen.getByRole('button', { name: /edit weekly note/i })).toBeInTheDocument();
  });

  it('switches to edit mode when Edit is clicked', () => {
    mockUsePlan.mockReturnValue({
      state: {
        weeklyNotes: [
          {
            id: 'note-1',
            weekNumber: 5,
            planId: 'plan-1',
            date: '2026-02-01',
            overallFeeling: 4,
            sleepQuality: 5,
            stressLevel: 2,
            notes: 'Felt strong this week',
          },
        ],
      },
      dispatch: mockDispatch,
    });

    render(<WeeklyNotesPanel weekNumber={5} planId="plan-1" />);

    fireEvent.click(screen.getByRole('button', { name: /edit weekly note/i }));

    // Should now show the form with pre-filled values
    const textarea = screen.getByLabelText('Notes') as HTMLTextAreaElement;
    expect(textarea.value).toBe('Felt strong this week');
    expect(screen.getByRole('button', { name: /update note/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /cancel/i })).toBeInTheDocument();
  });

  it('cancels editing and returns to display mode', () => {
    mockUsePlan.mockReturnValue({
      state: {
        weeklyNotes: [
          {
            id: 'note-1',
            weekNumber: 5,
            planId: 'plan-1',
            date: '2026-02-01',
            overallFeeling: 4,
            sleepQuality: 5,
            stressLevel: 2,
            notes: 'Felt strong this week',
          },
        ],
      },
      dispatch: mockDispatch,
    });

    render(<WeeklyNotesPanel weekNumber={5} planId="plan-1" />);

    // Enter edit mode
    fireEvent.click(screen.getByRole('button', { name: /edit weekly note/i }));
    // Change the text
    fireEvent.change(screen.getByLabelText('Notes'), { target: { value: 'Changed text' } });
    // Cancel
    fireEvent.click(screen.getByRole('button', { name: /cancel/i }));

    // Should be back in display mode with original text
    expect(screen.getByText('Felt strong this week')).toBeInTheDocument();
    expect(mockDispatch).not.toHaveBeenCalled();
  });

  it('does not show indicator when no note exists for the week', () => {
    mockUsePlan.mockReturnValue({
      state: { weeklyNotes: [] },
      dispatch: mockDispatch,
    });

    render(<WeeklyNotesPanel weekNumber={1} planId="plan-1" />);

    expect(screen.queryByLabelText('Note exists for this week')).not.toBeInTheDocument();
  });
});
