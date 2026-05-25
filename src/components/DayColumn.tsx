import { useDroppable } from '@dnd-kit/core';
import type { Session } from '../types/index';
import { WorkoutCard } from './WorkoutCard';

interface DayColumnProps {
  date: string; // ISO date string (e.g., '2026-05-12')
  sessions: Session[];
}

const DAY_NAMES = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

function getDayName(dateStr: string): string {
  const date = new Date(dateStr + 'T00:00:00');
  // getDay() returns 0=Sun, 1=Mon, ..., 6=Sat (already Sunday-first)
  return DAY_NAMES[date.getDay()];
}

function getDayNumber(dateStr: string): number {
  const date = new Date(dateStr + 'T00:00:00');
  return date.getDate();
}

function isToday(dateStr: string): boolean {
  const today = new Date();
  const todayStr = today.toISOString().split('T')[0];
  return dateStr === todayStr;
}

export function DayColumn({ date, sessions }: DayColumnProps) {
  const { isOver, setNodeRef } = useDroppable({
    id: date,
  });

  const dayName = getDayName(date);
  const dayNumber = getDayNumber(date);
  const today = isToday(date);

  return (
    <div
      ref={setNodeRef}
      className={`day-column${today ? ' day-column--today' : ''}${isOver ? ' day-column--drop-target' : ''}`}
    >
      <div className="day-column__header">
        <span className="day-column__name">{dayName}</span>
        <span className={`day-column__number ${today ? 'day-column__number--today' : ''}`}>
          {dayNumber}
        </span>
      </div>
      <div className="day-column__sessions">
        {sessions.map((session) => (
          <WorkoutCard key={session.id} session={session} />
        ))}
      </div>
    </div>
  );
}
