import { useDroppable } from '@dnd-kit/core';
import type { Session } from '../types';
import { SessionIndicator } from './SessionIndicator';

export interface DayCellProps {
  date: string; // ISO date
  dayNumber: number;
  isCurrentMonth: boolean;
  isToday: boolean;
  isWithinPlan: boolean;
  isSelected: boolean;
  sessions: Session[];
  phaseColor?: string;
  onTap: (date: string) => void;
}

const MAX_VISIBLE_INDICATORS = 3;

export function DayCell({
  date,
  dayNumber,
  isCurrentMonth,
  isToday,
  isWithinPlan,
  isSelected,
  sessions,
  phaseColor,
  onTap,
}: DayCellProps) {
  const { isOver, setNodeRef } = useDroppable({
    id: date,
    disabled: !isWithinPlan,
  });

  const visibleSessions = sessions.slice(0, MAX_VISIBLE_INDICATORS);
  const overflowCount = sessions.length - MAX_VISIBLE_INDICATORS;

  const classNames = [
    'day-cell',
    isCurrentMonth ? 'day-cell--current-month' : 'day-cell--adjacent-month',
    isToday ? 'day-cell--today' : '',
    isWithinPlan ? 'day-cell--within-plan' : 'day-cell--outside-plan',
    isSelected ? 'day-cell--selected' : '',
    isOver && isWithinPlan ? 'day-cell--drop-over' : '',
  ]
    .filter(Boolean)
    .join(' ');

  function handleClick() {
    onTap(date);
  }

  return (
    <button
      ref={setNodeRef}
      type="button"
      className={classNames}
      onClick={handleClick}
      aria-label={`${date}${isToday ? ', today' : ''}${sessions.length > 0 ? `, ${sessions.length} session${sessions.length > 1 ? 's' : ''}` : ''}`}
      aria-pressed={isSelected}
      style={{
        minWidth: '44px',
        minHeight: '44px',
        borderLeft: phaseColor && isCurrentMonth && isWithinPlan
          ? `3px solid ${phaseColor}`
          : undefined,
      }}
    >
      <span className="day-cell__number">{dayNumber}</span>
      {sessions.length > 0 && (
        <span className="day-cell__indicators">
          {visibleSessions.map((session) => (
            <SessionIndicator key={session.id} session={session} />
          ))}
          {overflowCount > 0 && (
            <span className="day-cell__overflow">+{overflowCount}</span>
          )}
        </span>
      )}
    </button>
  );
}
