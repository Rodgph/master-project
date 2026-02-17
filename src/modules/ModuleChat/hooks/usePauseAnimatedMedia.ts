import { useEffect, useState } from "react";
import {
  getPauseAnimatedMediaEnabled,
  subscribePauseAnimatedMediaEnabled,
} from "../auth/mediaPerformanceSettings";

export function usePauseAnimatedMedia() {
  const [isPauseAnimatedMediaEnabled, setIsPauseAnimatedMediaEnabled] = useState<boolean>(() =>
    getPauseAnimatedMediaEnabled(),
  );

  useEffect(() => {
    return subscribePauseAnimatedMediaEnabled((isEnabled) => {
      setIsPauseAnimatedMediaEnabled(isEnabled);
    });
  }, []);

  return isPauseAnimatedMediaEnabled;
}
