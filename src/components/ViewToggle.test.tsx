import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { ViewToggle } from './ViewToggle';

// Mock the storage factory
vi.mock('../services/storageFactory', () => ({
  createStorageService: vi.fn(() =>
    Promise.resolve({
      storage: { setViewPreference: vi.fn(() => Promise.resolve()) },
      isFallback: false,
    })
  ),
}));

describe('ViewToggle', () => {
  let onToggle: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    onToggle = vi.fn();
  });

  it('renders Week and Month buttons', () => {
    render(<ViewToggle currentView="week" onToggle={onToggle} />);
    expect(screen.getByText('Week')).toBeInTheDocument();
    expect(screen.getByText('Month')).toBeInTheDocument();
  });

  it('highlights Week button when currentView is week', () => {
    render(<ViewToggle currentView="week" onToggle={onToggle} />);
    const weekBtn = screen.getByText('Week');
    const monthBtn = screen.getByText('Month');
    expect(weekBtn.className).toContain('view-toggle__option--active');
    expect(monthBtn.className).not.toContain('view-toggle__option--active');
  });

  it('highlights Month button when currentView is month', () => {
    render(<ViewToggle currentView="month" onToggle={onToggle} />);
    const weekBtn = screen.getByText('Week');
    const monthBtn = screen.getByText('Month');
    expect(weekBtn.className).not.toContain('view-toggle__option--active');
    expect(monthBtn.className).toContain('view-toggle__option--active');
  });

  it('calls onToggle with "month" when Month button is clicked', () => {
    render(<ViewToggle currentView="week" onToggle={onToggle} />);
    fireEvent.click(screen.getByText('Month'));
    expect(onToggle).toHaveBeenCalledWith('month');
  });

  it('calls onToggle with "week" when Week button is clicked', () => {
    render(<ViewToggle currentView="month" onToggle={onToggle} />);
    fireEvent.click(screen.getByText('Week'));
    expect(onToggle).toHaveBeenCalledWith('week');
  });

  it('does not call onToggle when clicking the already active view', () => {
    render(<ViewToggle currentView="week" onToggle={onToggle} />);
    fireEvent.click(screen.getByText('Week'));
    expect(onToggle).not.toHaveBeenCalled();
  });

  it('has aria-pressed attributes for accessibility', () => {
    render(<ViewToggle currentView="week" onToggle={onToggle} />);
    const weekBtn = screen.getByText('Week');
    const monthBtn = screen.getByText('Month');
    expect(weekBtn).toHaveAttribute('aria-pressed', 'true');
    expect(monthBtn).toHaveAttribute('aria-pressed', 'false');
  });

  it('has a group role with accessible label', () => {
    render(<ViewToggle currentView="week" onToggle={onToggle} />);
    const group = screen.getByRole('group', { name: 'View mode' });
    expect(group).toBeInTheDocument();
  });

  it('renders buttons with type="button" to prevent form submission', () => {
    render(<ViewToggle currentView="week" onToggle={onToggle} />);
    const buttons = screen.getAllByRole('button');
    buttons.forEach((btn) => {
      expect(btn).toHaveAttribute('type', 'button');
    });
  });
});
