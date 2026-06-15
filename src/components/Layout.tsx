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
  { path: '/', label: 'Dashboard', icon: 'dashboard' },
  { path: '/week', label: 'Plan', icon: 'calendar' },
  { path: '/stats', label: 'Stats', icon: 'chart' },
];

function NavIcon({ type }: { type: string }) {
  switch (type) {
    case 'dashboard':
      return (
        <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
          <rect x="3" y="3" width="7" height="7" rx="1.5"/>
          <rect x="14" y="3" width="7" height="7" rx="1.5"/>
          <rect x="3" y="14" width="7" height="7" rx="1.5"/>
          <rect x="14" y="14" width="7" height="7" rx="1.5"/>
        </svg>
      );
    case 'calendar':
      return (
        <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
          <rect x="3" y="4" width="18" height="18" rx="2"/>
          <line x1="16" y1="2" x2="16" y2="6"/>
          <line x1="8" y1="2" x2="8" y2="6"/>
          <line x1="3" y1="10" x2="21" y2="10"/>
        </svg>
      );
    case 'chart':
      return (
        <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
          <line x1="18" y1="20" x2="18" y2="10"/>
          <line x1="12" y1="20" x2="12" y2="4"/>
          <line x1="6" y1="20" x2="6" y2="14"/>
        </svg>
      );
    default:
      return null;
  }
}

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
              <NavIcon type={item.icon} />
            </span>
            <span className="bottom-nav__label">{item.label}</span>
          </NavLink>
        ))}
        <ThemeToggle />
      </nav>
    </div>
  );
}
