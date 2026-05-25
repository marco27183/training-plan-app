import { useDraggable } from '@dnd-kit/core';
import type { Session } from '../types';
import { SESSION_COLORS, getSessionColorCategory } from '../utils/calendarUtils';

export interface SessionIndicatorProps {
  session: Session;
  isDragging?: boolean;
}

export function SessionIndicator({ session, isDragging }: SessionIndicatorProps) {
  const { attributes, listeners, setNodeRef, isDragging: isLocalDragging } = useDraggable({
    id: session.id,
  });

  const colorCategory = getSessionColorCategory(session.type);
  const color = SESSION_COLORS[colorCategory];
  const dragging = isDragging || isLocalDragging;

  return (
    <span
      ref={setNodeRef}
      {...listeners}
      {...attributes}
      className="session-indicator"
      style={{
        display: 'inline-block',
        width: '8px',
        height: '8px',
        borderRadius: '50%',
        backgroundColor: color,
        opacity: dragging ? 0.3 : session.isCompleted ? 0.5 : 1,
        position: 'relative',
        cursor: 'grab',
        flexShrink: 0,
      }}
      aria-label={`${colorCategory} session${session.isCompleted ? ' (completed)' : ''}`}
    >
      {session.isCompleted && !dragging && (
        <span
          style={{
            position: 'absolute',
            top: '-2px',
            left: '1px',
            fontSize: '8px',
            lineHeight: 1,
            color: '#fff',
            fontWeight: 'bold',
            pointerEvents: 'none',
          }}
          aria-hidden="true"
        >
          ✓
        </span>
      )}
    </span>
  );
}
