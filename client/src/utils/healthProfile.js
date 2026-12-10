import { useEffect, useState } from 'react';
import api from './api';

export const lifestyles = [
  { value: 'Sedentary', label: 'Light' },
  { value: 'Moderate', label: 'Moderate' },
  { value: 'Active', label: 'Active' },
];

export const healthFields = [
  ['allergies', 'Allergies'],
  ['medical_conditions', 'Health conditions'],
];

export function useHealthProfile() {
  const [profile, setProfile] = useState(null);
  const [state, setState] = useState('loading');
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    api.get('/health-profiles', { signal: controller.signal })
      .then(({ data }) => {
        if (!controller.signal.aborted) {
          setProfile(data);
          setState('ready');
        }
      }).catch(() => { if (!controller.signal.aborted) setState('error'); });
    return () => controller.abort();
  }, [attempt]);
  return { profile, setProfile, state, retry: () => { setState('loading'); setAttempt(value => value + 1); } };
}
