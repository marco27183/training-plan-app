import { useMemo, useEffect, useRef, useState } from 'react';
import './StatsView.css';
import { usePlan } from '../context/PlanContext';
import { MetricSelector } from './MetricSelector';
import { RunTypeFilter, RUN_TYPE_OPTIONS, getRunTypeColor } from './RunTypeFilter';
import { StatsChart } from './StatsChart';
import { WeeklyMileageChart } from './WeeklyMileageChart';
import { HrZoneEditor } from './HrZoneEditor';
import { transformStatsData } from '../services/statsDataTransformer';
import { loadHrZones } from '../services/hrZones';
import type { HrZone } from '../services/hrZones';
import type { MetricKey } from '../services/statsCalculator';
import type { SessionType } from '../types/index';
import type { ChartDataPoint } from '../services/statsDataTransformer';

export interface ChartSeries {
  key: string;
  label: string;
  color: string;
  data: ChartDataPoint[];
}

export function StatsView() {
  const { state, dispatch } = usePlan();
  const { plan, isLoading } = state;
  const activities = state.activities || [];
  const containerRef = useRef<HTMLDivElement>(null);

  // HR zone state
  const [hrZones, setHrZones] = useState<HrZone[]>(() => loadHrZones());
  const [showZoneEditor, setShowZoneEditor] = useState(false);

  // Use persisted filter state from context
  const selectedMetric = state.statsMetric as MetricKey;
  const selectedRunTypes = useMemo(
    () => new Set(state.statsRunTypes as (SessionType | 'all')[]),
    [state.statsRunTypes]
  );

  const setSelectedMetric = (metric: MetricKey) => {
    dispatch({ type: 'SET_STATS_METRIC', metric });
  };

  const setSelectedRunTypes = (types: Set<SessionType | 'all'>) => {
    dispatch({ type: 'SET_STATS_RUN_TYPES', runTypes: Array.from(types) });
  };

  // Scroll to top when the stats view mounts
  useEffect(() => {
    containerRef.current?.scrollIntoView({ block: 'start' });
    window.scrollTo(0, 0);
  }, []);

  const sessions = useMemo(
    () => (plan ? plan.weeks.flatMap((w) => w.sessions) : []),
    [plan]
  );

  // Build chart series — one per selected run type (or one combined for "all")
  const series: ChartSeries[] = useMemo(() => {
    if (selectedRunTypes.has('all')) {
      const { dataPoints } = transformStatsData({
        activities,
        sessions,
        metric: selectedMetric,
        runTypeFilter: 'all',
      });
      return [{
        key: 'all',
        label: 'All Runs',
        color: getRunTypeColor('all'),
        data: dataPoints,
      }];
    }

    const result: ChartSeries[] = [];
    for (const type of selectedRunTypes) {
      if (type === 'all') continue;
      const { dataPoints } = transformStatsData({
        activities,
        sessions,
        metric: selectedMetric,
        runTypeFilter: type,
      });
      if (dataPoints.length > 0) {
        const option = RUN_TYPE_OPTIONS.find((o) => o.value === type);
        result.push({
          key: type,
          label: option?.label || type,
          color: getRunTypeColor(type),
          data: dataPoints,
        });
      }
    }
    return result;
  }, [activities, sessions, selectedMetric, selectedRunTypes]);

  // Compute target pace reference line from the plan's goal pace
  const { targetValue, targetLabel } = useMemo(() => {
    if (selectedMetric !== 'pace') return { targetValue: undefined, targetLabel: undefined };
    if (!plan?.goalPaceSecondsPerKm) return { targetValue: undefined, targetLabel: undefined };

    return {
      targetValue: plan.goalPaceSecondsPerKm,
      targetLabel: plan.goalPace || 'Goal pace',
    };
  }, [plan, selectedMetric]);

  // Race date for trend line extension
  const raceDate = plan?.raceDate;

  if (isLoading) {
    return (
      <div className="stats-view stats-view--loading" aria-busy="true">
        <div className="stats-view__spinner" aria-label="Loading your plan..." />
        <p className="stats-view__loading-text">Loading your plan...</p>
      </div>
    );
  }

  const hasActivityData = activities.length > 0;
  const hasChartData = series.some((s) => s.data.length > 0);

  return (
    <div className="stats-view" ref={containerRef}>
      <div className="stats-view__sidebar">
        <MetricSelector selected={selectedMetric} onChange={setSelectedMetric} />
        <RunTypeFilter selected={selectedRunTypes} onChange={setSelectedRunTypes} />
      </div>
      <div className="stats-view__charts">
        <WeeklyMileageChart />
        {hasActivityData && hasChartData ? (
          <>
            {selectedMetric === 'heartRate' && (
              <div className="stats-view__zone-controls">
                <button
                  type="button"
                  className="stats-view__zone-btn"
                  onClick={() => setShowZoneEditor(!showZoneEditor)}
                >
                  {showZoneEditor ? 'Hide HR Zones Settings' : '⚙ Edit HR Zones'}
                </button>
              </div>
            )}
            {showZoneEditor && selectedMetric === 'heartRate' && (
              <HrZoneEditor
                zones={hrZones}
                onSave={setHrZones}
                onClose={() => setShowZoneEditor(false)}
              />
            )}
            <StatsChart
              series={series}
              metric={selectedMetric}
              invertYAxis={false}
              targetValue={targetValue}
              targetLabel={targetLabel}
              raceDate={raceDate}
              hrZones={selectedMetric === 'heartRate' ? hrZones : undefined}
            />
          </>
        ) : (
          <div className="stats-chart stats-chart--empty">
            <p className="stats-view__empty-text">
              {!hasActivityData
                ? 'No activity data available. Log activities from your session details to see stats here.'
                : 'No activities found for the selected run type(s).'}
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
