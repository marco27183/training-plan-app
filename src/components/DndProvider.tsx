import React, { useState, useCallback } from 'react';
import {
  DndContext,
  DragOverlay,
  useSensor,
  useSensors,
  TouchSensor,
  PointerSensor,
  type DragStartEvent,
  type DragEndEvent,
  type DragCancelEvent,
} from '@dnd-kit/core';
import type { Session } from '../types/index';
import { usePlan } from '../context/PlanContext';
import { WorkoutCard } from './WorkoutCard';
import { SESSION_COLORS, getSessionColorCategory } from '../utils/calendarUtils';

interface DndProviderProps {
  children: React.ReactNode;
  validateDrop?: (targetDate: string) => boolean;
}

/**
 * Compact overlay for month view drag: renders a colored dot + type label.
 */
function CompactSessionOverlay({ session }: { session: Session }) {
  const colorCategory = getSessionColorCategory(session.type);
  const color = SESSION_COLORS[colorCategory];

  return (
    <span
      className="compact-session-overlay"
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: '6px',
        padding: '4px 8px',
        borderRadius: '12px',
        backgroundColor: '#fff',
        boxShadow: '0 2px 8px rgba(0,0,0,0.2)',
        fontSize: '12px',
        fontWeight: 500,
        whiteSpace: 'nowrap',
        pointerEvents: 'none',
      }}
    >
      <span
        style={{
          display: 'inline-block',
          width: '10px',
          height: '10px',
          borderRadius: '50%',
          backgroundColor: color,
          flexShrink: 0,
        }}
      />
      <span style={{ color: '#333', textTransform: 'capitalize' }}>
        {colorCategory}
      </span>
    </span>
  );
}

export function DndProvider({ children, validateDrop }: DndProviderProps) {
  const { state, dispatch } = usePlan();
  const [activeSession, setActiveSession] = useState<Session | null>(null);

  // Configure sensors
  const touchSensor = useSensor(TouchSensor, {
    activationConstraint: {
      delay: 500,
      tolerance: 5,
    },
  });

  const pointerSensor = useSensor(PointerSensor, {
    activationConstraint: {
      distance: 10,
    },
  });

  const sensors = useSensors(pointerSensor, touchSensor);

  // Find session by ID across all visible plans
  const findSession = useCallback(
    (sessionId: string): Session | null => {
      if (!state.plan) return null;
      // Search active plan first
      for (const week of state.plan.weeks) {
        const session = week.sessions.find((s) => s.id === sessionId);
        if (session) return session;
      }
      // Search other visible plans
      for (const entry of (state.plans || [])) {
        if (!entry.isVisible || entry.plan.id === state.plan.id) continue;
        for (const week of entry.plan.weeks) {
          const session = week.sessions.find((s) => s.id === sessionId);
          if (session) return session;
        }
      }
      return null;
    },
    [state.plan, state.plans]
  );

  function handleDragStart(event: DragStartEvent) {
    const { active } = event;
    const session = findSession(active.id as string);
    setActiveSession(session);
  }

  function handleDragEnd(event: DragEndEvent) {
    const { active, over } = event;

    if (over && active.id !== over.id) {
      // The over.id is the ISO date string of the target DayColumn
      const targetDate = over.id as string;

      // Validate drop target if a validator is provided
      if (validateDrop && !validateDrop(targetDate)) {
        setActiveSession(null);
        return;
      }

      dispatch({
        type: 'MOVE_SESSION',
        sessionId: active.id as string,
        newDate: targetDate,
      });
    }

    // Clear active session
    setActiveSession(null);
  }

  function handleDragCancel(_event: DragCancelEvent) {
    // Clear active session without modifying state
    setActiveSession(null);
  }

  return (
    <DndContext
      sensors={sensors}
      onDragStart={handleDragStart}
      onDragEnd={handleDragEnd}
      onDragCancel={handleDragCancel}
    >
      {children}
      <DragOverlay dropAnimation={null}>
        {activeSession ? (
          validateDrop ? (
            <CompactSessionOverlay session={activeSession} />
          ) : (
            <WorkoutCard session={activeSession} />
          )
        ) : null}
      </DragOverlay>
    </DndContext>
  );
}
