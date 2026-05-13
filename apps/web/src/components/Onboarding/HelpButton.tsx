"use client";

import { useOnboarding } from "./OnboardingProvider";

export function HelpButton() {
  const { start } = useOnboarding();
  return (
    <button
      type="button"
      onClick={start}
      className="icon-btn"
      data-tour="help"
      title="Tour neu starten"
      aria-label="Tour starten"
    >
      <svg
        width="18"
        height="18"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <circle cx="12" cy="12" r="9" />
        <path d="M9.5 9a2.5 2.5 0 1 1 3.4 2.3c-.6.3-.9.7-.9 1.4v.3" />
        <circle cx="12" cy="17" r=".6" fill="currentColor" />
      </svg>
    </button>
  );
}
