import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import { DndContext } from '@dnd-kit/core';
import { DayCell } from './DayCell';
import type { Session } from '../types';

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

function renderDayCell(props: Partial<React.ComponentProps<typeof DayCell>> = {}) {
  const defaultProps = {
    date: '2026-05-12',
    dayNumber: 12,
    isCurrentMonth: true,
    isToday: false,
    isWithinPlan: true,
    isSelected: false,
    sessions: [] as Session[],
    onTap: vi.fn(),
  };

  return render(
    <DndContext>
      <DayCell {...defaultProps} {...props} />
    </DndContext>
  );
}

describe('DayCell', () => {
  it('renders the day number', () => {
    renderDayCell({ dayNumber: 15 });
    expect(screen.getByText('15')).toBeInTheDocument();
  });

  it('renders session indicators for up to 3 sessions', () => {
    const sessions = [
      createSession({ id: 's1', type: 'easy_run' }),
      createSession({ id: 's2', type: 'swim' }),
      createSession({ id: 's3', type: 'strength' }),
    ];

    renderDayCell({ sessions });

    expect(screen.getByLabelText('running session')).toBeInTheDocument();
    expect(screen.getByLabelText('swim session')).toBeInTheDocument();
    expect(screen.getByLabelText('strength session')).toBeInTheDocument();
  });

  it('shows overflow label when more than 3 sessions', () => {
    const sessions = [
      createSession({ id: 's1', type: 'easy_run' }),
      createSession({ id: 's2', type: 'swim' }),
      createSession({ id: 's3', type: 'strength' }),
      createSession({ id: 's4', type: 'long_run' }),
      createSession({ id: 's5', type: 'interval' }),
    ];

    renderDayCell({ sessions });

    expect(screen.getByText('+2')).toBeInTheDocument();
  });

  it('does not show overflow label when 3 or fewer sessions', () => {
    const sessions = [
      createSession({ id: 's1', type: 'easy_run' }),
      createSession({ id: 's2', type: 'swim' }),
    ];

    renderDayCell({ sessions });

    expect(screen.queryByText(/^\+/)).not.toBeInTheDocument();
  });

  it('applies current-month class when isCurrentMonth is true', () => {
    const { container } = renderDayCell({ isCurrentMonth: true });
    expect(container.querySelector('.day-cell--current-month')).toBeInTheDocument();
    expect(container.querySelector('.day-cell--adjacent-month')).not.toBeInTheDocument();
  });

  it('applies adjacent-month class when isCurrentMonth is false', () => {
    const { container } = renderDayCell({ isCurrentMonth: false });
    expect(container.querySelector('.day-cell--adjacent-month')).toBeInTheDocument();
    expect(container.querySelector('.day-cell--current-month')).not.toBeInTheDocument();
  });

  it('applies today class when isToday is true', () => {
    const { container } = renderDayCell({ isToday: true });
    expect(container.querySelector('.day-cell--today')).toBeInTheDocument();
  });

  it('applies within-plan class when isWithinPlan is true', () => {
    const { container } = renderDayCell({ isWithinPlan: true });
    expect(container.querySelector('.day-cell--within-plan')).toBeInTheDocument();
  });

  it('applies outside-plan class when isWithinPlan is false', () => {
    const { container } = renderDayCell({ isWithinPlan: false });
    expect(container.querySelector('.day-cell--outside-plan')).toBeInTheDocument();
  });

  it('applies selected class when isSelected is true', () => {
    const { container } = renderDayCell({ isSelected: true });
    expect(container.querySelector('.day-cell--selected')).toBeInTheDocument();
  });

  it('calls onTap with date when clicked', () => {
    const onTap = vi.fn();
    renderDayCell({ date: '2026-05-18', onTap });

    fireEvent.click(screen.getByRole('button'));

    expect(onTap).toHaveBeenCalledWith('2026-05-18');
  });

  it('has minimum 44x44px tap target', () => {
    const { container } = renderDayCell();
    const button = container.querySelector('.day-cell') as HTMLElement;
    expect(button.style.minWidth).toBe('44px');
    expect(button.style.minHeight).toBe('44px');
  });

  it('renders as a button element for accessibility', () => {
    renderDayCell();
    expect(screen.getByRole('button')).toBeInTheDocument();
  });

  it('includes session count in aria-label', () => {
    const sessions = [
      createSession({ id: 's1' }),
      createSession({ id: 's2' }),
    ];

    renderDayCell({ date: '2026-05-12', sessions });

    expect(screen.getByLabelText('2026-05-12, 2 sessions')).toBeInTheDocument();
  });

  it('includes today in aria-label when isToday', () => {
    renderDayCell({ date: '2026-05-12', isToday: true });
    expect(screen.getByLabelText('2026-05-12, today')).toBeInTheDocument();
  });
});
