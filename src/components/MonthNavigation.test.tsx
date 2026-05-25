import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import { MonthNavigation } from './MonthNavigation';

describe('MonthNavigation', () => {
  const defaultProps = {
    year: 2026,
    month: 4, // May (0-indexed)
    canGoBack: true,
    canGoForward: true,
    onPrevious: vi.fn(),
    onNext: vi.fn(),
  };

  it('renders the month and year label', () => {
    render(<MonthNavigation {...defaultProps} />);
    expect(screen.getByText('May 2026')).toBeInTheDocument();
  });

  it('renders January correctly (month 0)', () => {
    render(<MonthNavigation {...defaultProps} month={0} year={2025} />);
    expect(screen.getByText('January 2025')).toBeInTheDocument();
  });

  it('renders December correctly (month 11)', () => {
    render(<MonthNavigation {...defaultProps} month={11} year={2026} />);
    expect(screen.getByText('December 2026')).toBeInTheDocument();
  });

  it('calls onPrevious when previous button is clicked', () => {
    const onPrevious = vi.fn();
    render(<MonthNavigation {...defaultProps} onPrevious={onPrevious} />);
    fireEvent.click(screen.getByLabelText('Previous month'));
    expect(onPrevious).toHaveBeenCalledTimes(1);
  });

  it('calls onNext when next button is clicked', () => {
    const onNext = vi.fn();
    render(<MonthNavigation {...defaultProps} onNext={onNext} />);
    fireEvent.click(screen.getByLabelText('Next month'));
    expect(onNext).toHaveBeenCalledTimes(1);
  });

  it('disables previous button when canGoBack is false', () => {
    render(<MonthNavigation {...defaultProps} canGoBack={false} />);
    expect(screen.getByLabelText('Previous month')).toBeDisabled();
  });

  it('disables next button when canGoForward is false', () => {
    render(<MonthNavigation {...defaultProps} canGoForward={false} />);
    expect(screen.getByLabelText('Next month')).toBeDisabled();
  });

  it('does not call onPrevious when button is disabled', () => {
    const onPrevious = vi.fn();
    render(<MonthNavigation {...defaultProps} canGoBack={false} onPrevious={onPrevious} />);
    fireEvent.click(screen.getByLabelText('Previous month'));
    expect(onPrevious).not.toHaveBeenCalled();
  });

  it('does not call onNext when button is disabled', () => {
    const onNext = vi.fn();
    render(<MonthNavigation {...defaultProps} canGoForward={false} onNext={onNext} />);
    fireEvent.click(screen.getByLabelText('Next month'));
    expect(onNext).not.toHaveBeenCalled();
  });
});
