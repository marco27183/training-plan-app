import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { ExportButton } from './ExportButton';
import type { Session } from '../types/index';

// Mock the fitExportService
vi.mock('../services/fitExport', () => ({
  fitExportService: {
    canExport: vi.fn(),
    downloadWorkout: vi.fn(),
  },
}));

import { fitExportService } from '../services/fitExport';

const mockCanExport = fitExportService.canExport as ReturnType<typeof vi.fn>;
const mockDownloadWorkout = fitExportService.downloadWorkout as ReturnType<typeof vi.fn>;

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
    paceTarget: { minPaceSecondsPerKm: 270, maxPaceSecondsPerKm: 300 },
    ...overrides,
  };
}

describe('ExportButton', () => {
  beforeEach(() => {
    mockCanExport.mockReset();
    mockDownloadWorkout.mockReset();
  });

  it('renders nothing when session is not exportable', () => {
    mockCanExport.mockReturnValue(false);
    const session = createSession({ type: 'swim' });

    const { container } = render(<ExportButton session={session} />);
    expect(container.innerHTML).toBe('');
  });

  it('renders export button when session is exportable', () => {
    mockCanExport.mockReturnValue(true);
    const session = createSession({ type: 'easy_run' });

    render(<ExportButton session={session} />);
    expect(screen.getByRole('button', { name: /Export Easy Run as FIT file/ })).toBeInTheDocument();
  });

  it('does not render for swim sessions', () => {
    mockCanExport.mockReturnValue(false);
    const session = createSession({ type: 'swim', title: 'Pool Session' });

    const { container } = render(<ExportButton session={session} />);
    expect(container.innerHTML).toBe('');
  });

  it('does not render for strength sessions', () => {
    mockCanExport.mockReturnValue(false);
    const session = createSession({ type: 'strength', title: 'Gym Session' });

    const { container } = render(<ExportButton session={session} />);
    expect(container.innerHTML).toBe('');
  });

  it('calls downloadWorkout on click', () => {
    mockCanExport.mockReturnValue(true);
    mockDownloadWorkout.mockImplementation(() => {});
    const session = createSession();

    render(<ExportButton session={session} />);
    const button = screen.getByRole('button', { name: /Export/ });
    fireEvent.click(button);

    expect(mockDownloadWorkout).toHaveBeenCalledWith(session);
  });

  it('stops event propagation on click', () => {
    mockCanExport.mockReturnValue(true);
    mockDownloadWorkout.mockImplementation(() => {});
    const session = createSession();

    const parentClickHandler = vi.fn();
    render(
      <div onClick={parentClickHandler}>
        <ExportButton session={session} />
      </div>
    );

    const button = screen.getByRole('button', { name: /Export/ });
    fireEvent.click(button);

    expect(parentClickHandler).not.toHaveBeenCalled();
  });

  it('displays error toast on export failure', () => {
    mockCanExport.mockReturnValue(true);
    mockDownloadWorkout.mockImplementation(() => {
      throw new Error('FIT encoding failed');
    });
    const session = createSession();

    render(<ExportButton session={session} />);
    const button = screen.getByRole('button', { name: /Export/ });
    fireEvent.click(button);

    expect(screen.getByRole('alert')).toHaveTextContent('Export failed. Please try again.');
  });

  it('renders card variant with small icon', () => {
    mockCanExport.mockReturnValue(true);
    const session = createSession();

    render(<ExportButton session={session} variant="card" />);
    const button = screen.getByRole('button', { name: /Export/ });
    expect(button.className).toContain('export-button--card');
    expect(button.textContent).toBe('⬇');
  });

  it('renders detail variant with text label', () => {
    mockCanExport.mockReturnValue(true);
    const session = createSession();

    render(<ExportButton session={session} variant="detail" />);
    const button = screen.getByRole('button', { name: /Export/ });
    expect(button.className).toContain('export-button--detail');
    expect(button.textContent).toBe('⬇ Export FIT');
  });
});
