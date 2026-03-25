'use client';

import { createContext, useContext, useState, useCallback } from 'react';
import { collectSelectableKeys } from '../utils/moduleDiscovery';

const AppContext = createContext(null);

export function AppProvider({ children }) {
  const [step, setStep] = useState(1);
  const [model, setModel] = useState('gemini');
  const [modules, setModules] = useState([]);
  const [selectedModules, setSelectedModules] = useState([]);
  const [screenshots, setScreenshots] = useState([]);
  const [figmaImages, setFigmaImages] = useState([]);
  const [testCases, setTestCases] = useState([]);

  const goStep = useCallback((n) => {
    setStep(n);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const toggleModule = useCallback((moduleEntry) => {
    const keys = moduleEntry.submodules?.length
      ? moduleEntry.submodules.map(submodule => submodule.id)
      : [moduleEntry.id];

    setSelectedModules(prev =>
      keys.every(key => prev.includes(key))
        ? prev.filter(key => !keys.includes(key))
        : [...new Set([...prev, ...keys])]
    );
  }, []);

  const toggleSubmodule = useCallback((key) => {
    setSelectedModules(prev =>
      prev.includes(key)
        ? prev.filter(item => item !== key)
        : [...prev, key]
    );
  }, []);

  const selectAllDiscovered = useCallback((discoveredModules) => {
    setSelectedModules(collectSelectableKeys(discoveredModules));
  }, []);

  const updateTestCase = useCallback((idx, key, val) => {
    setTestCases(prev => {
      const next = [...prev];
      next[idx] = { ...next[idx], [key]: val.trim() };
      return next;
    });
  }, []);

  const value = {
    step, goStep,
    model, setModel,
    modules, setModules,
    selectedModules, setSelectedModules,
    screenshots, setScreenshots,
    figmaImages, setFigmaImages,
    testCases, setTestCases,
    toggleModule,
    toggleSubmodule,
    selectAllDiscovered,
    updateTestCase,
  };

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useAppContext() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useAppContext must be used within AppProvider');
  return ctx;
}
