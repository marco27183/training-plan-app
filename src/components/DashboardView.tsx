import { useMemo } from 'react';
import { usePlan } from '../context/PlanContext';
import {
  getSessionsForDate,
  computeProgressSummary,
  getUpcomingDays,
} from '../utils/dashboardUtils';
import { calculateGoalLikelihood } from '../services/goalLikelihood';
import { TodaySection } from './TodaySection';
import { ProgressSummary } from './ProgressSummary';
import { UpcomingSection } from './UpcomingSection';
import { PhaseProgress } from './PhaseProgress';
import { GoalLikelihoodCard } from './GoalLikelihoodCard';
import { PlanSwitcher } from './PlanSwitcher';
import { CsvImport } from './CsvImport';
import { GarminImport } from './GarminImport';
import { VolumeChart } from './VolumeChart';
import { LoadIndicator } from './LoadIndicator';
import { MissedSessionAdvisor } from './MissedSessionAdvisor';
import { HealthInputPanel } from './HealthInputPanel';
import './Dashboard.css';

function getToday(): string {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function DashboardView() {
  const { state } = usePlan();
  const { plan, isLoading, plans } = state;
  const activities = state.activities || [];

  // Build a merged plan view that includes sessions from all visible plans
  // for the "today" and "upcoming" sections
  const mergedPlanForDisplay = useMemo(() => {
    if (!plan) return null;

    // Check if the active plan itself is visible
    const activePlanEntry = (plans || []).find((p) => p.plan.id === plan.id);
    const activePlanVisible = activePlanEntry?.isVisible ?? true;

    // Gather sessions from all visible plans (including active if visible)
    const visibleSessions = (plans || [])
      .filter((p) => p.isVisible && p.plan.id !== plan.id)
      .flatMap((p) => p.plan.weeks.flatMap((w) => w.sessions));

    // Build merged plan: include active plan sessions only if visible
    return {
      ...plan,
      weeks: plan.weeks.map((week) => ({
        ...week,
        sessions: [
          ...(activePlanVisible ? week.sessions : []),
          ...visibleSessions.filter(
            (s) => s.scheduledDate >= week.startDate && s.scheduledDate <= week.endDate
          ),
        ],
      })),
    };
  }, [plan, plans]);

  if (isLoading) {
    return (
      <div className="dashboard dashboard--loading" aria-busy="true">
        <div className="dashboard__spinner" aria-label="Loading your plan..." />
        <p className="dashboard__loading-text">Loading your plan...</p>
      </div>
    );
  }

  if (!plan) {
    return (
      <div className="dashboard dashboard--empty">
        <p className="dashboard__empty-text">
          No training plan found. Import a plan or generate one to get started.
        </p>
        <section className="dashboard__imports" aria-label="Data import">
          <div className="dashboard__import-buttons">
            <CsvImport />
          </div>
        </section>
      </div>
    );
  }

  const today = getToday();
  const displayPlan = mergedPlanForDisplay || plan;

  // Handle today outside plan range — but still show import options
  if (today < plan.startDate) {
    return (
      <div className="dashboard">
        <p className="dashboard__outside-text">
          Training hasn't started yet. Your plan begins on{' '}
          {new Date(plan.startDate + 'T00:00:00').toLocaleDateString('en-US', {
            month: 'long',
            day: 'numeric',
            year: 'numeric',
          })}
          .
        </p>
        <PhaseProgress plan={plan} today={today} />
        <PlanSwitcher />
        <section className="dashboard__imports" aria-label="Data import">
          <h2 className="dashboard__imports-title">Import Data</h2>
          <div className="dashboard__import-buttons">
            <CsvImport />
            <GarminImport />
          </div>
        </section>
      </div>
    );
  }

  if (today > plan.raceDate) {
    return (
      <div className="dashboard dashboard--outside-range">
        <p className="dashboard__outside-text">
          Training plan complete! Congratulations on finishing your plan.
        </p>
        <PlanSwitcher />
      </div>
    );
  }

  const todaySessions = getSessionsForDate(displayPlan, today);
  const progress = computeProgressSummary(plan, today); // Progress tracks active plan only
  const upcomingDays = getUpcomingDays(displayPlan, today, 3);
  const goalLikelihood = calculateGoalLikelihood(plan, activities, today);

  return (
    <div className="dashboard">
      {/* Injury mode status indicator */}
      {state.injuryMode?.isActive && (
        <div
          className="dashboard__injury-banner"
          role="alert"
          style={{
            padding: '12px 16px',
            backgroundColor: 'rgba(255, 59, 48, 0.06)',
            border: '1px solid rgba(255, 59, 48, 0.15)',
            borderRadius: '12px',
            color: '#ff3b30',
            fontWeight: 500,
            fontSize: '0.875rem',
            marginBottom: '12px',
            display: 'flex',
            alignItems: 'center',
            gap: '8px',
          }}
        >
          Training Paused — Injury Mode Active
          {state.injuryMode?.expectedReturnDate && (
            <span style={{ fontWeight: 400, fontSize: '0.8rem', marginLeft: 'auto', color: 'var(--text)' }}>
              Expected return: {state.injuryMode.expectedReturnDate}
            </span>
          )}
        </div>
      )}

      <TodaySection sessions={todaySessions} hasNoSessions={todaySessions.length === 0} />

      {/* Training intelligence section */}
      <section className="dashboard__intelligence" aria-label="Training intelligence">
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          <LoadIndicator />
        </div>
        <VolumeChart />
      </section>

      {/* Missed session reschedule advisor */}
      <MissedSessionAdvisor />

      <GoalLikelihoodCard likelihood={goalLikelihood} goalPace={plan.goalPace} />
      <PhaseProgress plan={plan} today={today} />
      <ProgressSummary {...progress} />
      <UpcomingSection days={upcomingDays} />

      {/* Health tracking */}
      <HealthInputPanel />

      <PlanSwitcher />

      <section className="dashboard__imports" aria-label="Data import">
        <h2 className="dashboard__imports-title">Import Data</h2>
        <div className="dashboard__import-buttons">
          <CsvImport />
          <GarminImport />
        </div>
      </section>
    </div>
  );
}
