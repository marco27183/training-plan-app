import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { CalendarExportButton } from './CalendarExportButton';

// Mock the PlanContext
vi.mock('../context/PlanContext', () => ({
  usePlan: vi.fn(),
}));

// Mock the calendarExporter service
vi.mock('../services/calendarExporter', () => ({
  generateICS: vi.fn(),
  downloadICSFile: vi.fn(),
}));

import { usePlan } from '../context/PlanContext';
import { generateICS, downloadICSFile } from '../services/calendarExporter';

const mockUsePlan = usePlan as ReturnType<typeof vi.fn>;
const mockGenerateICS = generateICS as ReturnType<typeof vi.fn>;
const mockDownloadICSFile = downloadICSFile as ReturnType<typeof vi.fn>;

const mockPlan = {
  id: 'plan-123',
  raceDate: '2026-06-01',
  startDate: '2026-01-05',
  weeks: [
    {
      weekNumber: 1,
      startDate: '2026-01-05',
      endDate: '2026-01-11',
      trainingBlock: 'base' as const,
      isRecoveryWeek: false,
      isLimitedPeriod: false,
      targetVolumeKm: 30,
      sessions: [
        {
          id: 'session-1',
          type: 'easy_run' as const,
          title: 'Easy Run',
          durationMinutes: 45,
          isCompleted: false,
          originalDate: '2026-01-06',
          scheduledDate: '2026-01-06',
          weekNumber: 1,
          trainingBlock: 'base' as const,
        },
      ],
    },
  ],
  createdAt: '2026-01-01T00:00:00.000Z',
  lastModifiedAt: '2026-01-01T00:00:00.000Z',
  version: 1,
};

describe('CalendarExportButton', () => {
  beforeEach(() => {
    mockGenerateICS.mockReset();
    mockDownloadICSFile.mockReset();
    mockUsePlan.mockReset();
  });

  it('renders the export button with correct text', () => {
    mockUsePlan.mockReturnValue({ state: { plan: mockPlan }, dispatch: vi.fn() });

    render(<CalendarExportButton />);
    const button = screen.getByRole('button', { name: /export training plan to calendar/i });
    expect(button).toBeInTheDocument();
    expect(button).toHaveTextContent('Export to Calendar');
  });

  it('disables the button when no plan is available', () => {
    mockUsePlan.mockReturnValue({ state: { plan: null }, dispatch: vi.fn() });

    render(<CalendarExportButton />);
    const button = screen.getByRole('button', { name: /export training plan to calendar/i });
    expect(button).toBeDisabled();
  });

  it('enables the button when a plan is available', () => {
    mockUsePlan.mockReturnValue({ state: { plan: mockPlan }, dispatch: vi.fn() });

    render(<CalendarExportButton />);
    const button = screen.getByRole('button', { name: /export training plan to calendar/i });
    expect(button).not.toBeDisabled();
  });

  it('calls generateICS and downloadICSFile on click', () => {
    mockUsePlan.mockReturnValue({ state: { plan: mockPlan }, dispatch: vi.fn() });
    mockGenerateICS.mockReturnValue('BEGIN:VCALENDAR\r\nEND:VCALENDAR');

    render(<CalendarExportButton />);
    const button = screen.getByRole('button', { name: /export training plan to calendar/i });
    fireEvent.click(button);

    expect(mockGenerateICS).toHaveBeenCalledWith(mockPlan, expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/));
    expect(mockDownloadICSFile).toHaveBeenCalledWith('BEGIN:VCALENDAR\r\nEND:VCALENDAR', 'plan-123');
  });

  it('uses filename format training-plan-{planId}.ics via downloadICSFile', () => {
    mockUsePlan.mockReturnValue({ state: { plan: mockPlan }, dispatch: vi.fn() });
    mockGenerateICS.mockReturnValue('ics-content');

    render(<CalendarExportButton />);
    fireEvent.click(screen.getByRole('button', { name: /export training plan to calendar/i }));

    // downloadICSFile is called with planId, which internally creates the filename
    expect(mockDownloadICSFile).toHaveBeenCalledWith('ics-content', 'plan-123');
  });

  it('does not call generateICS when plan is null and button is clicked', () => {
    mockUsePlan.mockReturnValue({ state: { plan: null }, dispatch: vi.fn() });

    render(<CalendarExportButton />);
    const button = screen.getByRole('button', { name: /export training plan to calendar/i });
    // Button is disabled, but let's verify the handler guards against null
    fireEvent.click(button);

    expect(mockGenerateICS).not.toHaveBeenCalled();
    expect(mockDownloadICSFile).not.toHaveBeenCalled();
  });

  it('renders a calendar icon (svg) inside the button', () => {
    mockUsePlan.mockReturnValue({ state: { plan: mockPlan }, dispatch: vi.fn() });

    render(<CalendarExportButton />);
    const button = screen.getByRole('button', { name: /export training plan to calendar/i });
    const svg = button.querySelector('svg');
    expect(svg).toBeInTheDocument();
    expect(svg).toHaveAttribute('aria-hidden', 'true');
  });
});
