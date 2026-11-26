import { WifiOff } from 'lucide-react';
import { useOnlineStatus } from '../../hooks/useOnlineStatus';

export function OfflineIndicator() {
  const isOnline = useOnlineStatus();

  if (isOnline) {
    return null;
  }

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-20 left-3 z-50 flex items-center gap-2 rounded-lg border border-amber-600/30 bg-amber-600 px-3 py-2 text-xs font-semibold text-white shadow-lg md:bottom-5 md:left-5"
    >
      <WifiOff className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
      <span>Offline Mode — Showing cached Vardaan Health data</span>
    </div>
  );
}
