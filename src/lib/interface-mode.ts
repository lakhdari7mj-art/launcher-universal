import { useCallback, useEffect, useState } from "react";

import { load, store } from "./storage";

export type InterfaceMode = "horizon" | "classic";

const MODE_KEY = "ui-mode";
const SPLASH_KEY = "startup-splash";

export function useInterfaceMode() {
  const [mode, setModeState] = useState<InterfaceMode>(() => {
    const saved = load<string>(MODE_KEY, "horizon");
    return saved === "classic" ? "classic" : "horizon";
  });

  const [splashEnabled, setSplashEnabledState] = useState<boolean>(() => load<boolean>(SPLASH_KEY, true));

  const setMode = useCallback((next: InterfaceMode) => {
    setModeState(next);
    store(MODE_KEY, next);
  }, []);

  const setSplashEnabled = useCallback((enabled: boolean) => {
    setSplashEnabledState(enabled);
    store(SPLASH_KEY, enabled);
  }, []);

  useEffect(() => {
    document.documentElement.dataset.ui = mode;
  }, [mode]);

  return { mode, setMode, splashEnabled, setSplashEnabled };
}
