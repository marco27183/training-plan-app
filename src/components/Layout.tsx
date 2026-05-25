import { useCallback } from 'react';
import { Outlet, NavLink, useLocation } from 'react-router-dom';
import { OfflineBanner } from './OfflineBanner';
import { ViewToggle } from './ViewToggle';
import { UndoButton } from './UndoButton';
import { CalendarExportButton } from './CalendarExportButton';
import { ThemeToggle } from './ThemeToggle';
import { usePlan } from '../context/PlanContext';
import './Dashboard.css';

const NAV_ITEMS = [
  { path: '/', label: 'Dashboard', icon: '🏠' },
  { path: '/week', label: 'Plan', icon: '📅' },
  { path: '/stats', label: 'Stats', icon: '📊' },
];

/**
 * Compute the week number (Sunday-based) that contains the given date.
 * Returns 1-based week number relative to the plan start.
 */
function getWeekNumberForDate(date: string, planStartDate: string, weeks: { weekNumber: number; startDate: string; endDate: string }[]): number {
  for (const week of weeks) {
    if (date >= week.startDate && date <= week.endDate) {
      return week.weekNumber;
    }
  }
  // Fallback: return the first week
  return weeks.length > 0 ? weeks[0].weekNumber : 1;
}

export function Layout() {
  const { state, dispatch } = usePlan();
  const location = useLocation();

  // Only show ViewToggle on the /week (plan) route
  const showViewToggle = location.pathname === '/week';

  const handleViewToggle = useCallback(
    (view: 'month' | 'week') => {
      if (view === state.viewMode) return;

      dispatch({ type: 'SET_VIEW_MODE', mode: view });

      if (view === 'week' && state.plan) {
        // Switching month → week: navigate to the week containing selectedDay
        // or the first day of the current month if no day is selected
        const targetDate = state.selectedDay
          ?? `${state.currentMonth.year}-${String(state.currentMonth.month + 1).padStart(2, '0')}-01`;
        const weekNumber = getWeekNumberForDate(targetDate, state.plan.startDate, state.plan.weeks);
        dispatch({ type: 'SET_CURRENT_WEEK', weekNumber });
      } else if (view === 'month' && state.plan) {
        // Switching week → month: display the month containing the current week's start date
        const currentWeek = state.plan.weeks.find((w) => w.weekNumber === state.currentWeekNumber);
        if (currentWeek) {
          const weekStart = new Date(currentWeek.startDate + 'T00:00:00');
          dispatch({
            type: 'SET_CURRENT_MONTH',
            year: weekStart.getFullYear(),
            month: weekStart.getMonth(),
          });
        }
      }
    },
    [state.viewMode, state.selectedDay, state.currentMonth, state.currentWeekNumber, state.plan, dispatch]
  );

  return (
    <div className="layout">
      <OfflineBanner />
      {showViewToggle && (
        <header className="layout__header">
          <ViewToggle currentView={state.viewMode} onToggle={handleViewToggle} />
          <CalendarExportButton />
        </header>
      )}
      <main className="layout__content">
        <Outlet />
      </main>
      <UndoButton />
      <nav className="bottom-nav" aria-label="Main navigation">
        {NAV_ITEMS.map((item) => (
          <NavLink
            key={item.path}
            to={item.path}
            end={item.path === '/'}
            className={({ isActive }) =>
              `bottom-nav__item${isActive ? ' bottom-nav__item--active' : ''}`
            }
            aria-label={item.label}
          >
            <span className="bottom-nav__icon" aria-hidden="true">
              {item.icon}
            </span>
            <span className="bottom-nav__label">{item.label}</span>
          </NavLink>
        ))}
        <ThemeToggle />
      </nav>
    </div>
  );
}
