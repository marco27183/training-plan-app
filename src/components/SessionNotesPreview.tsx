/**
 * SessionNotesPreview displays a truncated preview of session/activity notes
 * on calendar cards, with a notes icon indicator.
 *
 * - Shows nothing when notes are undefined or empty
 * - Displays 📝 icon and first 50 characters of notes
 * - Appends "..." when notes exceed 50 characters
 * - Calls onShowFull callback on click (for showing full notes in detail panel)
 *
 * Requirements: 10.1, 10.2, 10.3
 */

export interface SessionNotesPreviewProps {
  notes: string | undefined;
  onShowFull?: () => void;
}

/**
 * Truncates a string to maxLength characters, appending "..." if truncated.
 */
export function truncateNotes(notes: string, maxLength: number = 50): string {
  if (notes.length <= maxLength) {
    return notes;
  }
  return notes.slice(0, maxLength) + '...';
}

export function SessionNotesPreview({ notes, onShowFull }: SessionNotesPreviewProps) {
  if (!notes || notes.length === 0) {
    return null;
  }

  const truncated = truncateNotes(notes);
  const isTruncated = notes.length > 50;

  const ariaLabel = isTruncated
    ? `Session notes preview: ${truncated} Click to view full notes.`
    : `Session notes: ${notes}`;

  return (
    <button
      className="session-notes-preview"
      type="button"
      onClick={onShowFull}
      aria-label={ariaLabel}
      style={{
        display: 'flex',
        alignItems: 'flex-start',
        gap: '4px',
        background: 'none',
        border: 'none',
        padding: '2px 0',
        cursor: onShowFull ? 'pointer' : 'default',
        textAlign: 'left',
        fontSize: '0.75rem',
        color: '#6b7280',
        width: '100%',
      }}
    >
      <span className="session-notes-preview__icon" aria-hidden="true">
        📝
      </span>
      <span className="session-notes-preview__text">
        {truncated}
      </span>
    </button>
  );
}
