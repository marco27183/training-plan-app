import { usePlan } from '../context/PlanContext';
import { generateICS, downloadICSFile } from '../services/calendarExporter';

/**
 * Button that exports the active training plan as an .ics calendar file.
 * Generates ICS content for all future sessions and triggers a browser download
 * with filename format "training-plan-{planId}.ics".
 */
export function CalendarExportButton() {
  const { state } = usePlan();
  const plan = state.plan;

  function handleExport() {
    if (!plan) return;

    const today = new Date().toISOString().slice(0, 10);
    const icsContent = generateICS(plan, today);
    downloadICSFile(icsContent, plan.id);
  }

  return (
    <button
      type="button"
      className="calendar-export-button"
      onClick={handleExport}
      disabled={!plan}
      aria-label="Export training plan to calendar"
      title="Export to Calendar"
    >
      <svg
        aria-hidden="true"
        width="16"
        height="16"
        viewBox="0 0 16 16"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        style={{ marginRight: '0.4em', verticalAlign: 'middle' }}
      >
        <rect x="1" y="3" width="14" height="12" rx="2" stroke="currentColor" strokeWidth="1.5" fill="none" />
        <line x1="1" y1="7" x2="15" y2="7" stroke="currentColor" strokeWidth="1.5" />
        <line x1="4" y1="1" x2="4" y2="5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
        <line x1="12" y1="1" x2="12" y2="5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
      </svg>
      Export to Calendar
    </button>
  );
}
