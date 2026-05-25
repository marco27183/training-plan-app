import { useMemo, useState } from 'react';
import {
  ComposedChart,
  Line,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  Legend,
  CartesianGrid,
} from 'recharts';
import { usePlan } from '../context/PlanContext';
import type { PlanEntry } from '../types/index';

const PLAN_COLORS = ['#6366f1', '#f59e0b', '#ec4899', '#14b8a6', '#8b5cf6', '#f97316'];

function getSundayOfWeek(dateStr: string): string {
  const date = new Date(dateStr + 'T00:00:00');
  date.setDate(date.getDate() - date.getDay());
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function getSaturdayOfWeek(dateStr: string): string {
  const date = new Date(dateStr + 'T00:00:00');
  date.setDate(date.getDate() + (6 - date.getDay()));
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function formatShortDate(dateStr: string): string {
  const d = new Date(dateStr + 'T00:00:00');
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

interface MileageTooltipProps {
  active?: boolean;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  payload?: any[];
}

function MileageTooltip({ active, payload }: MileageTooltipProps) {
  if (!active || !payload || payload.length === 0) return null;

  const point = payload[0]?.payload;
  if (!point) return null;

  return (
    <div
      style={{
        background: 'var(--bg, #fff)',
        border: '1px solid var(--border, #ccc)',
        borderRadius: '6px',
        padding: '8px 12px',
        fontSize: '13px',
        boxShadow: '0 2px 8px rgba(0,0,0,0.15)',
      }}
    >
      <p style={{ margin: 0, fontWeight: 600, fontSize: '12px' }}>
        Week {point.weekNumber} ({formatShortDate(point.startDate)} – {formatShortDate(point.endDate)})
      </p>
      {payload.map((entry: { name: string; value: number | null; color: string }, i: number) => (
        entry.value != null ? (
          <p key={i} style={{ margin: '3px 0 0', color: entry.color }}>
            {entry.name}: {entry.value.toFixed(1)} km
          </p>
        ) : null
      ))}
    </div>
  );
}

export function WeeklyMileageChart() {
  const { state } = usePlan();
  const { plan, activities, plans } = state;

  // Track which plans are toggled on in this chart
  const [enabledPlanIds, setEnabledPlanIds] = useState<Set<string>>(() => {
    const ids = new Set<string>();
    if (plan) ids.add(plan.id);
    return ids;
  });

  // All available plans — only show visible running plans
  const availablePlans: PlanEntry[] = useMemo(() => {
    return (plans || []).filter((p) => p.isVisible && p.category === 'running');
  }, [plans]);

  // Ensure active plan is always in the enabled set
  useMemo(() => {
    if (plan && !enabledPlanIds.has(plan.id)) {
      setEnabledPlanIds((prev) => new Set([...prev, plan.id]));
    }
  }, [plan]);

  const togglePlan = (planId: string) => {
    setEnabledPlanIds((prev) => {
      const next = new Set(prev);
      if (next.has(planId)) {
        next.delete(planId);
      } else {
        next.add(planId);
      }
      return next;
    });
  };

  // Build merged data: one row per week, with columns for each enabled plan
  const { chartData, planKeys, maxKm } = useMemo(() => {
    if (!plan) return { chartData: [], planKeys: [], maxKm: 1 };

    const today = new Date().toISOString().split('T')[0];
    const allActivities = activities || [];
    const enabledEntries = availablePlans.filter((p) => enabledPlanIds.has(p.plan.id));

    // Use the active plan's weeks as the x-axis reference
    const activePlan = plan;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const data: any[] = activePlan.weeks.map((week) => {
      const startDate = getSundayOfWeek(week.startDate);
      const endDate = getSaturdayOfWeek(week.startDate);
      const hasStarted = startDate <= today;

      // Compute actual km: only count activities linked to the active plan
      const activePlanSessionIds = new Set(
        activePlan.weeks.flatMap((w) => w.sessions.map((s) => s.id))
      );
      const actualKm = hasStarted
        ? allActivities
            .filter((a) => {
              if (a.recordedDate < startDate || a.recordedDate > endDate) return false;
              if (a.planId) return a.planId === activePlan.id;
              return activePlanSessionIds.has(a.sessionId);
            })
            .reduce((sum, a) => sum + a.actualDistanceKm, 0)
        : null;

      const row: Record<string, unknown> = {
        weekLabel: `Wk ${week.weekNumber}`,
        weekNumber: week.weekNumber,
        startDate,
        endDate,
        actualKm,
      };

      // Add planned km for each enabled plan
      for (const entry of enabledEntries) {
        const matchingWeek = entry.plan.weeks.find((w) => w.weekNumber === week.weekNumber);
        row[`planned_${entry.plan.id}`] = matchingWeek?.targetVolumeKm ?? 0;
      }

      return row;
    });

    const keys = enabledEntries.map((e) => ({
      id: e.plan.id,
      dataKey: `planned_${e.plan.id}`,
      label: e.label,
      color: PLAN_COLORS[availablePlans.indexOf(e) % PLAN_COLORS.length],
    }));

    let max = 1;
    for (const row of data) {
      for (const key of keys) {
        const v = row[key.dataKey] as number;
        if (v > max) max = v;
      }
      const actual = row.actualKm as number | null;
      if (actual != null && actual > max) max = actual;
    }

    return { chartData: data, planKeys: keys, maxKm: max };
  }, [plan, activities, availablePlans, enabledPlanIds]);

  if (!plan || chartData.length === 0) {
    return null;
  }

  return (
    <section className="weekly-mileage-chart" aria-label="Weekly mileage plan vs actual">
      <h3 className="weekly-mileage-chart__title">Weekly Mileage (km)</h3>
      <p className="weekly-mileage-chart__subtitle">
        Planned volume per week until race day. Actual km shown once available.
      </p>

      {/* Plan toggles */}
      {availablePlans.length > 1 && (
        <div className="weekly-mileage-chart__toggles">
          {availablePlans.map((entry, i) => {
            const color = PLAN_COLORS[i % PLAN_COLORS.length];
            const isEnabled = enabledPlanIds.has(entry.plan.id);
            return (
              <button
                key={entry.plan.id}
                className={`weekly-mileage-chart__toggle${isEnabled ? ' weekly-mileage-chart__toggle--active' : ''}`}
                style={{
                  borderColor: isEnabled ? color : undefined,
                  color: isEnabled ? color : undefined,
                }}
                onClick={() => togglePlan(entry.plan.id)}
                type="button"
              >
                <span
                  className="weekly-mileage-chart__toggle-dot"
                  style={{ backgroundColor: isEnabled ? color : 'var(--border)' }}
                />
                {entry.label}
              </button>
            );
          })}
        </div>
      )}

      <div className="weekly-mileage-chart__container">
        <ResponsiveContainer width="100%" height={300}>
          <ComposedChart
            data={chartData}
            margin={{ top: 10, right: 10, bottom: 30, left: 0 }}
          >
            <CartesianGrid strokeDasharray="3 3" stroke="var(--border, #e5e7eb)" />
            <XAxis
              dataKey="weekLabel"
              tick={{ fontSize: 10 }}
              tickLine={false}
              axisLine={{ stroke: 'var(--color-border, #ccc)' }}
              interval="preserveStartEnd"
            />
            <YAxis
              tick={{ fontSize: 10 }}
              tickLine={false}
              axisLine={{ stroke: 'var(--color-border, #ccc)' }}
              domain={[0, Math.ceil(maxKm * 1.1)]}
              unit=" km"
              width={40}
            />
            <Tooltip content={<MileageTooltip />} />
            <Legend wrapperStyle={{ fontSize: '12px', paddingTop: '8px' }} />

            {/* Planned km lines for each enabled plan */}
            {planKeys.map((pk) => (
              <Line
                key={pk.dataKey}
                type="monotone"
                dataKey={pk.dataKey}
                name={pk.label}
                stroke={pk.color}
                strokeWidth={2}
                dot={{ r: 3, fill: pk.color, stroke: '#fff', strokeWidth: 1 }}
                activeDot={{ r: 5 }}
                connectNulls
              />
            ))}

            {/* Actual km as bars */}
            <Bar
              dataKey="actualKm"
              name="Actual"
              fill="#10b981"
              fillOpacity={0.7}
              radius={[3, 3, 0, 0]}
              barSize={16}
            />
          </ComposedChart>
        </ResponsiveContainer>
      </div>
    </section>
  );
}
