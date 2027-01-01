import React, { createContext, useContext, useEffect, useState } from 'react';

const A11Y_KEY = 'anlao_a11y';
const AccessibilityContext = createContext(null);

export function AccessibilityProvider({ children }) {
  const [settings, setSettings] = useState(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(A11Y_KEY) || '{}');
      return {
        fontScale: saved.fontScale || 'normal', // 'normal' | 'large' | 'xlarge'
        highContrast: Boolean(saved.highContrast),
        autoTts: Boolean(saved.autoTts),
      };
    } catch {
      return { fontScale: 'normal', highContrast: false, autoTts: false };
    }
  });

  useEffect(() => {
    localStorage.setItem(A11Y_KEY, JSON.stringify(settings));
    const root = document.documentElement;
    root.classList.remove('a11y-large', 'a11y-xlarge', 'a11y-contrast');
    if (settings.fontScale === 'large') root.classList.add('a11y-large');
    if (settings.fontScale === 'xlarge') root.classList.add('a11y-xlarge');
    if (settings.highContrast) root.classList.add('a11y-contrast');
  }, [settings]);

  const updateSettings = (patch) => setSettings((prev) => ({ ...prev, ...patch }));

  return (
    <AccessibilityContext.Provider value={{ ...settings, updateSettings }}>
      {children}
    </AccessibilityContext.Provider>
  );
}

export function useAccessibility() {
  const ctx = useContext(AccessibilityContext);
  if (!ctx) return { fontScale: 'normal', highContrast: false, autoTts: false, updateSettings: () => {} };
  return ctx;
}
