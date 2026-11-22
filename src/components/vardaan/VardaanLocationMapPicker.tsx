/// <reference types="google.maps" />
import { FormEvent, useCallback, useEffect, useRef, useState } from 'react';
import {
  AdvancedMarker,
  APILoadingStatus,
  InfoWindow,
  Map as GoogleMap,
  MapMouseEvent,
  Pin,
  useAdvancedMarkerRef,
  useApiIsLoaded,
  useApiLoadingStatus,
  useMap,
  useMapsLibrary,
} from '@vis.gl/react-google-maps';
import {
  ArrowRight,
  ExternalLink,
  Loader2,
  LocateFixed,
  MapPin,
  Search,
} from 'lucide-react';
import {
  buildGoogleMapsPinUrl,
  DEFAULT_MAP_CENTER,
  dispatchMapsQuotaExceeded,
  extractIndianPincodeFromAddressComponents,
  isQuotaErrorLike,
  isValidCoordinatePair,
  LatLngPoint,
  SelectedMapLocation,
} from '../../utils/mapsHelpers';
import { useGoogleMapsConfig } from './GoogleMapsContext';

interface VardaanLocationMapPickerProps {
  /** Pre-selected location (e.g., carried from Home page to Booking form) */
  initialLocation?: SelectedMapLocation | null;
  /** Called whenever a user selects a Places suggestion, clicks the map, or uses GPS */
  onLocationSelect?: (location: SelectedMapLocation) => void;
  /** Optional CTA button rendered below the map (e.g., "Book 1-Hour Care at This Pin") */
  actionLabel?: string;
  onActionClick?: (location: SelectedMapLocation) => void;
  /** Compact height option when embedded inside the booking form */
  compact?: boolean;
}

interface ReverseGeocodeApiResponse {
  ok: boolean;
  formattedAddress?: string;
  pincode?: string;
  placeName?: string;
  quotaExceeded?: boolean;
  error?: string;
}

function MapCameraSync({
  target,
  zoom,
}: {
  target: LatLngPoint | null;
  zoom: number;
}) {
  const map = useMap();

  useEffect(() => {
    if (!map || !target) return;
    map.panTo(target);
    map.setZoom(zoom);
  }, [map, target, zoom]);

  return null;
}

