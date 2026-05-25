import { render, screen } from '@testing-library/react';
import { describe, it, expect } from 'vitest';
import { DndContext } from '@dnd-kit/core';
import { SessionIndicator } from './SessionIndicator';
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

function renderIndicator(session: Session, isDragging?: boolean) {
  return render(
    <DndContext>
      <SessionIndicator session={session} isDragging={isDragging} />
    </DndContext>
  );
}

describe('SessionIndicator', () => {
  it('renders a colored dot for a running session', () => {
    const session = createSession({ type: 'easy_run' });
    renderIndicator(session);

    const dot = screen.getByLabelText('running session');
    expect(dot).toBeInTheDocument();
    expect(dot).toHaveStyle({ backgroundColor: '#4CAF50' });
  });

  it('renders a blue dot for a swim session', () => {
    const session = createSession({ type: 'swim' });
    renderIndicator(session);

    const dot = screen.getByLabelText('swim session');
    expect(dot).toHaveStyle({ backgroundColor: '#2196F3' });
  });

  it('renders an orange dot for a strength session', () => {
    const session = createSession({ type: 'strength' });
    renderIndicator(session);

    const dot = screen.getByLabelText('strength session');
    expect(dot).toHaveStyle({ backgroundColor: '#FF9800' });
  });

  it('applies reduced opacity when session is completed', () => {
    const session = createSession({ isCompleted: true });
    renderIndicator(session);

    const dot = screen.getByLabelText('running session (completed)');
    expect(dot).toHaveStyle({ opacity: '0.5' });
  });

  it('shows checkmark overlay when session is completed', () => {
    const session = createSession({ isCompleted: true });
    const { container } = renderIndicator(session);

    const checkmark = container.querySelector('[aria-hidden="true"]');
    expect(checkmark).toBeInTheDocument();
    expect(checkmark?.textContent).toBe('✓');
  });

  it('does not show checkmark when session is not completed', () => {
    const session = createSession({ isCompleted: false });
    const { container } = renderIndicator(session);

    const checkmark = container.querySelector('[aria-hidden="true"]');
    expect(checkmark).not.toBeInTheDocument();
  });

  it('has full opacity when session is not completed and not dragging', () => {
    const session = createSession({ isCompleted: false });
    renderIndicator(session);

    const dot = screen.getByLabelText('running session');
    expect(dot).toHaveStyle({ opacity: '1' });
  });

  it('applies reduced opacity when isDragging prop is true', () => {
    const session = createSession({ isCompleted: false });
    renderIndicator(session, true);

    const dot = screen.getByLabelText('running session');
    expect(dot).toHaveStyle({ opacity: '0.3' });
  });

  it('renders with correct size (8px dot)', () => {
    const session = createSession();
    renderIndicator(session);

    const dot = screen.getByLabelText('running session');
    expect(dot).toHaveStyle({ width: '8px', height: '8px' });
  });

  it('maps all running types to the same green color', () => {
    const runningTypes = ['easy_run', 'long_run', 'interval', 'tempo', 'threshold', 'recovery_run'] as const;

    for (const type of runningTypes) {
      const session = createSession({ type, id: `session-${type}` });
      const { unmount } = renderIndicator(session);

      const dot = screen.getByLabelText('running session');
      expect(dot).toHaveStyle({ backgroundColor: '#4CAF50' });
      unmount();
    }
  });
});
