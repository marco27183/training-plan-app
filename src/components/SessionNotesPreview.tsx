/**
 * SessionNotesPreview displays a truncated preview of session/activity notes
 * on calendar cards, with a notes icon indicator.
 *
 * - Shows nothing when notes are undefined or empty
 * - Displays notes icon and first 50 characters of notes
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
      <span className="session-notes-preview__icon" aria-hidden="true" style={{ display: 'inline-flex' }}>
        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/></svg>
      </span>
      <span className="session-notes-preview__text">
        {truncated}
      </span>
    </button>
  );
}
