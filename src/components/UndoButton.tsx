import { usePlan } from '../context/PlanContext';
import { canUndo } from '../services/undoManager';

/**
 * Floating undo button that appears in the bottom-right corner.
 * Dispatches UNDO action on click and shows the description of the
 * last undoable action as a tooltip.
 *
 * Validates: Requirements 11.1, 11.2, 11.5
 */
export function UndoButton() {
  const { state, dispatch } = usePlan();
  const undoStack = state.undoStack || { entries: [], maxSize: 10 };
  const isUndoAvailable = canUndo(undoStack);
  const lastEntry = undoStack.entries[undoStack.entries.length - 1];
  const tooltip = lastEntry ? lastEntry.description : 'Nothing to undo';

  const handleClick = () => {
    if (isUndoAvailable) {
      dispatch({ type: 'UNDO' });
    }
  };

  return (
    <button
      type="button"
      onClick={handleClick}
      disabled={!isUndoAvailable}
      aria-label={isUndoAvailable ? `Undo: ${lastEntry?.description}` : 'Undo (nothing to undo)'}
      title={tooltip}
      style={{
        position: 'fixed',
        bottom: '8.5rem',
        right: '1.5rem',
        width: '3rem',
        height: '3rem',
        borderRadius: '50%',
        border: 'none',
        backgroundColor: isUndoAvailable ? '#3b82f6' : '#9ca3af',
        color: '#ffffff',
        fontSize: '1.25rem',
        cursor: isUndoAvailable ? 'pointer' : 'not-allowed',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        boxShadow: '0 4px 12px rgba(0, 0, 0, 0.15)',
        transition: 'background-color 0.2s, opacity 0.2s',
        opacity: isUndoAvailable ? 1 : 0.6,
        zIndex: 1000,
      }}
    >
      ↩
    </button>
  );
}

export default UndoButton;
