import React, { useState } from "react";
import { Icon } from "./Icon";
import type { ExperienceLevel, OnboardingProfile } from "../types";

interface OnboardingFlowProps {
  initialDisplayName: string;
  photoUrl?: string;
  isSaving: boolean;
  error: string | null;
  onComplete: (profile: OnboardingProfile) => Promise<void>;
  onSignOut: () => Promise<void>;
}

const GOAL_OPTIONS = [
  "Hypertrophy / Muscle Gain",
  "Fat Loss",
  "Strength",
  "General Fitness & Mobility",
];

const EXPERIENCE_OPTIONS: Array<{
  level: ExperienceLevel;
  desc: string;
}> = [
  { level: "Beginner", desc: "New to structured lifting or returning after a long break" },
  { level: "Intermediate", desc: "6+ months consistent training, comfortable with compound lifts" },
  { level: "Advanced", desc: "Years of progressive overload, tracking volume & intensity" },
];

const EQUIPMENT_OPTIONS = [
  "Full Gym",
  "Dumbbells & Bench Only",
  "Bodyweight / Home",
];

const FREQUENCY_OPTIONS = [2, 3, 4, 5, 6];
const DURATION_OPTIONS = [30, 45, 60];

export const OnboardingFlow: React.FC<OnboardingFlowProps> = ({
  initialDisplayName,
  photoUrl,
  isSaving,
  error,
  onComplete,
  onSignOut,
}) => {
  const [step, setStep] = useState(0);
  const totalSteps = 6;

  const [displayName, setDisplayName] = useState(initialDisplayName || "Athlete");
  const [primaryGoal, setPrimaryGoal] = useState(GOAL_OPTIONS[0]);
  const [experienceLevel, setExperienceLevel] = useState<ExperienceLevel>("Intermediate");
  const [equipmentSummary, setEquipmentSummary] = useState(EQUIPMENT_OPTIONS[0]);
  const [weeklyFrequency, setWeeklyFrequency] = useState<number>(4);
  const [sessionDurationMin, setSessionDurationMin] = useState<number>(45);
  const [injuriesNotes, setInjuriesNotes] = useState("");

  const canAdvance = step === 0 ? displayName.trim().length > 0 : true;

  const handleNextOrSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSaving || !canAdvance) return;

    if (step < totalSteps - 1) {
      setStep((s) => s + 1);
      return;
    }

    await onComplete({
      displayName: displayName.trim() || "Athlete",
      photoUrl,
      primaryGoal: primaryGoal.trim() || GOAL_OPTIONS[0],
      experienceLevel,
      equipmentSummary: equipmentSummary.trim() || EQUIPMENT_OPTIONS[0],
      weeklyFrequency,
      sessionDurationMin,
      injuriesNotes: injuriesNotes.trim(),
      onboardingCompleted: true,
    });
  };

  return (
    <div className="min-h-screen bg-surface text-on-surface flex flex-col px-4 py-6">
      <div className="max-w-md w-full mx-auto flex-1 flex flex-col justify-between gap-6">
        {/* Top Progress Header */}
        <header className="flex flex-col gap-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="inline-flex items-center justify-center w-8 h-8 rounded-[10px] bg-accent text-on-accent">
                <Icon name="fitness_center" filled className="text-[18px]" />
              </span>
              <span className="font-headline text-[18px] font-semibold text-on-surface">
                Cadence Setup
              </span>
            </div>

            <div className="flex items-center gap-2">
              <span className="font-metric text-[12px] text-on-surface-muted tabular-nums">
                Step {step + 1} of {totalSteps}
              </span>
              <button
                type="button"
                onClick={() => void onSignOut()}
                className="min-h-[32px] px-2.5 rounded-full bg-surface-card border border-outline-subtle text-on-surface-muted hover:text-on-surface font-label text-[12px]"
              >
                Sign out
              </button>
            </div>
          </div>

          <div className="grid grid-cols-6 gap-1.5" aria-hidden="true">
            {Array.from({ length: totalSteps }).map((_, idx) => (
              <div
                key={idx}
                className={`h-1.5 rounded-full transition-colors ${
                  idx <= step ? "bg-accent" : "bg-surface-high"
                }`}
              />
            ))}
          </div>
        </header>

        {/* Step Form Card */}
        <form
          onSubmit={handleNextOrSubmit}
          className="flex-1 flex flex-col justify-between gap-6"
        >
          <section className="rounded-[20px] bg-surface-card border border-outline-subtle p-5 flex flex-col gap-4">
            {step === 0 && (
              <>
                <div className="flex items-center gap-3">
                  {photoUrl ? (
                    <img
                      src={photoUrl}
                      alt={displayName}
                      referrerPolicy="no-referrer"
                      className="w-12 h-12 rounded-full object-cover border border-outline-subtle shrink-0"
                    />
                  ) : (
                    <span className="inline-flex items-center justify-center w-12 h-12 rounded-full bg-accent-muted text-on-accent-muted font-headline text-[18px] font-semibold shrink-0">
                      {(displayName || "A").charAt(0).toUpperCase()}
                    </span>
                  )}
                  <div>
                    <h1 className="font-headline text-[22px] leading-[28px] font-semibold text-on-surface">
                      What should Coach call you?
                    </h1>
                    <p className="font-body text-[13px] text-on-surface-muted mt-0.5">
                      Pre-filled from your Google account — edit anytime.
                    </p>
                  </div>
                </div>

                <label className="flex flex-col gap-1.5 mt-1">
                  <span className="font-label text-[12px] font-medium text-on-surface-muted">
                    Preferred Display Name
                  </span>
                  <input
                    type="text"
                    required
                    maxLength={80}
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    placeholder="Your name"
                    autoFocus
                    className="w-full min-h-[48px] rounded-[14px] bg-surface-low border border-outline-subtle px-4 py-2.5 font-body text-[15px] text-on-surface placeholder:text-on-surface-muted focus:outline-none focus:border-accent"
                  />
                </label>
              </>
            )}

            {step === 1 && (
              <>
                <div>
                  <h1 className="font-headline text-[22px] leading-[28px] font-semibold text-on-surface">
                    Primary Fitness Goal
                  </h1>
                  <p className="font-body text-[13px] text-on-surface-muted mt-1">
                    Shapes rep ranges, exercise selection, and rest timing.
                  </p>
                </div>

                <div className="flex flex-col gap-2.5">
                  {GOAL_OPTIONS.map((goal) => {
                    const active = primaryGoal === goal;
                    return (
                      <button
                        key={goal}
                        type="button"
                        onClick={() => setPrimaryGoal(goal)}
                        className={`w-full min-h-[52px] px-4 py-3 rounded-[14px] border text-left flex items-center justify-between gap-2 transition-colors ${
                          active
                            ? "bg-accent-muted border-accent text-on-accent-muted"
                            : "bg-surface-low border-outline-subtle text-on-surface hover:bg-surface-high"
                        }`}
                      >
                        <span className="font-title text-[15px] font-semibold">{goal}</span>
                        <Icon
                          name={active ? "check_circle" : "radio_button_unchecked"}
                          filled={active}
                          className={`text-[20px] ${active ? "text-accent" : "text-on-surface-muted"}`}
                        />
                      </button>
                    );
                  })}
                </div>
              </>
            )}

            {step === 2 && (
              <>
                <div>
                  <h1 className="font-headline text-[22px] leading-[28px] font-semibold text-on-surface">
                    Experience Level
                  </h1>
                  <p className="font-body text-[13px] text-on-surface-muted mt-1">
                    Helps calibrate weekly set volume and technical cues.
                  </p>
                </div>

                <div className="flex flex-col gap-2.5">
                  {EXPERIENCE_OPTIONS.map((item) => {
                    const active = experienceLevel === item.level;
                    return (
                      <button
                        key={item.level}
                        type="button"
                        onClick={() => setExperienceLevel(item.level)}
                        className={`w-full px-4 py-3.5 rounded-[14px] border text-left flex items-start justify-between gap-3 transition-colors ${
                          active
                            ? "bg-accent-muted border-accent text-on-accent-muted"
                            : "bg-surface-low border-outline-subtle text-on-surface hover:bg-surface-high"
                        }`}
                      >
                        <div className="min-w-0">
                          <p className="font-title text-[15px] font-semibold">{item.level}</p>
                          <p className="font-body text-[12px] text-on-surface-muted mt-0.5">
                            {item.desc}
                          </p>
                        </div>
                        <Icon
                          name={active ? "check_circle" : "radio_button_unchecked"}
                          filled={active}
                          className={`text-[20px] mt-0.5 shrink-0 ${
                            active ? "text-accent" : "text-on-surface-muted"
                          }`}
                        />
                      </button>
                    );
                  })}
                </div>
              </>
            )}

            {step === 3 && (
              <>
                <div>
                  <h1 className="font-headline text-[22px] leading-[28px] font-semibold text-on-surface">
                    Available Equipment
                  </h1>
                  <p className="font-body text-[13px] text-on-surface-muted mt-1">
                    Your coach will only program movements you can perform here.
                  </p>
                </div>

                <div className="flex flex-col gap-2.5">
                  {EQUIPMENT_OPTIONS.map((eq) => {
                    const active = equipmentSummary === eq;
                    return (
                      <button
                        key={eq}
                        type="button"
                        onClick={() => setEquipmentSummary(eq)}
                        className={`w-full min-h-[52px] px-4 py-3 rounded-[14px] border text-left flex items-center justify-between gap-2 transition-colors ${
                          active
                            ? "bg-accent-muted border-accent text-on-accent-muted"
                            : "bg-surface-low border-outline-subtle text-on-surface hover:bg-surface-high"
                        }`}
                      >
                        <span className="font-title text-[15px] font-semibold">{eq}</span>
                        <Icon
                          name={active ? "check_circle" : "radio_button_unchecked"}
                          filled={active}
                          className={`text-[20px] ${active ? "text-accent" : "text-on-surface-muted"}`}
                        />
                      </button>
                    );
                  })}
                </div>
              </>
            )}

            {step === 4 && (
              <>
                <div>
                  <h1 className="font-headline text-[22px] leading-[28px] font-semibold text-on-surface">
                    Weekly Frequency &amp; Duration
                  </h1>
                  <p className="font-body text-[13px] text-on-surface-muted mt-1">
                    Sets your weekly split cadence and session length.
                  </p>
                </div>

                <div className="flex flex-col gap-4">
                  <div className="flex flex-col gap-2">
                    <span className="font-label text-[12px] font-medium text-on-surface-muted">
                      Days per week
                    </span>
                    <div className="grid grid-cols-5 gap-2">
                      {FREQUENCY_OPTIONS.map((freq) => {
                        const active = weeklyFrequency === freq;
                        return (
                          <button
                            key={freq}
                            type="button"
                            onClick={() => setWeeklyFrequency(freq)}
                            className={`min-h-[46px] rounded-[12px] border font-metric text-[14px] font-semibold tabular-nums transition-colors ${
                              active
                                ? "bg-accent-muted border-accent text-on-accent-muted"
                                : "bg-surface-low border-outline-subtle text-on-surface hover:bg-surface-high"
                            }`}
                          >
                            {freq}d
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="flex flex-col gap-2">
                    <span className="font-label text-[12px] font-medium text-on-surface-muted">
                      Session duration
                    </span>
                    <div className="grid grid-cols-3 gap-2">
                      {DURATION_OPTIONS.map((dur) => {
                        const active = sessionDurationMin === dur;
                        return (
                          <button
                            key={dur}
                            type="button"
                            onClick={() => setSessionDurationMin(dur)}
                            className={`min-h-[46px] rounded-[12px] border font-metric text-[14px] font-semibold tabular-nums transition-colors ${
                              active
                                ? "bg-accent-muted border-accent text-on-accent-muted"
                                : "bg-surface-low border-outline-subtle text-on-surface hover:bg-surface-high"
                            }`}
                          >
                            {dur} min
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>
              </>
            )}

            {step === 5 && (
              <>
                <div>
                  <h1 className="font-headline text-[22px] leading-[28px] font-semibold text-on-surface">
                    Injuries, Pain Points, or Limits
                  </h1>
                  <p className="font-body text-[13px] text-on-surface-muted mt-1">
                    Your coach automatically avoids or modifies movements that stress these areas.
                  </p>
                </div>

                <label className="flex flex-col gap-1.5">
                  <span className="font-label text-[12px] font-medium text-on-surface-muted">
                    Optional — leave blank if none
                  </span>
                  <textarea
                    rows={4}
                    maxLength={500}
                    value={injuriesNotes}
                    onChange={(e) => setInjuriesNotes(e.target.value)}
                    placeholder="e.g., left shoulder sensitivity on steep pressing, lower back stiffness"
                    className="w-full rounded-[14px] bg-surface-low border border-outline-subtle px-4 py-3 font-body text-[14px] text-on-surface placeholder:text-on-surface-muted focus:outline-none focus:border-accent resize-none"
                  />
                </label>

                <div className="rounded-[12px] bg-surface-low border border-outline-subtle p-3 flex items-start gap-2">
                  <Icon name="shield" className="text-[18px] text-accent mt-0.5 shrink-0" />
                  <p className="font-body text-[12px] text-on-surface-muted">
                    You can update these guardrails and all profile answers anytime inside Memory &amp; History.
                  </p>
                </div>
              </>
            )}

            {error && (
              <div
                role="alert"
                className="rounded-[12px] bg-danger-container/60 border border-danger/40 px-3 py-2.5 text-[13px] text-on-danger-container"
              >
                {error}
              </div>
            )}
          </section>

          {/* Bottom Controls */}
          <div className="flex items-center gap-2.5">
            {step > 0 && (
              <button
                type="button"
                disabled={isSaving}
                onClick={() => setStep((s) => Math.max(0, s - 1))}
                className="inline-flex items-center justify-center gap-1.5 min-h-[48px] px-5 rounded-full bg-surface-card border border-outline-subtle text-on-surface font-label text-[14px] font-medium hover:bg-surface-high transition-colors"
              >
                <Icon name="arrow_back" className="text-[18px]" />
                <span>Back</span>
              </button>
            )}

            <button
              type="submit"
              disabled={isSaving || !canAdvance}
              className="flex-1 inline-flex items-center justify-center gap-2 min-h-[48px] px-6 rounded-full bg-accent text-on-accent font-label text-[15px] font-semibold hover:bg-on-accent-muted active:scale-[0.99] transition-all disabled:opacity-50"
            >
              <span>
                {isSaving
                  ? "Saving Profile..."
                  : step === totalSteps - 1
                  ? "Start Training"
                  : "Continue"}
              </span>
              {step < totalSteps - 1 && <Icon name="arrow_forward" className="text-[18px]" />}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
