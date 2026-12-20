import { createContext, useContext, useEffect, useState } from 'react';
import { AccessibilityInfo, Platform } from 'react-native';

export const MotionPreference = createContext(false);
export const useReduceMotion = () => useContext(MotionPreference);

export function useSystemReduceMotion() {
  const [enabled, setEnabled] = useState(() =>
    Platform.OS === 'web' && typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  useEffect(() => {
    if (Platform.OS === 'web' && typeof window !== 'undefined') {
      const preference = window.matchMedia('(prefers-reduced-motion: reduce)');
      const change = () => setEnabled(preference.matches);
      change();
      preference.addEventListener('change', change);
      return () => preference.removeEventListener('change', change);
    }
    let active = true;
    let receivedChange = false;
    const subscription = AccessibilityInfo.addEventListener('reduceMotionChanged', next => {
      receivedChange = true;
      setEnabled(next);
    });
    void AccessibilityInfo.isReduceMotionEnabled().then(value => {
      if (active && !receivedChange) setEnabled(value);
    }).catch(() => {});
    return () => { active = false; subscription.remove(); };
  }, []);
  return enabled;
}
