import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { AppState } from 'react-native';
import * as Location from 'expo-location';
import { fetchVendorMapLocations, type VendorMapLocation } from '@/lib/nearby-vendors';
import { getCurrentPosition } from '@/lib/location';
import { nearestLocationsByVendor } from '@/lib/vendor-distance';
import { isOfferExhausted } from '@/lib/vendor-branches';

type NearbyStatus = 'idle' | 'loading' | 'ready' | 'permission' | 'error';
type LoadOptions = { askForPermission?: boolean; force?: boolean };
type NearbyValue = {
  locations: VendorMapLocation[];
  position: { latitude: number; longitude: number } | null;
  status: NearbyStatus;
  error: string;
  canAskAgain: boolean;
  load: (options?: LoadOptions) => Promise<void>;
};

const Context = createContext<NearbyValue | null>(null);

export function NearbyProvider({ children }: { children: React.ReactNode }) {
  const [locations, setLocations] = useState<VendorMapLocation[]>([]);
  const [position, setPosition] = useState<NearbyValue['position']>(null);
  const [status, setStatus] = useState<NearbyStatus>('idle');
  const [error, setError] = useState('');
  const [canAskAgain, setCanAskAgain] = useState(true);
  const request = useRef<Promise<void> | null>(null);
  const attempted = useRef(false);
  const hasData = useRef(false);

  const load = useCallback(({ askForPermission = false, force = false }: LoadOptions = {}) => {
    if (request.current) return request.current;
    if (!force && !askForPermission && attempted.current) return Promise.resolve();
    attempted.current = true;
    setError('');
    setStatus(current => current === 'ready' ? current : 'loading');

    const task = (async () => {
      try {
        let permission = await Location.getForegroundPermissionsAsync();
        if (permission.status !== 'granted' && permission.canAskAgain && askForPermission) {
          permission = await Location.requestForegroundPermissionsAsync();
        }
        setCanAskAgain(permission.canAskAgain);
        if (permission.status !== 'granted') {
          if (hasData.current) {
            setError('Allow location access to refresh nearby offers.');
            setStatus('ready');
          } else setStatus('permission');
          return;
        }
        if (!(await Location.hasServicesEnabledAsync())) throw new Error('Turn on location services to find nearby offers.');

        const [current, nextLocations] = await Promise.all([
          getCurrentPosition(),
          fetchVendorMapLocations(),
        ]);
        const nextPosition = { latitude: current.coords.latitude, longitude: current.coords.longitude };
        setPosition(nextPosition);
        setLocations(nextLocations);
        hasData.current = true;
        setStatus('ready');
      } catch (reason) {
        setError(reason instanceof Error ? reason.message : 'Nearby offers could not be loaded.');
        setStatus(hasData.current ? 'ready' : 'error');
      }
    })().finally(() => { request.current = null; });
    request.current = task;
    return task;
  }, []);

  const value = useMemo(() => ({ locations, position, status, error, canAskAgain, load }), [locations, position, status, error, canAskAgain, load]);

  useEffect(() => {
    const subscription = AppState.addEventListener('change', nextState => {
      if (nextState === 'active' && attempted.current) void load({ force: true });
    });
    return () => subscription.remove();
  }, [load]);

  return <Context.Provider value={value}>{children}</Context.Provider>;
}

export const useNearby = () => {
  const value = useContext(Context);
  if (!value) throw new Error('useNearby must be inside NearbyProvider');
  return value;
};

export function useNearbyDistances() {
  const { locations, position, status } = useNearby();

  const distanceByVendor = useMemo(
    () => position ? nearestLocationsByVendor(locations, position) : new Map(),
    [locations, position],
  );

  return { distanceByVendor, position, status };
}


export function useNearestOffers(enabled = true) {
  const { locations, position } = useNearby();

  return useMemo(() => {
    if (!enabled || !position) return [];
    const branchesWithOffers = locations.flatMap(location => {
      const featuredOffer = location.offers?.find(offer => !isOfferExhausted(offer));
      return featuredOffer ? [{ ...location, featuredOffer }] : [];
    });
    return [...nearestLocationsByVendor(branchesWithOffers, position).values()]
      .sort((a, b) => a.distanceKm - b.distanceKm || a.location.name.localeCompare(b.location.name));
  }, [enabled, locations, position]);
}
