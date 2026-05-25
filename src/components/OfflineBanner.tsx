import { usePlan } from '../context/PlanContext';
import { useOnlineStatus } from '../hooks/useOnlineStatus';

export function OfflineBanner() {
  const { state } = usePlan();
  const { storageWarning, storageError } = state;
  const isOnline = useOnlineStatus();

  if (!storageWarning && !storageError && isOnline) {
    return null;
  }

  return (
    <div role="status" aria-live="polite" className="offline-banner">
      {!isOnline && (
        <div className="offline-banner__offline">
          You are offline. All features remain available.
        </div>
      )}
      {storageError && (
        <div className="offline-banner__error">
          {storageError}
        </div>
      )}
      {storageWarning && (
        <div className="offline-banner__warning">
          {storageWarning}
        </div>
      )}
    </div>
  );
}
