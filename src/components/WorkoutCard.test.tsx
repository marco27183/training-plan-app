import { render, screen, fireEvent } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, it, expect, vi } from 'vitest';
import { WorkoutCard } from './WorkoutCard';
import type { Session } from '../types/index';

// Mock usePlan
const mockDispatch = vi.fn();
vi.mock('../context/PlanContext', () => ({
  usePlan: () => ({ state: { plan: null }, dispatch: mockDispatch }),
}));

// Mock useNavigate
const mockNavigate = vi.fn();
vi.mock('react-router-dom', async () => {
  const actual = await vi.importActual('react-router-dom');
  return {
    ...actual,
    useNavigate: () => mockNavigate,
  };
});

function createSession(overrides: Partial<Session> = {}): Session {
  return {
    id: 'session-1',
    type: 'easy_run',
    title: 'Easy Run',
    durationMinutes: 45,
    isCompleted: false,
    originalDate: '2026-05-12',
    scheduledDate: '2026-05-12',
    weekNumber: 1,
    trainingBlock: 'base',
    ...overrides,
  };
}

function renderWorkoutCard(session: Session) {
  return render(
    <MemoryRouter>
      <WorkoutCard session={session} />
    </MemoryRouter>
  );
}

describe('WorkoutCard', () => {
  beforeEach(() => {
    mockDispatch.mockClear();
    mockNavigate.mockClear();
  });

  it('displays session type label, title, and duration', () => {
    const session = createSession({ title: 'Morning Easy Run', durationMinutes: 45 });
    renderWorkoutCard(session);

    expect(screen.getByText('Easy Run')).toBeInTheDocument();
    expect(screen.getByText('Morning Easy Run')).toBeInTheDocument();
    expect(screen.getByText('45 min')).toBeInTheDocument();
  });

  it('applies distinct style for swim sessions', () => {
    const session = createSession({ type: 'swim', title: 'Pool Session' });
    renderWorkoutCard(session);

    expect(screen.getByText('Swim')).toBeInTheDocument();
    expect(screen.getByText('🏊')).toBeInTheDocument();
  });

  it('applies distinct style for strength sessions', () => {
    const session = createSession({ type: 'strength', title: 'Gym Session' });
    renderWorkoutCard(session);

    expect(screen.getByText('Strength')).toBeInTheDocument();
    expect(screen.getByText('🏋️')).toBeInTheDocument();
  });

  it('applies distinct style for interval sessions', () => {
    const session = createSession({ type: 'interval', title: '6x800m' });
    renderWorkoutCard(session);

    expect(screen.getByText('Intervals')).toBeInTheDocument();
    expect(screen.getByText('⚡')).toBeInTheDocument();
  });

  it('shows completed visual indicator when session is completed', () => {
    const session = createSession({ isCompleted: true });
    const { container } = renderWorkoutCard(session);

    const card = container.querySelector('.workout-card--completed');
    expect(card).toBeInTheDocument();
  });

  it('does not show completed indicator when session is not completed', () => {
    const session = createSession({ isCompleted: false });
    const { container } = renderWorkoutCard(session);

    const card = container.querySelector('.workout-card--completed');
    expect(card).not.toBeInTheDocument();
  });

  it('navigates to detail view when card is clicked', () => {
    const session = createSession({ id: 'abc-123' });
    renderWorkoutCard(session);

    const card = screen.getByRole('button', { name: /^Easy Run: Easy Run$/ });
    fireEvent.click(card);

    expect(mockNavigate).toHaveBeenCalledWith('/detail/abc-123');
  });

  it('dispatches TOGGLE_COMPLETION when completion toggle is clicked', () => {
    const session = createSession({ id: 'session-42' });
    renderWorkoutCard(session);

    const toggle = screen.getByLabelText('Mark as complete');
    fireEvent.click(toggle);

    expect(mockDispatch).toHaveBeenCalledWith({
      type: 'TOGGLE_COMPLETION',
      sessionId: 'session-42',
    });
  });

  it('does not navigate when completion toggle is clicked', () => {
    const session = createSession();
    renderWorkoutCard(session);

    const toggle = screen.getByLabelText('Mark as complete');
    fireEvent.click(toggle);

    expect(mockNavigate).not.toHaveBeenCalled();
  });

  it('shows checkmark icon when completed', () => {
    const session = createSession({ isCompleted: true });
    renderWorkoutCard(session);

    const toggle = screen.getByLabelText('Mark as incomplete');
    expect(toggle.textContent).toBe('✓');
  });

  it('shows circle icon when not completed', () => {
    const session = createSession({ isCompleted: false });
    renderWorkoutCard(session);

    const toggle = screen.getByLabelText('Mark as complete');
    expect(toggle.textContent).toBe('○');
  });
});
