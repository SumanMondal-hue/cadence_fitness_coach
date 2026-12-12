import React from "react";
import { Icon } from "./Icon";

interface AuthGateScreenProps {
  onSignInWithGoogle: () => Promise<void>;
  onContinueAsGuest: () => void;
  isSigningIn: boolean;
  authError: string | null;
}

export const AuthGateScreen: React.FC<AuthGateScreenProps> = ({
  onSignInWithGoogle,
  onContinueAsGuest,
  isSigningIn,
  authError,
}) => {
  return (
    <div className="min-h-screen bg-surface text-on-surface flex flex-col justify-between px-5 py-8">
      <div className="max-w-md w-full mx-auto flex-1 flex flex-col justify-center gap-6">
        {/* Brand Header */}
        <div className="flex flex-col gap-3">
          <div className="inline-flex items-center gap-2.5">
            <span className="inline-flex items-center justify-center w-11 h-11 rounded-[14px] bg-accent text-on-accent shrink-0">
              <Icon name="fitness_center" filled className="text-[22px]" />
            </span>
            <div>
              <h1 className="font-headline text-[28px] leading-[32px] font-semibold tracking-tight text-on-surface">
                Cadence
              </h1>
              <p className="font-label text-[12px] text-on-surface-muted">
                Adaptive Personal Training
              </p>
            </div>
          </div>

          <h2 className="font-headline text-[24px] leading-[30px] font-semibold text-on-surface mt-2 text-balance">
            Train smarter with context that stays synced.
          </h2>
          <p className="font-body text-[15px] leading-[22px] text-on-surface-muted text-pretty">
            Save your goals, injury guardrails, weekly split, workout history, and streaks across every device.
          </p>
        </div>

        {/* Highlights Card */}
        <div className="rounded-[18px] bg-surface-card border border-outline-subtle divide-y divide-outline-subtle">
          <div className="p-4 flex items-start gap-3">
            <Icon name="psychology" className="text-[20px] text-accent mt-0.5 shrink-0" />
            <div>
              <p className="font-title text-[14px] font-semibold text-on-surface">
                Personalized AI Coaching
              </p>
              <p className="font-body text-[13px] text-on-surface-muted mt-0.5">
                Workouts tailored to your gear, schedule, sleep, and pain guardrails.
              </p>
            </div>
          </div>
          <div className="p-4 flex items-start gap-3">
            <Icon name="calendar_month" className="text-[20px] text-accent mt-0.5 shrink-0" />
            <div>
              <p className="font-title text-[14px] font-semibold text-on-surface">
                Cross-Device History &amp; Streaks
              </p>
              <p className="font-body text-[13px] text-on-surface-muted mt-0.5">
                Pick up active sessions, check sets, and track monthly streaks anywhere.
              </p>
            </div>
          </div>
        </div>

        {/* Error Alert */}
        {authError && (
          <div
            role="alert"
            className="rounded-[14px] bg-danger-container/60 border border-danger/40 px-4 py-3 flex items-start gap-2.5"
          >
            <Icon name="error" className="text-[18px] text-danger mt-0.5 shrink-0" />
            <p className="font-body text-[13px] leading-[18px] text-on-danger-container">
              {authError}
            </p>
          </div>
        )}

        {/* Auth Actions */}
        <div className="flex flex-col gap-3">
          <button
            type="button"
            disabled={isSigningIn}
            onClick={() => void onSignInWithGoogle()}
            className="w-full inline-flex items-center justify-center gap-3 min-h-[52px] px-5 py-3 rounded-full bg-accent text-on-accent font-label text-[15px] font-semibold hover:bg-on-accent-muted active:scale-[0.99] transition-all disabled:opacity-60"
          >
            <svg className="w-5 h-5 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
              <path
                fill="currentColor"
                d="M21.35 11.1h-9.17v2.73h6.51c-.33 3.81-3.5 5.44-6.5 5.44C8.36 19.27 5 16.25 5 12c0-4.1 3.2-7.27 7.2-7.27c3.09 0 4.9 1.97 4.9 1.97L19 4.72S16.56 2 12.1 2C6.42 2 2.03 6.8 2.03 12c0 5.05 4.13 10 10.22 10c5.35 0 9.25-3.67 9.25-9.09c0-1.15-.15-1.81-.15-1.81Z"
              />
            </svg>
            <span>{isSigningIn ? "Signing in..." : "Continue with Google"}</span>
          </button>

          <button
            type="button"
            disabled={isSigningIn}
            onClick={onContinueAsGuest}
            className="w-full inline-flex items-center justify-center gap-2 min-h-[48px] px-5 py-2.5 rounded-full bg-surface-card border border-outline-subtle text-on-surface hover:bg-surface-high font-label text-[14px] font-medium transition-colors disabled:opacity-50"
          >
            <Icon name="person_outline" className="text-[18px] text-on-surface-muted" />
            <span>Continue as Guest</span>
          </button>
        </div>
      </div>

      <p className="max-w-md w-full mx-auto text-center font-label text-[12px] text-on-surface-muted pt-4">
        Guest mode stores data locally on this browser. Sign in with Google anytime to sync to the cloud.
      </p>
    </div>
  );
};
