import React, { useEffect, useState } from "react";
import { Icon } from "./Icon";
import {
  addDaysISO,
  formatHeaderDate,
  formatMonthDay,
  getTodayISO,
  onboardingToPermanentProfile,
} from "../storage";
import { calculateWorkoutStreaks } from "../utils/calendar";
import type {
  ExperienceLevel,
  OnboardingProfile,
  PermanentProfile,
  TemporaryContextItem,
  WeightUnit,
  WorkoutHistoryEntry,
} from "../types";

interface MemoryDrawerProps {
  open: boolean;
  onClose: () => void;
  onOpenCalendar: () => void;
  onOpenProgress?: () => void;
  unit: WeightUnit;
  onToggleUnit: () => void;
  userEmail?: string | null;
  userDisplayName?: string;
  userPhotoUrl?: string;
  isGuest: boolean;
  onSignOut: () => Promise<void>;
  onSignInWithGoogle: () => Promise<void>;
  onboardingProfile: OnboardingProfile | null;
  onUpdateOnboarding: (nextOnboarding: OnboardingProfile, nextPermanent: PermanentProfile) => void;
  profile: PermanentProfile;
  onUpdateProfile: (next: PermanentProfile) => void;
  activeTempContext: TemporaryContextItem[];
  onUpdateTempExpiry: (id: string, expiresAt: string) => void;
  onDeleteTempContext: (id: string) => void;
  onAddTempContext: (items: Array<{ note: string; event_date: string; expires_at: string }>) => void;
  workoutHistory: WorkoutHistoryEntry[];
  onResetDemoData: () => void;
}

const EXPERIENCE_LEVELS: ExperienceLevel[] = ["Beginner", "Intermediate", "Advanced"];

