import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { DndProvider } from './DndProvider';
import { PlanProvider } from '../context/PlanContext';

function renderWithProviders(ui: React.ReactNode) {
  return render(
    <MemoryRouter>
      <PlanProvider>
        {ui}
      </PlanProvider>
    </MemoryRouter>
  );
}

describe('DndProvider', () => {
  it('renders children within DndContext', () => {
    renderWithProviders(
      <DndProvider>
        <div data-testid="child-content">Hello</div>
      </DndProvider>
    );

    expect(screen.getByTestId('child-content')).toBeInTheDocument();
    expect(screen.getByText('Hello')).toBeInTheDocument();
  });

  it('renders without crashing when no children provided', () => {
    renderWithProviders(
      <DndProvider>
        <span />
      </DndProvider>
    );
  });

  it('does not render DragOverlay content when no drag is active', () => {
    renderWithProviders(
      <DndProvider>
        <div>Content</div>
      </DndProvider>
    );

    // DragOverlay should not render any workout card when nothing is being dragged
    expect(screen.queryByRole('button', { name: /mark as/i })).not.toBeInTheDocument();
  });
});
