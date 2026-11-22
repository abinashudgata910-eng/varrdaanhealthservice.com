import {
  createContext,
  ReactNode,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';
import { APIProvider } from '@vis.gl/react-google-maps';

interface GoogleMapsConfigState {
  apiKey: string;
  loading: boolean;
  configured: boolean;
}

const GoogleMapsConfigContext = createContext<GoogleMapsConfigState>({
  apiKey: '',
  loading: true,
  configured: false,
});

function readViteMapsApiKey(): string {
  const raw = String(import.meta.env.VITE_GOOGLE_MAPS_API_KEY || '').trim();
  if (!raw || raw.startsWith('YOUR_') || raw.startsWith('MY_')) {
    return '';
  }
  return raw;
}

export function useGoogleMapsConfig(): GoogleMapsConfigState {
  return useContext(GoogleMapsConfigContext);
}

export function GoogleMapsProvider({ children }: { children: ReactNode }) {
  const initialKey = readViteMapsApiKey();
  const [apiKey, setApiKey] = useState<string>(initialKey);
  const [loading, setLoading] = useState<boolean>(!initialKey);

  useEffect(() => {
    if (initialKey) {
      return;
    }

    let cancelled = false;
    fetch('/api/maps/config')
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { configured?: boolean; apiKey?: string } | null) => {
        if (cancelled) return;
        const resolved = String(data?.apiKey || '').trim();
        if (resolved) {
          setApiKey(resolved);
        }
      })
      .catch(() => {
        // Non-blocking fallback when offline or unconfigured
      })
      .finally(() => {
        if (!cancelled) {
          setLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [initialKey]);

  const value = useMemo<GoogleMapsConfigState>(
    () => ({
      apiKey,
      loading,
      configured: Boolean(apiKey),
    }),
    [apiKey, loading]
  );

  return (
    <GoogleMapsConfigContext.Provider value={value}>
      {apiKey ? (
        <APIProvider
          apiKey={apiKey}
          language="en"
          region="IN"
          libraries={['places', 'marker']}
        >
          {children}
        </APIProvider>
      ) : (
        children
      )}
    </GoogleMapsConfigContext.Provider>
  );
}
