import { useState } from 'react';
import { fitExportService } from '../services/fitExport';
import type { Session } from '../types/index';

interface ExportButtonProps {
  session: Session;
  /** Render a larger button variant for the detail view */
  variant?: 'card' | 'detail';
}

/**
 * Export button that triggers a FIT file download for compatible sessions.
 * Only renders when the session is exportable (running types with pace targets).
 * Displays an error toast on export failure.
 */
export function ExportButton({ session, variant = 'card' }: ExportButtonProps) {
  const [error, setError] = useState<string | null>(null);

  // Don't render if session is not exportable (swim, strength, etc.)
  if (!fitExportService.canExport(session)) {
    return null;
  }

  function handleExport(e: React.MouseEvent) {
    // Prevent event propagation so clicking export doesn't trigger card navigation
    e.stopPropagation();
    setError(null);

    try {
      fitExportService.downloadWorkout(session);
    } catch {
      setError('Export failed. Please try again.');
      // Auto-dismiss error after 4 seconds
      setTimeout(() => setError(null), 4000);
    }
  }

  const isCard = variant === 'card';

  return (
    <span className="export-button-wrapper" style={{ position: 'relative', display: 'inline-flex' }}>
      <button
        className={`export-button ${isCard ? 'export-button--card' : 'export-button--detail'}`}
        onClick={handleExport}
        type="button"
        aria-label={`Export ${session.title} as FIT file`}
        title="Export to Garmin FIT"
      >
        {isCard ? '⬇' : '⬇ Export FIT'}
      </button>
      {error && (
        <span
          className="export-button__toast"
          role="alert"
          aria-live="assertive"
        >
          {error}
        </span>
      )}
    </span>
  );
}
