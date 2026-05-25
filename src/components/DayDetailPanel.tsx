import { useRef } from 'react';
import type { Session } from '../types';
import { formatDayDetailDate, sortSessionsByType } from '../utils/calendarUtils';
import { WorkoutCard } from './WorkoutCard';

export interface DayDetailPanelProps {
  date: string; // ISO date
  sessions: Session[];
  isOpen: boolean;
  onClose: () => void;
  onToggleCompletion: (sessionId: string) => void;
}

const SWIPE_DISMISS_THRESHOLD = 80;

export function DayDetailPanel({
  date,
  sessions,
  isOpen,
  onClose,
  onToggleCompletion,
}: DayDetailPanelProps) {
  const touchStartY = useRef<number | null>(null);
  const touchDeltaY = useRef<number>(0);
  const panelRef = useRef<HTMLDivElement>(null);

  const sortedSessions = sortSessionsByType(sessions);
  const formattedDate = formatDayDetailDate(date);

  function handleTouchStart(e: React.TouchEvent) {
    touchStartY.current = e.touches[0].clientY;
    touchDeltaY.current = 0;
  }

  function handleTouchMove(e: React.TouchEvent) {
    if (touchStartY.current === null) return;
    const currentY = e.touches[0].clientY;
    touchDeltaY.current = currentY - touchStartY.current;

    // Apply visual feedback: only allow downward swipe (positive delta)
    if (touchDeltaY.current > 0 && panelRef.current) {
      panelRef.current.style.transform = `translateY(${touchDeltaY.current}px)`;
    }
  }

  function handleTouchEnd() {
    if (touchDeltaY.current >= SWIPE_DISMISS_THRESHOLD) {
      onClose();
    }

    // Reset transform
    if (panelRef.current) {
      panelRef.current.style.transform = '';
    }

    touchStartY.current = null;
    touchDeltaY.current = 0;
  }

  return (
    <div
      className={`day-detail-panel-overlay${isOpen ? ' day-detail-panel-overlay--open' : ''}`}
      onClick={onClose}
      aria-hidden={!isOpen}
    >
      <div
        ref={panelRef}
        className={`day-detail-panel${isOpen ? ' day-detail-panel--open' : ''}`}
        onClick={(e) => e.stopPropagation()}
        onTouchStart={handleTouchStart}
        onTouchMove={handleTouchMove}
        onTouchEnd={handleTouchEnd}
        role="dialog"
        aria-label={`Sessions for ${formattedDate}`}
        aria-modal="true"
      >
        <div className="day-detail-panel__handle" />
        <div className="day-detail-panel__header">
          <h2 className="day-detail-panel__date">{formattedDate}</h2>
          <button
            className="day-detail-panel__close"
            onClick={onClose}
            aria-label="Close panel"
            type="button"
          >
            ×
          </button>
        </div>
        <div className="day-detail-panel__content">
          {sortedSessions.length === 0 ? (
            <p className="day-detail-panel__empty">
              No sessions scheduled for this day.
            </p>
          ) : (
            <div className="day-detail-panel__sessions">
              {sortedSessions.map((session) => (
                <WorkoutCard key={session.id} session={session} />
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
