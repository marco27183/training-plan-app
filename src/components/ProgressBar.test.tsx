import { render, screen } from '@testing-library/react';
import { describe, it, expect } from 'vitest';
import { ProgressBar } from './ProgressBar';

describe('ProgressBar', () => {
  it('renders with correct ARIA attributes', () => {
    render(<ProgressBar proportion={0.5} />);
    const progressbar = screen.getByRole('progressbar');
    expect(progressbar).toHaveAttribute('aria-valuenow', '50');
    expect(progressbar).toHaveAttribute('aria-valuemin', '0');
    expect(progressbar).toHaveAttribute('aria-valuemax', '100');
  });

  it('sets fill width based on proportion', () => {
    const { container } = render(<ProgressBar proportion={0.75} />);
    const fill = container.querySelector('.progress-bar__fill');
    expect(fill).toHaveStyle({ width: '75%' });
  });

  it('clamps proportion to 0 when negative', () => {
    const { container } = render(<ProgressBar proportion={-0.5} />);
    const progressbar = screen.getByRole('progressbar');
    const fill = container.querySelector('.progress-bar__fill');
    expect(progressbar).toHaveAttribute('aria-valuenow', '0');
    expect(fill).toHaveStyle({ width: '0%' });
  });

  it('clamps proportion to 1 when greater than 1', () => {
    const { container } = render(<ProgressBar proportion={1.5} />);
    const progressbar = screen.getByRole('progressbar');
    const fill = container.querySelector('.progress-bar__fill');
    expect(progressbar).toHaveAttribute('aria-valuenow', '100');
    expect(fill).toHaveStyle({ width: '100%' });
  });

  it('renders label when provided', () => {
    render(<ProgressBar proportion={0.3} label="Plan progress" />);
    expect(screen.getByText('Plan progress')).toBeInTheDocument();
    expect(screen.getByRole('progressbar')).toHaveAttribute('aria-label', 'Plan progress');
  });

  it('uses default aria-label when no label provided', () => {
    render(<ProgressBar proportion={0.5} />);
    expect(screen.getByRole('progressbar')).toHaveAttribute('aria-label', 'Progress');
  });

  it('renders at 0% for proportion 0', () => {
    const { container } = render(<ProgressBar proportion={0} />);
    const progressbar = screen.getByRole('progressbar');
    const fill = container.querySelector('.progress-bar__fill');
    expect(progressbar).toHaveAttribute('aria-valuenow', '0');
    expect(fill).toHaveStyle({ width: '0%' });
  });

  it('renders at 100% for proportion 1', () => {
    const { container } = render(<ProgressBar proportion={1} />);
    const progressbar = screen.getByRole('progressbar');
    const fill = container.querySelector('.progress-bar__fill');
    expect(progressbar).toHaveAttribute('aria-valuenow', '100');
    expect(fill).toHaveStyle({ width: '100%' });
  });
});
