"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { usePathname, useRouter } from "next/navigation";
import { getStepsForRole, lsKey, type TourRole, type TourStep } from "./steps";
import { OnboardingTour } from "./OnboardingTour";

type Ctx = {
  active: boolean;
  stepIndex: number;
  step: TourStep | null;
  totalSteps: number;
  start: () => void;
  next: () => void;
  prev: () => void;
  stop: () => void;
  skipForever: () => void;
};

const OnboardingCtx = createContext<Ctx | null>(null);

export function OnboardingProvider({
  children,
  role,
  globalUserId,
  autoStartIfFresh = true,
}: {
  children: React.ReactNode;
  role: TourRole;
  globalUserId: string;
  autoStartIfFresh?: boolean;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const steps = useMemo(() => getStepsForRole(role), [role]);
  const [active, setActive] = useState(false);
  const [stepIndex, setStepIndex] = useState(0);
  const navigatedFor = useRef<string | null>(null);

  // Auto-start beim ersten Besuch
  useEffect(() => {
    if (!autoStartIfFresh) return;
    if (typeof window === "undefined") return;
    const seen = window.localStorage.getItem(lsKey(globalUserId, role));
    if (!seen) {
      const t = window.setTimeout(() => setActive(true), 400);
      return () => window.clearTimeout(t);
    }
  }, [autoStartIfFresh, globalUserId, role]);

  // Navigation, wenn Schritt eine andere Seite verlangt.
  // navigatedFor merkt sich, für welchen Step zuletzt navigiert wurde —
  // damit Pfad-Wechsel durch Re-Render nicht erneut pushen.
  useEffect(() => {
    if (!active) return;
    const step = steps[stepIndex];
    if (!step) return;
    if (
      step.navigateTo &&
      step.navigateTo !== pathname &&
      navigatedFor.current !== step.key
    ) {
      navigatedFor.current = step.key;
      router.push(step.navigateTo);
    }
  }, [active, stepIndex, steps, pathname, router]);

  const start = useCallback(() => {
    setStepIndex(0);
    setActive(true);
    navigatedFor.current = null;
  }, []);

  const stop = useCallback(() => {
    setActive(false);
    if (typeof window !== "undefined") {
      window.localStorage.setItem(lsKey(globalUserId, role), new Date().toISOString());
    }
  }, [globalUserId, role]);

  const next = useCallback(() => {
    setStepIndex((i) => {
      if (i + 1 >= steps.length) {
        setActive(false);
        if (typeof window !== "undefined") {
          window.localStorage.setItem(
            lsKey(globalUserId, role),
            new Date().toISOString(),
          );
        }
        return i;
      }
      return i + 1;
    });
  }, [steps.length, globalUserId, role]);

  const prev = useCallback(() => {
    setStepIndex((i) => Math.max(0, i - 1));
  }, []);

  const skipForever = useCallback(() => {
    setActive(false);
    if (typeof window !== "undefined") {
      window.localStorage.setItem(
        lsKey(globalUserId, role),
        new Date().toISOString(),
      );
    }
  }, [globalUserId, role]);

  const value: Ctx = {
    active,
    stepIndex,
    step: active ? (steps[stepIndex] ?? null) : null,
    totalSteps: steps.length,
    start,
    next,
    prev,
    stop,
    skipForever,
  };

  return (
    <OnboardingCtx.Provider value={value}>
      {children}
      {active && <OnboardingTour />}
    </OnboardingCtx.Provider>
  );
}

export function useOnboarding(): Ctx {
  const ctx = useContext(OnboardingCtx);
  if (!ctx) {
    // Fallback no-op falls Provider fehlt (z.B. Pfleger-Layout) — verhindert
    // Crashes bei optional eingebundenen Komponenten.
    return {
      active: false,
      stepIndex: 0,
      step: null,
      totalSteps: 0,
      start: () => {},
      next: () => {},
      prev: () => {},
      stop: () => {},
      skipForever: () => {},
    };
  }
  return ctx;
}
