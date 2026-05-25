import { useMemo } from 'react';
import { usePlan } from '../context/PlanContext';
import { calculateACWR } from '../services/loadCalculator';
import type { TrainingBlock } from '../types/index';

/**
 * Returns today's date as an ISO string (YYYY-MM-DD).
 */
function getToday(): string {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/**
 * Returns the background color for a given ACWR zone.
 */
function getZoneColor(zone: 'green' | 'amber' | 'red'): string {
  switch (zone) {
    case 'green':
      return '#22c55e';
    case 'amber':
      return '#f59e0b';
    case 'red':
      return '#ef4444';
  }
}

/**
 * Returns a human-readable label for the ACWR zone.
 */
function getZoneLabel(zone: 'green' | 'amber' | 'red'): string {
  switch (zone) {
    case 'green':
      return 'optimal';
    case 'amber':
      return 'caution';
    case 'red':
      return 'high risk';
  }
}

/**
 * Determines the current training block from the active plan based on today's date.
 */
function getCurrentBlock(plan: { weeks: Array<{ startDate: string; endDate: string; trainingBlock: TrainingBlock }> }, today: string): TrainingBlock | undefined {
  const currentWeek = plan.weeks.find(
    (week) => today >= week.startDate && today <= week.endDate
  );
  return currentWeek?.trainingBlock;
}

/**
 * LoadIndicator displays the current ACWR (Acute-to-Chronic Workload Ratio)
 * as a color-coded badge on the dashboard.
 *
 * - Green (#22c55e): ACWR 0.8–1.3 (optimal zone)
 * - Amber (#f59e0b): ACWR 1.3–1.5 or below 0.8 (caution)
 * - Red (#ef4444): ACWR above 1.5 (high injury risk)
 *
 * Shows "—" when insufficient data (chronicLoad is 0).
 * Displays warning text below the badge when applicable.
 */
export function LoadIndicator() {
  const { state } = usePlan();
  const { plan, activities } = state;

  const today = getToday();

  const currentBlock = useMemo(() => {
    if (!plan) return undefined;
    return getCurrentBlock(plan, today);
  }, [plan, today]);

  const acwrResult = useMemo(() => {
    return calculateACWR(activities || [], today, currentBlock);
  }, [activities, today, currentBlock]);

  const hasInsufficientData = acwrResult.chronicLoad === 0;

  const zoneColor = getZoneColor(acwrResult.zone);
  const zoneLabel = getZoneLabel(acwrResult.zone);
  const displayValue = hasInsufficientData ? '—' : acwrResult.value.toFixed(1);

  const ariaLabel = hasInsufficientData
    ? 'Training load: insufficient data'
    : `Training load: ${displayValue}, zone ${zoneLabel}`;

  return (
    <div className="load-indicator" aria-label={ariaLabel}>
      <span
        className="load-indicator__badge"
        style={{
          backgroundColor: hasInsufficientData ? '#9ca3af' : zoneColor,
          color: '#ffffff',
          padding: '4px 12px',
          borderRadius: '9999px',
          fontWeight: 600,
          fontSize: '0.875rem',
          display: 'inline-block',
        }}
      >
        ACWR: {displayValue}
      </span>
      {acwrResult.warning && !hasInsufficientData && (
        <p
          className="load-indicator__warning"
          style={{
            color: zoneColor,
            fontSize: '0.75rem',
            marginTop: '4px',
            fontWeight: 500,
          }}
        >
          {acwrResult.warning}
        </p>
      )}
    </div>
  );
}
