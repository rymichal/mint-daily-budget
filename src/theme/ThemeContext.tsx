import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';
import { useColorScheme } from 'react-native';
import { useSQLiteContext } from 'expo-sqlite';
import { getAppSetting, setAppSetting } from '../db/repository';
import {
  ThemePreference,
  ThemeTokens,
  WARM_ESPRESSO,
  WARM_PAPER,
} from './tokens';

interface ThemeContextValue {
  preference: ThemePreference;
  setPreference: (pref: ThemePreference) => void;
  theme: ThemeTokens;
  showDevBadges: boolean;
  setShowDevBadges: (show: boolean) => void;
}

const ThemeContext = createContext<ThemeContextValue | null>(null);

function isValidThemePreference(val: string | null): val is ThemePreference {
  return val === 'system' || val === 'light' || val === 'dark';
}

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const db = useSQLiteContext();
  const systemScheme = useColorScheme();
  const [preference, setPreferenceState] = useState<ThemePreference>('system');
  const [showDevBadges, setShowDevBadgesState] = useState<boolean>(true);

  useEffect(() => {
    let active = true;
    void (async () => {
      const [savedPref, savedBadges] = await Promise.all([
        getAppSetting(db, 'theme_preference'),
        getAppSetting(db, 'show_dev_badges'),
      ]);
      if (!active) return;
      if (isValidThemePreference(savedPref)) {
        setPreferenceState(savedPref);
      }
      if (savedBadges === 'true' || savedBadges === 'false') {
        setShowDevBadgesState(savedBadges === 'true');
      }
    })();
    return () => {
      active = false;
    };
  }, [db]);

  const setPreference = useCallback(
    (pref: ThemePreference) => {
      setPreferenceState(pref);
      void setAppSetting(db, 'theme_preference', pref);
    },
    [db]
  );

  const setShowDevBadges = useCallback(
    (show: boolean) => {
      setShowDevBadgesState(show);
      void setAppSetting(db, 'show_dev_badges', show ? 'true' : 'false');
    },
    [db]
  );

  const theme = useMemo<ThemeTokens>(() => {
    const resolved =
      preference === 'system'
        ? systemScheme === 'light'
          ? 'light'
          : 'dark'
        : preference;
    return resolved === 'light' ? WARM_PAPER : WARM_ESPRESSO;
  }, [preference, systemScheme]);

  const value = useMemo<ThemeContextValue>(
    () => ({
      preference,
      setPreference,
      theme,
      showDevBadges,
      setShowDevBadges,
    }),
    [preference, setPreference, theme, showDevBadges, setShowDevBadges]
  );

  return (
    <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>
  );
}

export function useTheme(): ThemeContextValue {
  const ctx = useContext(ThemeContext);
  if (!ctx) {
    throw new Error('useTheme must be used within a ThemeProvider');
  }
  return ctx;
}