function InteractiveMapCanvas({
  initialLocation,
  onLocationSelect,
  actionLabel,
  onActionClick,
  compact,
}: VardaanLocationMapPickerProps) {
  const isLoaded = useApiIsLoaded();
  const loadingStatus = useApiLoadingStatus();
  const placesLib = useMapsLibrary('places');

  const [pinPos, setPinPos] = useState<LatLngPoint | null>(() =>
    initialLocation && isValidCoordinatePair(initialLocation.lat, initialLocation.lng)
      ? { lat: initialLocation.lat, lng: initialLocation.lng }
      : null
  );
  const [selectedLocation, setSelectedLocation] = useState<SelectedMapLocation | null>(
    initialLocation || null
  );
  const [cameraTarget, setCameraTarget] = useState<LatLngPoint | null>(() =>
    initialLocation && isValidCoordinatePair(initialLocation.lat, initialLocation.lng)
      ? { lat: initialLocation.lat, lng: initialLocation.lng }
      : null
  );
  const [cameraZoom, setCameraZoom] = useState<number>(initialLocation ? 15 : 12);

  const [queryText, setQueryText] = useState<string>('');
  const [suggestions, setSuggestions] = useState<
    google.maps.places.AutocompleteSuggestion[]
  >([]);
  const [searching, setSearching] = useState(false);
  const [resolvingAddress, setResolvingAddress] = useState(false);
  const [locatingGps, setLocatingGps] = useState(false);
  const [feedback, setFeedback] = useState<string>('');
  const [infoOpen, setInfoOpen] = useState<boolean>(Boolean(initialLocation));

  const sessionTokenRef =
    useRef<google.maps.places.AutocompleteSessionToken | null>(null);
  const suppressSearchRef = useRef<boolean>(false);
  const [markerRef, marker] = useAdvancedMarkerRef();

  // Trigger Tier 2 quota notification if APIProvider hits AUTH_FAILURE
  useEffect(() => {
    if (loadingStatus === APILoadingStatus.AUTH_FAILURE) {
      dispatchMapsQuotaExceeded();
    }
  }, [loadingStatus]);

  // Modern Places API (New) Autocomplete with session token reuse
  useEffect(() => {
    if (!placesLib) return;
    if (suppressSearchRef.current) {
      suppressSearchRef.current = false;
      setSuggestions([]);
      setSearching(false);
      return;
    }
    const trimmed = queryText.trim();
    if (trimmed.length < 3) {
      setSuggestions([]);
      setSearching(false);
      return;
    }

    let cancelled = false;
    const timer = window.setTimeout(async () => {
      try {
        const { AutocompleteSessionToken, AutocompleteSuggestion } = placesLib;
        if (!sessionTokenRef.current) {
          sessionTokenRef.current = new AutocompleteSessionToken();
        }
        setSearching(true);
        const res = await AutocompleteSuggestion.fetchAutocompleteSuggestions({
          input: trimmed,
          sessionToken: sessionTokenRef.current,
          includedRegionCodes: ['in'],
        });
        if (!cancelled) {
          setSuggestions(res.suggestions || []);
        }
      } catch (err) {
        if (isQuotaErrorLike(err)) {
          dispatchMapsQuotaExceeded();
        }
        if (!cancelled) {
          setSuggestions([]);
        }
      } finally {
        if (!cancelled) {
          setSearching(false);
        }
      }
    }, 240);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [placesLib, queryText]);

  const applyResolvedLocation = useCallback(
    (loc: SelectedMapLocation, zoom = 16) => {
      setPinPos({ lat: loc.lat, lng: loc.lng });
      setSelectedLocation(loc);
      setCameraTarget({ lat: loc.lat, lng: loc.lng });
      setCameraZoom(zoom);
      setInfoOpen(true);
      setFeedback('');
      onLocationSelect?.(loc);
    },
    [onLocationSelect]
  );

  // Reverse geocode via server-side Geocoding REST proxy (avoids legacy JS Geocoder & CF1 CORS)
  const reverseGeocodeCoordinates = useCallback(
    async (lat: number, lng: number, zoom = 16) => {
      setPinPos({ lat, lng });
      setCameraTarget({ lat, lng });
      setCameraZoom(zoom);
      setResolvingAddress(true);
      setFeedback('');

      try {
        const res = await fetch(
          `/api/maps/reverse-geocode?lat=${encodeURIComponent(lat.toFixed(6))}&lng=${encodeURIComponent(lng.toFixed(6))}`
        );
        const data = (await res.json().catch(() => null)) as
          | ReverseGeocodeApiResponse
          | null;

        if (res.status === 429 || data?.quotaExceeded) {
          dispatchMapsQuotaExceeded();
          setFeedback(
            'Unable to auto-fill street address right now. You can still type your address manually below.'
          );
          return;
        }

        if (res.ok && data?.ok && data.formattedAddress) {
          applyResolvedLocation(
            {
              lat,
              lng,
              formattedAddress: data.formattedAddress,
              pincode: data.pincode || '',
              placeName: data.placeName || undefined,
            },
            zoom
          );
        } else {
          const fallbackLoc: SelectedMapLocation = {
            lat,
            lng,
            formattedAddress: `Pinned location (${lat.toFixed(5)}, ${lng.toFixed(5)})`,
            pincode: '',
          };
          setSelectedLocation(fallbackLoc);
          setInfoOpen(true);
          setFeedback(
            data?.error ||
              'Pin dropped on map. Please verify your house/flat number and PIN code.'
          );
          onLocationSelect?.(fallbackLoc);
        }
      } catch (err) {
        if (isQuotaErrorLike(err)) {
          dispatchMapsQuotaExceeded();
        }
        setFeedback(
          'Pin dropped on map. Please confirm your street address and 6-digit PIN code.'
        );
      } finally {
        setResolvingAddress(false);
      }
    },
    [applyResolvedLocation, onLocationSelect]
  );

  const handleSelectSuggestion = useCallback(
    async (suggestion: google.maps.places.AutocompleteSuggestion) => {
      if (!placesLib || !suggestion.placePrediction) return;

      setResolvingAddress(true);
      setSuggestions([]);
      setFeedback('');

      try {
        const place = suggestion.placePrediction.toPlace();
        await place.fetchFields({
          fields: [
            'displayName',
            'formattedAddress',
            'location',
            'addressComponents',
          ],
        });

        // Reset session token after place details fetch to follow Places billing best practice
        sessionTokenRef.current = null;

        const location = place.location;
        if (!location) {
          setFeedback('Could not resolve coordinates for that place. Try another landmark.');
          return;
        }

        const lat = location.lat();
        const lng = location.lng();
        const formattedAddress =
          place.formattedAddress ||
          suggestion.placePrediction.text?.text ||
          '';
        let pincode = extractIndianPincodeFromAddressComponents(
          place.addressComponents,
          formattedAddress
        );

        // If a broad locality in India lacks postal_code on the Place object, enrich PIN via server proxy
        if (!pincode && isValidCoordinatePair(lat, lng)) {
          try {
            const pinRes = await fetch(
              `/api/maps/reverse-geocode?lat=${encodeURIComponent(lat.toFixed(6))}&lng=${encodeURIComponent(lng.toFixed(6))}`
            );
            const pinData = (await pinRes.json().catch(() => null)) as
              | ReverseGeocodeApiResponse
              | null;
            if (pinRes.status === 429 || pinData?.quotaExceeded) {
              dispatchMapsQuotaExceeded();
            } else if (pinRes.ok && pinData?.ok && pinData.pincode) {
              pincode = pinData.pincode;
            }
          } catch {
            // Non-blocking PIN enrichment
          }
        }

        suppressSearchRef.current = true;
        setSuggestions([]);
        setQueryText(formattedAddress);
        applyResolvedLocation(
          {
            lat,
            lng,
            formattedAddress,
            pincode,
            placeName: place.displayName || undefined,
          },
          16
        );
      } catch (err) {
        if (isQuotaErrorLike(err)) {
          dispatchMapsQuotaExceeded();
        }
        setFeedback('Unable to load place details. Please try again or click directly on the map.');
      } finally {
        setResolvingAddress(false);
      }
    },
    [placesLib, applyResolvedLocation]
  );

  const handleMapClick = useCallback(
    (event: MapMouseEvent) => {
      const latLng = event.detail.latLng;
      if (!latLng || !isValidCoordinatePair(latLng.lat, latLng.lng)) return;
      void reverseGeocodeCoordinates(latLng.lat, latLng.lng, 16);
    },
    [reverseGeocodeCoordinates]
  );

  // Explicit, revocable opt-in browser geolocation (only runs when user clicks the button)
  const handleUseCurrentLocation = useCallback(() => {
    if (!navigator.geolocation) {
      setFeedback('Location detection is not supported by this browser. Search or click the map instead.');
      return;
    }

    setLocatingGps(true);
    setFeedback('');

    navigator.geolocation.getCurrentPosition(
      (position) => {
        setLocatingGps(false);
        const { latitude, longitude } = position.coords;
        if (isValidCoordinatePair(latitude, longitude)) {
          void reverseGeocodeCoordinates(latitude, longitude, 16);
        }
      },
      (geoErr) => {
        setLocatingGps(false);
        if (geoErr.code === geoErr.PERMISSION_DENIED) {
          setFeedback(
            'Location access was declined. Search your area above or click directly on the map.'
          );
        } else {
          setFeedback(
            'Could not detect current GPS position. Search your locality or tap the map.'
          );
        }
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 30000 }
    );
  }, [reverseGeocodeCoordinates]);

  const handleSearchInput = (e: FormEvent<HTMLInputElement>) => {
    setQueryText((e.target as HTMLInputElement).value);
  };

  return (
    <div className="space-y-3">
      {/* Search Bar + Opt-in Use My Location Button */}
      <div className="flex flex-col gap-2.5 sm:flex-row">
        <div className="relative flex-1">
          <Search
            className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400"
            aria-hidden="true"
          />
          <input
            type="text"
            value={queryText}
            onInput={handleSearchInput}
            placeholder="Search street, locality, hospital, or landmark in India..."
            aria-label="Search doorstep address on Google Maps"
            autoComplete="off"
            className="min-h-[44px] w-full rounded-lg border border-slate-200 bg-white pr-9 pl-10 text-sm text-slate-950 placeholder:text-slate-400 focus:border-[#0F766E] focus:outline-none"
          />
          {(searching || resolvingAddress) && (
            <Loader2
              className="absolute top-1/2 right-3 h-4 w-4 -translate-y-1/2 animate-spin text-[#0F766E]"
              aria-hidden="true"
            />
          )}

          {suggestions.length > 0 && (
            <ul
              role="listbox"
              aria-label="Address suggestions"
              className="absolute right-0 left-0 z-30 mt-1.5 max-h-60 overflow-y-auto rounded-xl border border-slate-200 bg-white py-1 shadow-lg"
            >
              {suggestions.map((item, idx) => {
                const label = item.placePrediction?.text?.text || '';
                if (!label) return null;
                return (
                  <li key={item.placePrediction?.placeId || idx}>
                    <button
                      type="button"
                      onClick={() => void handleSelectSuggestion(item)}
                      className="flex w-full items-start gap-2.5 px-3.5 py-2.5 text-left text-sm text-slate-800 hover:bg-teal-50/70 hover:text-slate-950 cursor-pointer"
                    >
                      <MapPin
                        className="mt-0.5 h-4 w-4 shrink-0 text-[#0F766E]"
                        aria-hidden="true"
                      />
                      <span className="leading-snug">{label}</span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        <button
          type="button"
          onClick={handleUseCurrentLocation}
          disabled={locatingGps}
          className="inline-flex min-h-[44px] shrink-0 items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-800 transition-colors hover:border-[#0F766E] hover:text-[#0F766E] disabled:opacity-60 cursor-pointer whitespace-nowrap"
        >
          {locatingGps ? (
            <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
          ) : (
            <LocateFixed className="h-4 w-4 text-[#0F766E]" aria-hidden="true" />
          )}
          <span>{locatingGps ? 'Locating...' : 'Use My Location'}</span>
        </button>
      </div>

      {/* Explicit-Height Map Canvas Container (CF2 compliance — never collapses to 0x0) */}
      <div
        className={`relative w-full overflow-hidden rounded-xl border border-slate-200 bg-slate-100 ${
          compact ? 'h-[280px] sm:h-[320px]' : 'h-[340px] sm:h-[380px]'
        }`}
      >
        {loadingStatus === APILoadingStatus.FAILED ||
        loadingStatus === APILoadingStatus.AUTH_FAILURE ? (
          <div className="flex h-full flex-col items-center justify-center p-6 text-center">
            <MapPin className="h-7 w-7 text-slate-400" aria-hidden="true" />
            <p className="mt-2 text-sm font-semibold text-slate-800">
              Interactive map temporarily unavailable
            </p>
            <p className="mt-1 max-w-sm text-xs text-slate-600">
              You can still type your complete home address and 6-digit PIN code directly to
              request 1-hour home healthcare.
            </p>
          </div>
        ) : !isLoaded ? (
          <div className="flex h-full items-center justify-center gap-2 text-sm text-slate-600">
            <Loader2 className="h-4 w-4 animate-spin text-[#0F766E]" aria-hidden="true" />
            <span>Loading Google Maps...</span>
          </div>
        ) : (
          <GoogleMap
            mapId="DEMO_MAP_ID"
            defaultCenter={pinPos || DEFAULT_MAP_CENTER}
            defaultZoom={cameraZoom}
            gestureHandling="greedy"
            streetViewControl={false}
            mapTypeControl={false}
            fullscreenControl={true}
            internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
            onClick={handleMapClick}
            style={{ width: '100%', height: '100%' }}
          >
            <MapCameraSync target={cameraTarget} zoom={cameraZoom} />

            {pinPos && (
              <AdvancedMarker
                ref={markerRef}
                position={pinPos}
                title={selectedLocation?.placeName || 'Selected Doorstep Care Pin'}
                onClick={() => setInfoOpen(true)}
              >
                <Pin
                  background="#0F766E"
                  borderColor="#115E59"
                  glyphColor="#FFFFFF"
                />
              </AdvancedMarker>
            )}

            {infoOpen && marker && selectedLocation && (
              <InfoWindow
                anchor={marker}
                maxWidth={260}
                onCloseClick={() => setInfoOpen(false)}
              >
                <div className="space-y-1 p-0.5 text-xs text-slate-700">
                  <p className="font-bold text-slate-950">
                    {selectedLocation.placeName || 'Doorstep Care Location'}
                  </p>
                  <p className="leading-snug">{selectedLocation.formattedAddress}</p>
                  {selectedLocation.pincode && (
                    <p className="font-mono font-semibold text-[#0F766E]">
                      PIN: {selectedLocation.pincode}
                    </p>
                  )}
                </div>
              </InfoWindow>
            )}
          </GoogleMap>
        )}
      </div>

      {feedback && (
        <p role="status" className="text-xs font-medium text-amber-800">
          {feedback}
        </p>
      )}

      {/* Selected Location Summary Bar */}
      {selectedLocation ? (
        <div className="flex flex-col justify-between gap-3 rounded-xl border border-teal-200 bg-teal-50/50 p-3.5 sm:flex-row sm:items-center">
          <div className="min-w-0">
            <p className="text-xs font-semibold text-[#0F766E]">
              Pinned Doorstep Address
              {selectedLocation.pincode ? ` · PIN ${selectedLocation.pincode}` : ''}
            </p>
            <p className="mt-0.5 text-sm font-medium text-slate-900">
              {selectedLocation.formattedAddress}
            </p>
            <a
              href={buildGoogleMapsPinUrl(selectedLocation.lat, selectedLocation.lng)}
              target="_blank"
              rel="noopener noreferrer"
              className="mt-1 inline-flex items-center gap-1 text-xs font-semibold text-[#0F766E] hover:underline"
            >
              <span>Open pin in Google Maps</span>
              <ExternalLink className="h-3 w-3" aria-hidden="true" />
            </a>
          </div>

          {actionLabel && onActionClick && (
            <button
              type="button"
              onClick={() => onActionClick(selectedLocation)}
              className="inline-flex min-h-[44px] shrink-0 items-center justify-center gap-2 rounded-lg bg-[#0F766E] px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-[#115E59] cursor-pointer whitespace-nowrap"
            >
              <span>{actionLabel}</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </button>
          )}
        </div>
      ) : (
        <p className="text-xs text-slate-500">
          Tip: Search your locality above, click <strong>Use My Location</strong>, or tap anywhere
          on the map to drop your exact home care pin.
        </p>
      )}
    </div>
  );
}

export function VardaanLocationMapPicker(props: VardaanLocationMapPickerProps) {
  const { configured, loading } = useGoogleMapsConfig();

  if (loading) {
    return (
      <div
        className={`flex w-full items-center justify-center gap-2 rounded-xl border border-slate-200 bg-slate-50 text-sm text-slate-600 ${
          props.compact ? 'h-[280px] sm:h-[320px]' : 'h-[340px] sm:h-[380px]'
        }`}
      >
        <Loader2 className="h-4 w-4 animate-spin text-[#0F766E]" aria-hidden="true" />
        <span>Initializing Google Maps...</span>
      </div>
    );
  }

  if (!configured) {
    return (
      <div className="rounded-xl border border-slate-200 bg-slate-50 p-5 text-sm text-slate-600">
        <p className="font-semibold text-slate-900">
          Google Maps API key not configured in this environment
        </p>
        <p className="mt-1 text-xs">
          Set <code className="font-mono text-slate-800">VITE_GOOGLE_MAPS_API_KEY</code> to
          enable interactive map pinning and Places address autocomplete. You can still enter your
          home address and PIN code manually.
        </p>
      </div>
    );
  }

  return <InteractiveMapCanvas {...props} />;
}