export const MemoryDrawer: React.FC<MemoryDrawerProps> = ({
  open,
  onClose,
  onOpenCalendar,
  onOpenProgress,
  unit,
  onToggleUnit,
  userEmail,
  userDisplayName,
  userPhotoUrl,
  isGuest,
  onSignOut,
  onSignInWithGoogle,
  onboardingProfile,
  onUpdateOnboarding,
  profile,
  onUpdateProfile,
  activeTempContext,
  onUpdateTempExpiry,
  onDeleteTempContext,
  onAddTempContext,
  workoutHistory,
  onResetDemoData,
}) => {
  const [editingOnboarding, setEditingOnboarding] = useState(false);
  const [editingProfile, setEditingProfile] = useState(false);
  const [avatarFailed, setAvatarFailed] = useState(false);
  const streaks = calculateWorkoutStreaks(workoutHistory, getTodayISO());

  // Editable onboarding draft state
  const [draftName, setDraftName] = useState(onboardingProfile?.displayName || userDisplayName || "Athlete");
  const [draftGoal, setDraftGoal] = useState(onboardingProfile?.primaryGoal || "Hypertrophy / Muscle Gain");
  const [draftExp, setDraftExp] = useState<ExperienceLevel>(onboardingProfile?.experienceLevel || "Intermediate");
  const [draftEquipSummary, setDraftEquipSummary] = useState(onboardingProfile?.equipmentSummary || "Full Gym");
  const [draftFreq, setDraftFreq] = useState<number>(onboardingProfile?.weeklyFrequency || 4);
  const [draftDuration, setDraftDuration] = useState<number>(onboardingProfile?.sessionDurationMin || 45);
  const [draftInjuries, setDraftInjuries] = useState(onboardingProfile?.injuriesNotes || "");

  useEffect(() => {
    if (onboardingProfile) {
      setDraftName(onboardingProfile.displayName);
      setDraftGoal(onboardingProfile.primaryGoal);
      setDraftExp(onboardingProfile.experienceLevel);
      setDraftEquipSummary(onboardingProfile.equipmentSummary);
      setDraftFreq(onboardingProfile.weeklyFrequency);
      setDraftDuration(onboardingProfile.sessionDurationMin);
      setDraftInjuries(onboardingProfile.injuriesNotes);
    }
  }, [onboardingProfile, open]);

  const [newGoal, setNewGoal] = useState("");
  const [newInjury, setNewInjury] = useState("");
  const [newEquip, setNewEquip] = useState("");

  const [newTempNote, setNewTempNote] = useState("");
  const [newTempExpiry, setNewTempExpiry] = useState(() => addDaysISO(getTodayISO(), 2));
  const [confirmReset, setConfirmReset] = useState(false);

  if (!open) return null;

  const handleSaveOnboardingEdits = (e: React.FormEvent) => {
    e.preventDefault();
    const nextOnboarding: OnboardingProfile = {
      displayName: draftName.trim() || "Athlete",
      photoUrl: onboardingProfile?.photoUrl || userPhotoUrl,
      primaryGoal: draftGoal.trim() || "Hypertrophy / Muscle Gain",
      experienceLevel: draftExp,
      equipmentSummary: draftEquipSummary.trim() || "Full Gym",
      weeklyFrequency: Math.max(1, Math.min(7, Math.round(draftFreq || 4))),
      sessionDurationMin: Math.max(15, Math.min(120, Math.round(draftDuration || 45))),
      injuriesNotes: draftInjuries.trim(),
      onboardingCompleted: true,
    };
    const nextPermanent = onboardingToPermanentProfile(nextOnboarding);
    onUpdateOnboarding(nextOnboarding, nextPermanent);
    setEditingOnboarding(false);
  };

  const handleAddProfileItem = (
    field: keyof PermanentProfile,
    value: string,
    clear: () => void
  ) => {
    const trimmed = value.trim();
    if (!trimmed) return;
    onUpdateProfile({
      ...profile,
      [field]: [...profile[field], trimmed],
    });
    clear();
  };

  const handleRemoveProfileItem = (field: keyof PermanentProfile, index: number) => {
    onUpdateProfile({
      ...profile,
      [field]: profile[field].filter((_, i) => i !== index),
    });
  };

  const handleAddTemp = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newTempNote.trim();
    if (!trimmed) return;
    const today = getTodayISO();
    onAddTempContext([
      {
        note: trimmed,
        event_date: today,
        expires_at: newTempExpiry >= today ? newTempExpiry : today,
      },
    ]);
    setNewTempNote("");
  };

  const resolvedName = onboardingProfile?.displayName || userDisplayName || (isGuest ? "Guest Athlete" : "Athlete");

  return (
    <>
      <div
        className="fixed inset-0 z-40 bg-surface-lowest/80"
        onClick={onClose}
        aria-hidden="true"
      />
      <aside
        role="dialog"
        aria-modal="true"
        aria-labelledby="memory-drawer-title"
        className="fixed inset-y-0 right-0 z-50 w-full max-w-md bg-surface border-l border-outline-subtle flex flex-col overflow-hidden"
      >
        {/* Contextual Sticky Header */}
        <header className="sticky top-0 z-10 bg-surface-low border-b border-outline-subtle px-4 py-3 flex items-center justify-between gap-2">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={onClose}
              aria-label="Back to Coach"
              className="inline-flex items-center justify-center w-11 h-11 rounded-full bg-surface-card border border-outline-subtle text-on-surface hover:bg-surface-high transition-colors shrink-0"
            >
              <Icon name="arrow_back" className="text-[20px]" />
            </button>
            <div className="min-w-0">
              <h1
                id="memory-drawer-title"
                className="font-headline text-[20px] font-semibold text-on-surface truncate"
              >
                Memory &amp; History
              </h1>
              <p className="font-label text-[12px] text-on-surface-muted">
                Profile, context &amp; workout log
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onToggleUnit}
            aria-label={`Toggle weight unit, currently ${unit}`}
            className="inline-flex items-center justify-center min-h-[36px] px-3 py-1 rounded-full bg-surface-card border border-outline-subtle text-on-surface font-metric text-[12px] font-medium hover:bg-surface-high shrink-0"
          >
            <span className={unit === "lbs" ? "text-accent font-semibold" : "text-on-surface-muted"}>
              lbs
            </span>
            <span className="mx-1 text-outline">/</span>
            <span className={unit === "kg" ? "text-accent font-semibold" : "text-on-surface-muted"}>
              kg
            </span>
          </button>
        </header>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto px-4 pt-4 pb-10 flex flex-col gap-6">
          {/* Account Card */}
          <section
            aria-label="Account"
            className="rounded-[16px] bg-surface-card border border-outline-subtle p-4 flex items-center justify-between gap-3"
          >
            <div className="flex items-center gap-3 min-w-0">
              {userPhotoUrl && !avatarFailed ? (
                <img
                  src={userPhotoUrl}
                  alt={resolvedName}
                  referrerPolicy="no-referrer"
                  onError={() => setAvatarFailed(true)}
                  className="w-11 h-11 rounded-full object-cover border border-outline-subtle shrink-0"
                />
              ) : (
                <span className="inline-flex items-center justify-center w-11 h-11 rounded-full bg-accent-muted text-on-accent-muted font-headline text-[17px] font-semibold shrink-0">
                  {resolvedName.charAt(0).toUpperCase()}
                </span>
              )}
              <div className="min-w-0">
                <p className="font-title text-[15px] font-semibold text-on-surface truncate">
                  {resolvedName}
                </p>
                <p className="font-label text-[12px] text-on-surface-muted truncate">
                  {isGuest
                    ? "Guest Mode · Saved locally"
                    : userEmail || "Synced with Google"}
                </p>
              </div>
            </div>

            {isGuest ? (
              <button
                type="button"
                onClick={() => void onSignInWithGoogle()}
                className="inline-flex items-center gap-1.5 min-h-[38px] px-3.5 py-1.5 rounded-full bg-accent text-on-accent font-label text-[12px] font-semibold hover:bg-on-accent-muted transition-colors whitespace-nowrap shrink-0"
              >
                <Icon name="login" className="text-[16px]" />
                <span>Sign In</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => void onSignOut()}
                className="inline-flex items-center gap-1.5 min-h-[38px] px-3.5 py-1.5 rounded-full bg-surface-low border border-outline-subtle text-on-surface hover:text-danger hover:border-danger/50 font-label text-[12px] font-semibold transition-colors whitespace-nowrap shrink-0"
              >
                <Icon name="logout" className="text-[16px]" />
                <span>Sign Out</span>
              </button>
            )}
          </section>

          {/* Section: Coaching Preferences (Onboarding Profile) */}
          {onboardingProfile && (
            <section className="flex flex-col gap-2" aria-labelledby="coaching-prefs-heading">
              <div className="flex items-center justify-between gap-2">
                <h2
                  id="coaching-prefs-heading"
                  className="font-title text-[13px] font-semibold text-on-surface-muted uppercase tracking-wider"
                >
                  Training Blueprint
                </h2>
                <button
                  type="button"
                  onClick={() => setEditingOnboarding((prev) => !prev)}
                  className="inline-flex items-center gap-1 min-h-[32px] px-2.5 rounded-full text-on-surface-muted hover:text-on-surface font-label text-[12px] transition-colors"
                >
                  <Icon name={editingOnboarding ? "close" : "edit"} className="text-[16px]" />
                  <span>{editingOnboarding ? "Cancel" : "Edit Setup"}</span>
                </button>
              </div>

              {!editingOnboarding ? (
                <article className="w-full rounded-[16px] bg-surface-card border border-outline-subtle p-4 grid grid-cols-2 gap-3">
                  <div>
                    <p className="font-label text-[11px] text-on-surface-muted">Primary Goal</p>
                    <p className="font-body text-[14px] text-on-surface font-medium mt-0.5">
                      {onboardingProfile.primaryGoal}
                    </p>
                  </div>
                  <div>
                    <p className="font-label text-[11px] text-on-surface-muted">Experience</p>
                    <p className="font-body text-[14px] text-on-surface font-medium mt-0.5">
                      {onboardingProfile.experienceLevel}
                    </p>
                  </div>
                  <div>
                    <p className="font-label text-[11px] text-on-surface-muted">Equipment</p>
                    <p className="font-body text-[14px] text-on-surface font-medium mt-0.5">
                      {onboardingProfile.equipmentSummary}
                    </p>
                  </div>
                  <div>
                    <p className="font-label text-[11px] text-on-surface-muted">Schedule</p>
                    <p className="font-metric text-[13px] text-accent font-medium mt-0.5 tabular-nums">
                      {onboardingProfile.weeklyFrequency}d/wk · {onboardingProfile.sessionDurationMin}m
                    </p>
                  </div>
                  {onboardingProfile.injuriesNotes && (
                    <div className="col-span-2 pt-2 border-t border-outline-subtle">
                      <p className="font-label text-[11px] text-danger">
                        Injuries / Pain Guardrails
                      </p>
                      <p className="font-body text-[13px] text-on-surface mt-0.5 text-pretty">
                        {onboardingProfile.injuriesNotes}
                      </p>
                    </div>
                  )}
                </article>
              ) : (
                <form
                  onSubmit={handleSaveOnboardingEdits}
                  className="w-full rounded-[16px] bg-surface-card border border-outline-subtle p-4 flex flex-col gap-3"
                >
                  <label className="flex flex-col gap-1">
                    <span className="font-label text-[11px] text-on-surface-muted">Display Name</span>
                    <input
                      type="text"
                      required
                      maxLength={80}
                      value={draftName}
                      onChange={(e) => setDraftName(e.target.value)}
                      className="min-h-[38px] rounded-[10px] bg-surface-low border border-outline-subtle px-3 py-1.5 text-[13px] text-on-surface focus:outline-none focus:border-accent"
                    />
                  </label>

                  <label className="flex flex-col gap-1">
                    <span className="font-label text-[11px] text-on-surface-muted">Primary Goal</span>
                    <input
                      type="text"
                      required
                      maxLength={80}
                      value={draftGoal}
                      onChange={(e) => setDraftGoal(e.target.value)}
                      className="min-h-[38px] rounded-[10px] bg-surface-low border border-outline-subtle px-3 py-1.5 text-[13px] text-on-surface focus:outline-none focus:border-accent"
                    />
                  </label>

                  <div className="flex flex-col gap-1">
                    <span className="font-label text-[11px] text-on-surface-muted">Experience Level</span>
                    <div className="grid grid-cols-3 gap-1.5">
                      {EXPERIENCE_LEVELS.map((lvl) => (
                        <button
                          key={lvl}
                          type="button"
                          onClick={() => setDraftExp(lvl)}
                          className={`min-h-[36px] rounded-[10px] border font-label text-[12px] font-medium ${
                            draftExp === lvl
                              ? "bg-accent-muted border-accent text-on-accent-muted"
                              : "bg-surface-low border-outline-subtle text-on-surface"
                          }`}
                        >
                          {lvl}
                        </button>
                      ))}
                    </div>
                  </div>

                  <label className="flex flex-col gap-1">
                    <span className="font-label text-[11px] text-on-surface-muted">Available Equipment</span>
                    <input
                      type="text"
                      required
                      maxLength={120}
                      value={draftEquipSummary}
                      onChange={(e) => setDraftEquipSummary(e.target.value)}
                      className="min-h-[38px] rounded-[10px] bg-surface-low border border-outline-subtle px-3 py-1.5 text-[13px] text-on-surface focus:outline-none focus:border-accent"
                    />
                  </label>

                  <div className="grid grid-cols-2 gap-2">
                    <label className="flex flex-col gap-1">
                      <span className="font-label text-[11px] text-on-surface-muted">Days / Week</span>
                      <select
                        value={draftFreq}
                        onChange={(e) => setDraftFreq(Number(e.target.value))}
                        className="min-h-[38px] rounded-[10px] bg-surface-low border border-outline-subtle px-2.5 text-[13px] text-on-surface focus:outline-none focus:border-accent"
                      >
                        {[1, 2, 3, 4, 5, 6, 7].map((d) => (
                          <option key={d} value={d}>
                            {d} days / week
                          </option>
                        ))}
                      </select>
                    </label>

                    <label className="flex flex-col gap-1">
                      <span className="font-label text-[11px] text-on-surface-muted">Session Length</span>
                      <select
                        value={draftDuration}
                        onChange={(e) => setDraftDuration(Number(e.target.value))}
                        className="min-h-[38px] rounded-[10px] bg-surface-low border border-outline-subtle px-2.5 text-[13px] text-on-surface focus:outline-none focus:border-accent"
                      >
                        {[30, 45, 60, 75, 90].map((m) => (
                          <option key={m} value={m}>
                            {m} min
                          </option>
                        ))}
                      </select>
                    </label>
                  </div>

                  <label className="flex flex-col gap-1">
                    <span className="font-label text-[11px] text-on-surface-muted">
                      Injuries &amp; Limitations
                    </span>
                    <textarea
                      rows={2}
                      maxLength={500}
                      value={draftInjuries}
                      onChange={(e) => setDraftInjuries(e.target.value)}
                      placeholder="e.g. left shoulder sensitivity, lower back stiffness"
                      className="rounded-[10px] bg-surface-low border border-outline-subtle px-3 py-2 text-[13px] text-on-surface placeholder:text-on-surface-muted focus:outline-none focus:border-accent resize-none"
                    />
                  </label>

                  <button
                    type="submit"
                    className="w-full min-h-[42px] rounded-full bg-accent text-on-accent font-label text-[13px] font-semibold hover:bg-on-accent-muted transition-colors"
                  >
                    Save Blueprint Changes
                  </button>
                </form>
              )}
            </section>
          )}

          {/* Section 1: Permanent Profile */}
          <section className="flex flex-col gap-2" aria-labelledby="profile-heading">
            <div className="flex items-center justify-between gap-2">
              <h2
                id="profile-heading"
                className="font-title text-[13px] font-semibold text-on-surface-muted uppercase tracking-wider"
              >
                Permanent Profile
              </h2>
              <button
                type="button"
                onClick={() => setEditingProfile((prev) => !prev)}
                className="inline-flex items-center gap-1 min-h-[32px] px-2.5 rounded-full text-on-surface-muted hover:text-on-surface font-label text-[12px] transition-colors"
              >
                <Icon name={editingProfile ? "check" : "edit"} className="text-[16px]" />
                <span>{editingProfile ? "Done" : "Edit"}</span>
              </button>
            </div>

            <article className="w-full rounded-[16px] bg-surface-card border border-outline-subtle divide-y divide-outline-subtle">
              {/* Goals */}
              <div className="p-4 flex items-start gap-3">
                <Icon name="flag" className="text-[20px] text-accent mt-0.5 shrink-0" />
                <div className="min-w-0 flex-1">
                  <h3 className="font-label text-[12px] text-on-surface-muted">Goals</h3>
                  {!editingProfile ? (
                    <p className="font-body text-[15px] text-on-surface mt-0.5 text-pretty">
                      {profile.goals.length > 0 ? profile.goals.join(" · ") : "None set"}
                    </p>
                  ) : (
                    <div className="mt-2 flex flex-col gap-2">
                      {profile.goals.map((g, i) => (
                        <div key={i} className="flex items-center justify-between gap-2 bg-surface-low rounded-[10px] px-2.5 py-1.5">
                          <span className="font-body text-[13px] text-on-surface">{g}</span>
                          <button
                            type="button"
                            onClick={() => handleRemoveProfileItem("goals", i)}
                            aria-label={`Remove goal ${g}`}
                            className="text-on-surface-muted hover:text-danger"
                          >
                            <Icon name="close" className="text-[16px]" />
                          </button>
                        </div>
                      ))}
                      <div className="flex items-center gap-1.5">
                        <input
                          type="text"
                          value={newGoal}
                          onChange={(e) => setNewGoal(e.target.value)}
                          placeholder="Add goal..."
                          className="flex-1 min-h-[36px] rounded-[10px] bg-surface-low border border-outline-subtle px-2.5 py-1 text-[13px] text-on-surface placeholder:text-on-surface-muted focus:outline-none focus:border-accent"
                        />
                        <button
                          type="button"
                          onClick={() =>
                            handleAddProfileItem("goals", newGoal, () => setNewGoal(""))
                          }
                          className="min-h-[36px] px-3 rounded-[10px] bg-accent text-on-accent font-label text-[12px] font-semibold"
                        >
                          Add
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              </div>

              {/* Injuries & Guardrails */}
              <div className="p-4 flex items-start gap-3">
                <Icon name="healing" className="text-[20px] text-danger mt-0.5 shrink-0" />
                <div className="min-w-0 flex-1">
                  <h3 className="font-label text-[12px] text-on-surface-muted">
                    Injuries &amp; Guardrails
                  </h3>
                  {!editingProfile ? (
                    <p className="font-body text-[15px] text-on-surface mt-0.5 text-pretty">
                      {profile.injuries_or_limits.length > 0
                        ? profile.injuries_or_limits.join("; ")
                        : "None set"}
                    </p>
                  ) : (
                    <div className="mt-2 flex flex-col gap-2">
                      {profile.injuries_or_limits.map((inj, i) => (
                        <div key={i} className="flex items-center justify-between gap-2 bg-surface-low rounded-[10px] px-2.5 py-1.5">
                          <span className="font-body text-[13px] text-on-surface">{inj}</span>
                          <button
                            type="button"
                            onClick={() => handleRemoveProfileItem("injuries_or_limits", i)}
                            aria-label={`Remove injury ${inj}`}
                            className="text-on-surface-muted hover:text-danger"
                          >
                            <Icon name="close" className="text-[16px]" />
                          </button>
                        </div>
                      ))}
                      <div className="flex items-center gap-1.5">
                        <input
                          type="text"
                          value={newInjury}
                          onChange={(e) => setNewInjury(e.target.value)}
                          placeholder="Add injury or limit..."
                          className="flex-1 min-h-[36px] rounded-[10px] bg-surface-low border border-outline-subtle px-2.5 py-1 text-[13px] text-on-surface placeholder:text-on-surface-muted focus:outline-none focus:border-accent"
                        />
                        <button
                          type="button"
                          onClick={() =>
                            handleAddProfileItem("injuries_or_limits", newInjury, () =>
                              setNewInjury("")
                            )
                          }
                          className="min-h-[36px] px-3 rounded-[10px] bg-accent text-on-accent font-label text-[12px] font-semibold"
                        >
                          Add
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              </div>

              {/* Equipment */}
              <div className="p-4 flex items-start gap-3">
                <Icon name="fitness_center" className="text-[20px] text-info mt-0.5 shrink-0" />
                <div className="min-w-0 flex-1">
                  <h3 className="font-label text-[12px] text-on-surface-muted">Equipment</h3>
                  {!editingProfile ? (
                    <p className="font-body text-[15px] text-on-surface mt-0.5 text-pretty">
                      {profile.equipment.length > 0
                        ? profile.equipment.join(", ")
                        : "None set"}
                    </p>
                  ) : (
                    <div className="mt-2 flex flex-col gap-2">
                      {profile.equipment.map((eq, i) => (
                        <div key={i} className="flex items-center justify-between gap-2 bg-surface-low rounded-[10px] px-2.5 py-1.5">
                          <span className="font-body text-[13px] text-on-surface">{eq}</span>
                          <button
                            type="button"
                            onClick={() => handleRemoveProfileItem("equipment", i)}
                            aria-label={`Remove equipment ${eq}`}
                            className="text-on-surface-muted hover:text-danger"
                          >
                            <Icon name="close" className="text-[16px]" />
                          </button>
                        </div>
                      ))}
                      <div className="flex items-center gap-1.5">
                        <input
                          type="text"
                          value={newEquip}
                          onChange={(e) => setNewEquip(e.target.value)}
                          placeholder="Add equipment..."
                          className="flex-1 min-h-[36px] rounded-[10px] bg-surface-low border border-outline-subtle px-2.5 py-1 text-[13px] text-on-surface placeholder:text-on-surface-muted focus:outline-none focus:border-accent"
                        />
                        <button
                          type="button"
                          onClick={() =>
                            handleAddProfileItem("equipment", newEquip, () => setNewEquip(""))
                          }
                          className="min-h-[36px] px-3 rounded-[10px] bg-accent text-on-accent font-label text-[12px] font-semibold"
                        >
                          Add
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </article>
          </section>

          {/* Section 2: Active Temporary Context */}
          <section className="flex flex-col gap-2" aria-labelledby="context-heading">
            <div className="flex items-center justify-between gap-2">
              <h2
                id="context-heading"
                className="font-title text-[13px] font-semibold text-on-surface-muted uppercase tracking-wider"
              >
                Active Temporary Context
              </h2>
              <span className="font-metric text-[12px] text-on-surface-muted tabular-nums">
                {activeTempContext.length} active
              </span>
            </div>

            <article className="w-full rounded-[16px] bg-surface-card border border-outline-subtle divide-y divide-outline-subtle">
              {activeTempContext.length === 0 ? (
                <div className="p-4 text-[13px] text-on-surface-muted">
                  No active temporary notes. Expired events are automatically hidden from your coach.
                </div>
              ) : (
                activeTempContext.map((item, idx) => (
                  <div
                    key={item.id}
                    className="p-4 flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <p className="font-title text-[15px] font-semibold text-on-surface">
                        {item.note}
                      </p>
                      <p className="font-body text-[12px] text-on-surface-muted mt-0.5">
                        Auto-expires {formatMonthDay(item.expires_at)}
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <label
                        className={`inline-flex items-center gap-1 min-h-[36px] px-2.5 py-1 rounded-full border font-metric text-[12px] tabular-nums cursor-pointer ${
                          idx === 0
                            ? "bg-info-container border-outline-subtle text-on-info-container"
                            : "bg-surface-high border-outline-subtle text-on-surface"
                        }`}
                      >
                        <Icon name="event" className="text-[14px]" />
                        <input
                          type="date"
                          aria-label={`Expiration date for ${item.note}`}
                          value={item.expires_at}
                          min={getTodayISO()}
                          onChange={(e) => {
                            if (e.target.value) {
                              onUpdateTempExpiry(item.id, e.target.value);
                            }
                          }}
                          className="bg-transparent border-0 p-0 w-[108px] font-metric text-[12px] focus:outline-none focus:ring-0"
                        />
                      </label>
                      <button
                        type="button"
                        aria-label={`Remove ${item.note}`}
                        onClick={() => onDeleteTempContext(item.id)}
                        className="inline-flex items-center justify-center w-9 h-9 rounded-full text-on-surface-muted hover:text-on-surface hover:bg-surface-high transition-colors"
                      >
                        <Icon name="close" className="text-[18px]" />
                      </button>
                    </div>
                  </div>
                ))
              )}

              {/* Quick add temporary note */}
              <form onSubmit={handleAddTemp} className="p-3 flex items-center gap-2">
                <input
                  type="text"
                  value={newTempNote}
                  onChange={(e) => setNewTempNote(e.target.value)}
                  placeholder="Add short-term note (e.g. tight calf)"
                  className="flex-1 min-h-[38px] rounded-[10px] bg-surface-low border border-outline-subtle px-3 py-1.5 text-[13px] text-on-surface placeholder:text-on-surface-muted focus:outline-none focus:border-accent"
                />
                <input
                  type="date"
                  aria-label="New note expiration date"
                  value={newTempExpiry}
                  min={getTodayISO()}
                  onChange={(e) => setNewTempExpiry(e.target.value)}
                  className="min-h-[38px] rounded-[10px] bg-surface-low border border-outline-subtle px-2 py-1 font-metric text-[12px] text-on-surface focus:outline-none focus:border-accent"
                />
                <button
                  type="submit"
                  className="min-h-[38px] px-3 rounded-[10px] bg-surface-high border border-outline-subtle text-on-surface hover:bg-surface-highest font-label text-[12px] font-semibold"
                >
                  Add
                </button>
              </form>
            </article>
          </section>

          {/* Section 3: Recent Workouts Log & Streak */}
          <section className="flex flex-col gap-2" aria-labelledby="workouts-heading">
            <div className="flex items-center justify-between gap-2">
              <h2
                id="workouts-heading"
                className="font-title text-[13px] font-semibold text-on-surface-muted uppercase tracking-wider"
              >
                Recent Workouts
              </h2>
              <div className="flex items-center gap-1.5">
                {onOpenProgress && (
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onOpenProgress();
                    }}
                    className="inline-flex items-center gap-1 min-h-[32px] px-2.5 py-1 rounded-full bg-surface-card border border-outline-subtle text-on-surface font-label text-[12px] font-medium hover:bg-surface-high transition-colors"
                  >
                    <Icon name="trending_up" className="text-[15px] text-accent" />
                    <span>PRs</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenCalendar();
                  }}
                  className="inline-flex items-center gap-1.5 min-h-[32px] px-2.5 py-1 rounded-full bg-surface-card border border-outline-subtle text-on-surface font-label text-[12px] font-medium hover:bg-surface-high transition-colors"
                >
                  <Icon name="calendar_month" className="text-[15px] text-accent" />
                  <span>Calendar · {streaks.currentStreak}d streak</span>
                </button>
              </div>
            </div>

            <div className="flex flex-col gap-3">
              {workoutHistory.length === 0 ? (
                <div className="rounded-[16px] bg-surface-card border border-outline-subtle p-4 text-[13px] text-on-surface-muted">
                  No completed workouts logged yet.
                </div>
              ) : (
                workoutHistory.map((entry) => (
                  <article
                    key={entry.id}
                    className="w-full rounded-[16px] bg-surface-card border border-outline-subtle p-4 flex flex-col gap-2"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="font-title text-[16px] font-semibold text-on-surface">
                        {entry.title}
                      </h3>
                      <span className="font-metric text-[12px] text-on-surface-muted tabular-nums shrink-0">
                        {formatHeaderDate(entry.date)}
                      </span>
                    </div>
                    {entry.exercises.length > 0 && (
                      <div className="flex flex-wrap gap-x-3 gap-y-1 text-[12px] font-metric text-on-surface-muted tabular-nums">
                        {entry.exercises.map((ex, i) => (
                          <span key={i}>
                            {ex.name} ({ex.sets_completed}/{ex.total_sets}
                            {Number(ex.top_weight) > 0
                              ? ` @ ${ex.top_weight} ${entry.unit}`
                              : ""}
                            )
                          </span>
                        ))}
                      </div>
                    )}
                    {entry.reflection && (
                      <p className="font-body text-[13px] text-on-surface-muted text-pretty">
                        {entry.reflection}
                      </p>
                    )}
                  </article>
                ))
              )}
            </div>
          </section>

          {/* Guest Reset Demo Data */}
          {isGuest && (
            <section className="pt-2 border-t border-outline-subtle">
              {!confirmReset ? (
                <button
                  type="button"
                  onClick={() => setConfirmReset(true)}
                  className="w-full min-h-[44px] px-4 py-2 rounded-full bg-surface-card border border-outline-subtle text-on-surface-muted hover:text-danger hover:border-danger/50 font-label text-[13px] font-medium transition-colors"
                >
                  Reset Guest Demo Data
                </button>
              ) : (
                <div className="rounded-[16px] bg-surface-card border border-danger/40 p-3 flex items-center justify-between gap-2">
                  <span className="font-body text-[13px] text-on-surface">
                    Restore initial sample profile &amp; logs?
                  </span>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => setConfirmReset(false)}
                      className="min-h-[36px] px-3 rounded-full bg-surface-high text-on-surface font-label text-[12px]"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        onResetDemoData();
                        setConfirmReset(false);
                      }}
                      className="min-h-[36px] px-3 rounded-full bg-danger-container text-on-danger-container font-label text-[12px] font-semibold"
                    >
                      Reset
                    </button>
                  </div>
                </div>
              )}
            </section>
          )}
        </div>
      </aside>
    </>
  );
};
