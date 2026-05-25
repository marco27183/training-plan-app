import { useMemo } from 'react';
import { usePlan } from '../context/PlanContext';
import { computeVolumeHistory } from '../services/volumeTracker';
import type { WeeklyVolumeData } from '../services/volumeTracker';

function getBarColor(warning?: 'over_training' | 'under_training'): string {
  if (warning === 'over_training') return '#f97316'; // orange
  if (warning === 'under_training') return '#ef4444'; // red
  return '#10b981'; // green
}

function getWarningText(warning: 'over_training' | 'under_training'): string {
  if (warning === 'over_training') {
    return 'Over-training: actual volume exceeds plan by >20%';
  }
  return 'Under-training: actual volume is below plan by >30%';
}

function formatWeekLabel(weekData: WeeklyVolumeData): string {
  return `Wk ${weekData.weekNumber}`;
}

export function VolumeChart() {
  const { state } = usePlan();
  const { plan, activities } = state;

  const volumeHistory = useMemo(() => {
    if (!plan) return [];
    const today = new Date().toISOString().split('T')[0];
    return computeVolumeHistory(plan, activities || [], today, 4);
  }, [plan, activities]);

  if (!plan || volumeHistory.length === 0) {
    return (
      <section className="volume-chart" aria-label="Weekly volume chart">
        <h3 className="volume-chart__title">Weekly Volume</h3>
        <p className="volume-chart__empty">No volume data available yet.</p>
      </section>
    );
  }

  // Find the max value for scaling bars
  const maxKm = Math.max(
    ...volumeHistory.flatMap((w) => [w.plannedKm, w.actualKm]),
    1
  );

  // Current week volume (most recent week in history)
  const currentWeekVolume = volumeHistory[volumeHistory.length - 1];

  return (
    <section className="volume-chart" aria-label="Weekly volume chart">
      <h3 className="volume-chart__title">Weekly Volume</h3>

      {currentWeekVolume && (
        <div className="volume-chart__current" aria-label="Current week volume">
          <span className="volume-chart__current-value">
            {currentWeekVolume.actualKm.toFixed(1)} km
          </span>
          <span className="volume-chart__current-label">
            {' '}/ {currentWeekVolume.plannedKm.toFixed(1)} km planned
          </span>
        </div>
      )}

      <div className="volume-chart__legend">
        <span className="volume-chart__legend-item">
          <span
            className="volume-chart__legend-swatch"
            style={{ backgroundColor: '#d1d5db' }}
          />
          Planned
        </span>
        <span className="volume-chart__legend-item">
          <span
            className="volume-chart__legend-swatch"
            style={{ backgroundColor: '#10b981' }}
          />
          Actual
        </span>
      </div>

      <div className="volume-chart__bars" role="img" aria-label="Bar chart showing planned vs actual weekly volume for the past 4 weeks">
        {volumeHistory.map((week) => {
          const plannedHeight = maxKm > 0 ? (week.plannedKm / maxKm) * 100 : 0;
          const actualHeight = maxKm > 0 ? (week.actualKm / maxKm) * 100 : 0;
          const barColor = getBarColor(week.warning);

          return (
            <div key={week.weekNumber} className="volume-chart__week">
              <div className="volume-chart__bar-group">
                <div
                  className="volume-chart__bar volume-chart__bar--planned"
                  style={{ height: `${plannedHeight}%` }}
                  aria-label={`Week ${week.weekNumber} planned: ${week.plannedKm.toFixed(1)} km`}
                  title={`Planned: ${week.plannedKm.toFixed(1)} km`}
                />
                <div
                  className="volume-chart__bar volume-chart__bar--actual"
                  style={{
                    height: `${actualHeight}%`,
                    backgroundColor: barColor,
                  }}
                  aria-label={`Week ${week.weekNumber} actual: ${week.actualKm.toFixed(1)} km`}
                  title={`Actual: ${week.actualKm.toFixed(1)} km`}
                />
              </div>
              <span className="volume-chart__week-label">
                {formatWeekLabel(week)}
              </span>
            </div>
          );
        })}
      </div>

      {/* Warnings */}
      {volumeHistory
        .filter((w) => w.warning)
        .map((week) => (
          <p
            key={`warning-${week.weekNumber}`}
            className={`volume-chart__warning volume-chart__warning--${week.warning}`}
            role="alert"
          >
            Wk {week.weekNumber}: {getWarningText(week.warning!)}
          </p>
        ))}
    </section>
  );
}
