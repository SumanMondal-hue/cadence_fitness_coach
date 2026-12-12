import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Icon } from "./Icon";
import { ExerciseThumbnail } from "./ExerciseThumbnail";
import { formatHeaderDate, getTodayISO } from "../storage";
import {
  calculateProgressiveOverloadTarget,
  computeExercisePRs,
  detectLiveSetPR,
  formatWeightNumber,
} from "../utils/progression";
import {
  playRestCompleteAlert,
  stopRestVibration,
  unlockRestAudio,
} from "../utils/restAlert";
import type {
  ActiveExercise,
  ActiveWorkout,
  CoachAttachedContext,
  SessionEffort,
  Settings,
  WeightUnit,
  WorkoutHistoryEntry,
} from "../types";

interface ActiveWorkoutViewProps {
  workout: ActiveWorkout | null;
  unit: WeightUnit;
  workoutHistory: WorkoutHistoryEntry[];
  primaryGoal?: string;
  restDurationSec: number;
  autoStartRest: boolean;
  restSoundEnabled: boolean;
  restVibrationEnabled: boolean;
  keepScreenAwake?: boolean;
  showRpeColumn?: boolean;
  onUpdateRestSettings: (
    patch: Partial<
      Pick<
        Settings,
        | "rest_duration_sec"
        | "auto_start_rest"
        | "rest_sound_enabled"
        | "rest_vibration_enabled"
      >
    >
  ) => void;
  onToggleSet: (exerciseId: string, setIndex: number) => void;
  onUpdateSetField: (
    exerciseId: string,
    setIndex: number,
    field: "weight" | "reps" | "rpe",
    value: string
  ) => void;
  onApplyOverloadTarget: (exerciseId: string, weightStr: string, repsStr: string) => void;
  onOpenVideoSheet: (exercise: ActiveExercise) => void;
  onOpenSwapSheet: (exercise: ActiveExercise) => void;
  onOpenFormCheckSheet: (exercise: ActiveExercise) => void;
  onFinishWorkout: (reflection: string, effort: SessionEffort) => void;
  onGoToCoach: () => void;
  onOpenCalendar?: () => void;
  onBackToWeek?: () => void;
  onModifyWithCoach?: (context: CoachAttachedContext) => void;
}

const TIMER_PRESETS = [30, 60, 90, 120] as const;

export const ActiveWorkoutView: React.FC<ActiveWorkoutViewProps> = ({
  workout,
  unit,
  workoutHistory,
  primaryGoal,
  restDurationSec,
  autoStartRest,
  restSoundEnabled,
  restVibrationEnabled,
  keepScreenAwake = true,
  showRpeColumn = false,
  onUpdateRestSettings,
  onToggleSet,
  onUpdateSetField,
  onApplyOverloadTarget,
  onOpenVideoSheet,
  onOpenSwapSheet,
  onOpenFormCheckSheet,
  onFinishWorkout,
  onGoToCoach,
  onOpenCalendar,
  onBackToWeek,
  onModifyWithCoach,
}) => {
  const [timerSec, setTimerSec] = useState<number>(restDurationSec);
  const [timerRunning, setTimerRunning] = useState<boolean>(false);
  const [restDoneAlert, setRestDoneAlert] = useState<boolean>(false);
  const [nextRestTarget, setNextRestTarget] = useState<string | null>(null);
  const [showTimerControls, setShowTimerControls] = useState<boolean>(false);
  const [testAlertPing, setTestAlertPing] = useState<boolean>(false);

  const [finishOpen, setFinishOpen] = useState<boolean>(false);
  const [reflection, setReflection] = useState<string>("");
  const [sessionEffort, setSessionEffort] = useState<SessionEffort>("solid");

  const prRecords = useMemo(
    () => computeExercisePRs(workoutHistory, unit),
    [workoutHistory, unit]
  );

  const endTimeRef = useRef<number | null>(null);
  const hasAlertedRef = useRef<boolean>(false);
  const soundRef = useRef<boolean>(restSoundEnabled);
  const vibrateRef = useRef<boolean>(restVibrationEnabled);

  useEffect(() => {
    soundRef.current = restSoundEnabled;
  }, [restSoundEnabled]);

  useEffect(() => {
    vibrateRef.current = restVibrationEnabled;
  }, [restVibrationEnabled]);

  useEffect(() => {
    if (!keepScreenAwake || !workout) return;
    let sentinel: { release?: () => Promise<void> } | null = null;
    let cancelled = false;
    const req = (navigator as unknown as { wakeLock?: { request: (type: "screen") => Promise<{ release?: () => Promise<void> }> } }).wakeLock;
    if (req?.request) {
      req
        .request("screen")
        .then((s) => {
          if (cancelled) {
            s.release?.().catch(() => undefined);
          } else {
            sentinel = s;
          }
        })
        .catch(() => undefined);
    }
    return () => {
      cancelled = true;
      sentinel?.release?.().catch(() => undefined);
    };
  }, [keepScreenAwake, workout]);

  useEffect(() => {
    if (!timerRunning && !restDoneAlert) {
      setTimerSec(restDurationSec);
    }
  }, [restDurationSec, timerRunning, restDoneAlert]);

  const completeCountdown = useCallback(() => {
    endTimeRef.current = null;
    setTimerRunning(false);
    setTimerSec(0);
    if (!hasAlertedRef.current) {
      hasAlertedRef.current = true;
      setRestDoneAlert(true);
      playRestCompleteAlert({
        sound: soundRef.current,
        vibrate: vibrateRef.current,
      });
    }
  }, []);

  useEffect(() => {
    if (!timerRunning) return;

    const syncRemaining = () => {
      if (endTimeRef.current === null) return;
      const remaining = Math.max(
        0,
        Math.ceil((endTimeRef.current - Date.now()) / 1000)
      );
      if (remaining <= 0) {
        completeCountdown();
      } else {
        setTimerSec(remaining);
      }
    };

    syncRemaining();
    const id = window.setInterval(syncRemaining, 250);
    const onVisibility = () => {
      if (document.visibilityState === "visible") {
        syncRemaining();
      }
    };
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      window.clearInterval(id);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [timerRunning, completeCountdown]);

  useEffect(() => {
    return () => {
      stopRestVibration();
    };
  }, []);

  const startCountdown = useCallback(
    (durationSec: number, targetLabel?: string | null) => {
      const clamped = Math.max(1, Math.round(durationSec));
      unlockRestAudio();
      stopRestVibration();
      hasAlertedRef.current = false;
      setRestDoneAlert(false);
      if (targetLabel !== undefined) {
        setNextRestTarget(targetLabel);
      }
      endTimeRef.current = Date.now() + clamped * 1000;
      setTimerSec(clamped);
      setTimerRunning(true);
    },
    []
  );

  const stopAndResetTimer = useCallback(
    (clearTarget = true) => {
      stopRestVibration();
      endTimeRef.current = null;
      hasAlertedRef.current = false;
      setTimerRunning(false);
      setRestDoneAlert(false);
      setTimerSec(restDurationSec);
      if (clearTarget) {
        setNextRestTarget(null);
      }
    },
    [restDurationSec]
  );

  const formatTimer = (sec: number) => {
    const m = Math.floor(sec / 60);
    const s = String(sec % 60).padStart(2, "0");
    return `${m}:${s}`;
  };

  const handleToggleTimer = () => {
    unlockRestAudio();
    stopRestVibration();
    if (timerRunning) {
      const remaining =
        endTimeRef.current !== null
          ? Math.max(1, Math.ceil((endTimeRef.current - Date.now()) / 1000))
          : timerSec;
      endTimeRef.current = null;
      setTimerSec(remaining);
      setTimerRunning(false);
      return;
    }
    if (timerSec <= 0 || restDoneAlert) {
      startCountdown(restDurationSec);
      return;
    }
    startCountdown(timerSec);
  };

  const handleSelectPreset = (sec: number) => {
    onUpdateRestSettings({ rest_duration_sec: sec });
    startCountdown(sec);
  };

  const handleAdjustTimer = (deltaSec: number) => {
    unlockRestAudio();
    if (timerRunning && endTimeRef.current !== null) {
      const currentRemaining = Math.max(
        0,
        Math.ceil((endTimeRef.current - Date.now()) / 1000)
      );
      const next = Math.max(5, currentRemaining + deltaSec);
      endTimeRef.current = Date.now() + next * 1000;
      setTimerSec(next);
      return;
    }
    if ((timerSec <= 0 || restDoneAlert) && deltaSec > 0) {
      startCountdown(deltaSec);
      return;
    }
    setRestDoneAlert(false);
    setTimerSec((prev) => Math.max(5, prev + deltaSec));
  };

  const handleTestAlert = () => {
    unlockRestAudio();
    playRestCompleteAlert({
      sound: restSoundEnabled,
      vibrate: restVibrationEnabled,
    });
    setTestAlertPing(true);
    window.setTimeout(() => setTestAlertPing(false), 1200);
  };

  if (!workout) {
    return (
      <div className="flex flex-col min-h-screen bg-surface pb-24">
        <header className="sticky top-0 z-30 bg-surface-low border-b border-outline-subtle">
          <div className="max-w-4xl mx-auto px-4 py-3 flex items-center justify-between">
            <div>
              <h1 className="font-headline text-[20px] font-semibold text-on-surface">
                Active Workout
              </h1>
              <p className="font-label text-[12px] text-on-surface-muted">
                {formatHeaderDate(getTodayISO())} · No session locked
              </p>
            </div>
          </div>
        </header>

        <main className="flex-1 max-w-4xl mx-auto w-full px-4 flex flex-col items-center justify-center text-center gap-4">
          <div className="w-16 h-16 rounded-full bg-surface-card border border-outline-subtle flex items-center justify-center">
            <Icon name="fitness_center" className="text-[28px] text-accent" />
          </div>
          <div className="max-w-xs">
            <h2 className="font-headline text-[20px] font-semibold text-on-surface">
              No Locked Workout Yet
            </h2>
            <p className="font-body text-[14px] text-on-surface-muted mt-1.5">
              Ask your Coach to plan today’s session, then tap Lock In Workout to start logging sets.
            </p>
          </div>
          <button
            type="button"
            onClick={onGoToCoach}
            className="inline-flex items-center justify-center gap-2 min-h-[48px] px-6 py-2.5 rounded-full bg-accent text-on-accent font-label text-[14px] font-semibold hover:bg-on-accent-muted transition-colors"
          >
            <Icon name="forum" className="text-[18px]" />
            <span>Plan with Coach</span>
          </button>
        </main>
      </div>
    );
  }

  const totalSets = workout.exercises.reduce(
    (sum, ex) => sum + ex.completed_sets.length,
    0
  );
  const doneSets = workout.exercises.reduce(
    (sum, ex) => sum + ex.completed_sets.filter((s) => s.done).length,
    0
  );
  const progressPct = totalSets > 0 ? Math.round((doneSets / totalSets) * 100) : 0;

  const findNextSetLabel = (completedExerciseId: string, completedSetIdx: number): string | null => {
    const currentExercise = workout.exercises.find((e) => e.id === completedExerciseId);
    if (currentExercise) {
      const nextInSame = currentExercise.completed_sets.findIndex(
        (s, i) => i !== completedSetIdx && !s.done
      );
      if (nextInSame !== -1) {
        return `Set ${nextInSame + 1} · ${currentExercise.name}`;
      }
    }

    const currentExIdx = workout.exercises.findIndex((e) => e.id === completedExerciseId);
    const orderedExercises = [
      ...workout.exercises.slice(currentExIdx + 1),
      ...workout.exercises.slice(0, Math.max(0, currentExIdx)),
    ];
    for (const ex of orderedExercises) {
      const nextIdx = ex.completed_sets.findIndex((s) => !s.done);
      if (nextIdx !== -1) {
        return `Set ${nextIdx + 1} · ${ex.name}`;
      }
    }
    return null;
  };

  const handleConfirmFinish = (e: React.FormEvent) => {
    e.preventDefault();
    stopAndResetTimer(true);
    onFinishWorkout(reflection.trim(), sessionEffort);
    setReflection("");
    setSessionEffort("solid");
    setFinishOpen(false);
  };

  return (
    <div className="flex flex-col min-h-screen bg-surface">
      {/* Sticky Workout Header + Rest Timer + Progress Bar */}
      <header className="sticky top-0 z-30 bg-surface-low border-b border-outline-subtle">
        <div className="max-w-4xl mx-auto w-full">
          <div className="px-4 pt-3 pb-2 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5 min-w-0">
              {onBackToWeek && (
                <button
                  type="button"
                  onClick={onBackToWeek}
                  aria-label="Back to full week"
                  className="inline-flex items-center justify-center w-9 h-9 rounded-full bg-surface-card border border-outline-subtle text-on-surface hover:bg-surface-high transition-colors shrink-0"
                >
                  <Icon name="arrow_back" className="text-[18px]" />
                </button>
              )}
              <div className="min-w-0">
                <h1 className="font-headline text-[18px] sm:text-[20px] leading-[24px] font-semibold text-on-surface truncate">
                  {workout.title}
                </h1>
                {onOpenCalendar ? (
                  <button
                    type="button"
                    onClick={onOpenCalendar}
                    className="inline-flex items-center gap-1 font-label text-[12px] text-on-surface-muted hover:text-accent transition-colors text-left"
                  >
                    <Icon name="calendar_today" className="text-[12px] text-accent" />
                    <span>
                      {formatHeaderDate(workout.date)} ·{" "}
                      {workout.status === "locked" ? "Locked" : "Draft"}
                    </span>
                  </button>
                ) : (
                  <p className="font-label text-[12px] text-on-surface-muted">
                    {formatHeaderDate(workout.date)} ·{" "}
                    {workout.status === "locked" ? "Locked" : "Draft"}
                  </p>
                )}
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              {/* Interactive Rest Timer Pill */}
              <div
                className={`inline-flex items-center rounded-full border overflow-hidden transition-colors ${
                  restDoneAlert
                    ? "bg-accent border-accent text-on-accent"
                    : timerRunning
                    ? "bg-accent-muted border-accent text-on-accent-muted"
                    : "bg-surface-card border-outline text-on-surface"
                }`}
              >
                <button
                  type="button"
                  onClick={handleToggleTimer}
                  aria-label={
                    restDoneAlert
                      ? "Restart rest timer"
                      : timerRunning
                      ? "Pause rest timer"
                      : "Start rest timer"
                  }
                  className="inline-flex items-center gap-1.5 min-h-[36px] pl-3 pr-2 py-1 font-metric text-[12px] font-semibold tabular-nums whitespace-nowrap hover:bg-black/10 transition-colors duration-100"
                >
                  <Icon
                    name={
                      restDoneAlert
                        ? "notifications_active"
                        : timerRunning
                        ? "pause"
                        : "timer"
                    }
                    className={`text-[16px] ${
                      restDoneAlert ? "animate-bounce" : timerRunning ? "text-accent" : ""
                    }`}
                  />
                  <span>
                    {restDoneAlert
                      ? "Rest Done!"
                      : timerRunning
                      ? `Rest ${formatTimer(timerSec)}`
                      : timerSec !== restDurationSec && timerSec > 0
                      ? `Paused ${formatTimer(timerSec)}`
                      : `Rest ${formatTimer(timerSec)}`}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => setShowTimerControls((p) => !p)}
                  aria-label="Rest timer presets and alerts"
                  aria-expanded={showTimerControls}
                  className="inline-flex items-center justify-center min-h-[36px] pr-2.5 pl-1 hover:bg-black/10 transition-colors duration-100"
                >
                  <Icon
                    name={showTimerControls ? "expand_less" : "tune"}
                    className="text-[15px]"
                  />
                </button>
              </div>

              {/* Finish Button */}
              <button
                type="button"
                onClick={() => setFinishOpen(true)}
                className="inline-flex items-center justify-center min-h-[36px] px-3 py-1 rounded-full bg-surface-high border border-outline-subtle text-on-surface font-label text-[12px] font-medium hover:bg-surface-highest transition-colors duration-100"
              >
                Finish
              </button>
            </div>
          </div>

          {/* Expandable Rest Timer Presets & Alert Controls */}
          {showTimerControls && (
            <div className="px-4 pb-2.5 pt-1 flex flex-col gap-2 border-t border-outline-subtle/60">
              <div className="flex items-center justify-between gap-1.5 flex-wrap">
                <span className="font-label text-[12px] text-on-surface-muted">
                  Duration
                </span>
                <div className="flex items-center gap-1.5 flex-wrap">
                  {TIMER_PRESETS.map((sec) => (
                    <button
                      key={sec}
                      type="button"
                      onClick={() => handleSelectPreset(sec)}
                      className={`min-h-[32px] px-2.5 py-1 rounded-full font-metric text-[12px] border transition-colors duration-100 ${
                        restDurationSec === sec
                          ? "bg-accent-muted border-accent text-on-accent-muted"
                          : "bg-surface-card border-outline-subtle text-on-surface hover:bg-surface-high"
                      }`}
                    >
                      {sec}s
                    </button>
                  ))}
                  <button
                    type="button"
                    onClick={() => handleAdjustTimer(-15)}
                    className="min-h-[32px] px-2.5 py-1 rounded-full bg-surface-card border border-outline-subtle text-on-surface font-metric text-[12px] hover:bg-surface-high"
                  >
                    -15s
                  </button>
                  <button
                    type="button"
                    onClick={() => handleAdjustTimer(15)}
                    className="min-h-[32px] px-2.5 py-1 rounded-full bg-surface-card border border-outline-subtle text-on-surface font-metric text-[12px] hover:bg-surface-high"
                  >
                    +15s
                  </button>
                  <button
                    type="button"
                    onClick={() => stopAndResetTimer(true)}
                    className="min-h-[32px] px-2.5 py-1 rounded-full bg-surface-card border border-outline-subtle text-on-surface-muted hover:text-on-surface font-label text-[12px]"
                  >
                    Reset
                  </button>
                </div>
              </div>

              <div className="flex items-center justify-between gap-1.5 flex-wrap">
                <div className="flex items-center gap-1.5 flex-wrap">
                  <button
                    type="button"
                    aria-pressed={autoStartRest}
                    onClick={() =>
                      onUpdateRestSettings({ auto_start_rest: !autoStartRest })
                    }
                    className={`inline-flex items-center gap-1 min-h-[32px] px-2.5 py-1 rounded-full border font-label text-[12px] font-medium transition-colors ${
                      autoStartRest
                        ? "bg-accent-muted border-accent text-on-accent-muted"
                        : "bg-surface-card border-outline-subtle text-on-surface-muted"
                    }`}
                  >
                    <Icon name="autorenew" className="text-[14px]" />
                    <span>Auto-start {autoStartRest ? "On" : "Off"}</span>
                  </button>

                  <button
                    type="button"
                    aria-pressed={restSoundEnabled}
                    onClick={() => {
                      unlockRestAudio();
                      onUpdateRestSettings({ rest_sound_enabled: !restSoundEnabled });
                    }}
                    className={`inline-flex items-center gap-1 min-h-[32px] px-2.5 py-1 rounded-full border font-label text-[12px] font-medium transition-colors ${
                      restSoundEnabled
                        ? "bg-accent-muted border-accent text-on-accent-muted"
                        : "bg-surface-card border-outline-subtle text-on-surface-muted"
                    }`}
                  >
                    <Icon
                      name={restSoundEnabled ? "volume_up" : "volume_off"}
                      className="text-[14px]"
                    />
                    <span>Sound</span>
                  </button>

                  <button
                    type="button"
                    aria-pressed={restVibrationEnabled}
                    onClick={() =>
                      onUpdateRestSettings({
                        rest_vibration_enabled: !restVibrationEnabled,
                      })
                    }
                    className={`inline-flex items-center gap-1 min-h-[32px] px-2.5 py-1 rounded-full border font-label text-[12px] font-medium transition-colors ${
                      restVibrationEnabled
                        ? "bg-accent-muted border-accent text-on-accent-muted"
                        : "bg-surface-card border-outline-subtle text-on-surface-muted"
                    }`}
                  >
                    <Icon name="vibration" className="text-[14px]" />
                    <span>Vibrate</span>
                  </button>
                </div>

                <button
                  type="button"
                  onClick={handleTestAlert}
                  className="inline-flex items-center gap-1 min-h-[32px] px-2.5 py-1 rounded-full bg-surface-high border border-outline-subtle text-on-surface font-label text-[12px] font-medium hover:bg-surface-highest transition-colors"
                >
                  <Icon
                    name="notifications_active"
                    className={`text-[14px] ${testAlertPing ? "text-accent" : ""}`}
                  />
                  <span>{testAlertPing ? "Pinged!" : "Test Alert"}</span>
                </button>
              </div>
            </div>
          )}

          {/* Active Rest Strip or Time's Up Alert Banner */}
          {restDoneAlert ? (
            <div
              role="status"
              aria-live="assertive"
              className="mx-4 mb-2.5 rounded-[12px] bg-accent text-on-accent px-3 py-2 flex items-center justify-between gap-2"
            >
              <div className="flex items-center gap-2 min-w-0">
                <Icon name="notifications_active" className="text-[18px] shrink-0" />
                <div className="min-w-0">
                  <p className="font-label text-[13px] font-bold leading-tight">
                    Rest time is up!
                  </p>
                  <p className="font-body text-[12px] opacity-90 truncate">
                    {nextRestTarget
                      ? `Ready for ${nextRestTarget}`
                      : "Ready for your next set"}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => handleAdjustTimer(30)}
                  className="min-h-[32px] px-2.5 py-1 rounded-full bg-black/15 font-metric text-[12px] font-semibold hover:bg-black/25 transition-colors"
                >
                  +30s
                </button>
                <button
                  type="button"
                  onClick={() => stopAndResetTimer(true)}
                  className="min-h-[32px] px-2.5 py-1 rounded-full bg-surface-lowest text-on-surface font-label text-[12px] font-semibold hover:bg-surface-high transition-colors"
                >
                  Dismiss
                </button>
              </div>
            </div>
          ) : (
            timerRunning && (
              <div className="mx-4 mb-2.5 rounded-[12px] bg-surface-card border border-accent/40 px-3 py-2 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <span className="w-2 h-2 rounded-full bg-accent animate-pulse shrink-0" />
                  <p className="font-body text-[12px] text-on-surface truncate">
                    <span className="font-metric font-semibold text-accent tabular-nums">
                      {formatTimer(timerSec)}
                    </span>{" "}
                    rest
                    {nextRestTarget ? ` · Up next: ${nextRestTarget}` : ""}
                  </p>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => handleAdjustTimer(15)}
                    className="min-h-[28px] px-2 py-0.5 rounded-full bg-surface-high border border-outline-subtle font-metric text-[11px] text-on-surface hover:bg-surface-highest"
                  >
                    +15s
                  </button>
                  <button
                    type="button"
                    onClick={() => stopAndResetTimer(true)}
                    className="min-h-[28px] px-2 py-0.5 rounded-full bg-surface-high border border-outline-subtle font-label text-[11px] text-on-surface-muted hover:text-on-surface"
                  >
                    Skip
                  </button>
                </div>
              </div>
            )
          )}

          {/* Slim Horizontal Progress Bar */}
          <div className="px-4 pb-3 flex items-center gap-3">
            <div
              className="flex-1 h-1.5 rounded-full bg-surface-high overflow-hidden"
              role="progressbar"
              aria-valuenow={doneSets}
              aria-valuemin={0}
              aria-valuemax={totalSets}
            >
              <div
                className="h-full bg-accent rounded-full transition-all duration-150"
                style={{ width: `${progressPct}%` }}
              />
            </div>
            <span className="font-metric text-[12px] text-on-surface-muted tabular-nums shrink-0">
              {doneSets} / {totalSets} sets
            </span>
          </div>
        </div>
      </header>

      {/* Scrollable Exercise Cards */}
      <main className="flex-1 max-w-4xl mx-auto w-full px-4 pt-4 pb-36 grid grid-cols-1 md:grid-cols-2 gap-4 items-start">
        {workout.exercises.map((exercise) => {
          const isTimeBased = exercise.reps.toLowerCase().includes("s") && !exercise.reps.toLowerCase().includes("side");
          const overload = calculateProgressiveOverloadTarget(
            exercise.name,
            exercise.reps,
            exercise.sets,
            workoutHistory,
            unit,
            primaryGoal
          );
          const targetWeightStr =
            overload.targetWeight > 0 ? formatWeightNumber(overload.targetWeight) : "0";
          const uncheckedSets = exercise.completed_sets.filter((s) => !s.done);
          const targetAlreadyApplied =
            uncheckedSets.length > 0 &&
            uncheckedSets.every(
              (s) =>
                (overload.targetWeight <= 0 || s.weight === targetWeightStr) &&
                s.reps === overload.targetRepsInput
            );
          const bestPRHit = exercise.completed_sets
            .filter((s) => s.done)
            .map((s) => detectLiveSetPR(exercise.name, s.weight, s.reps, unit, prRecords))
            .find((hit) => hit !== null);

          return (
            <article
              key={exercise.id}
              className="w-full rounded-[16px] bg-surface-card border border-outline-subtle p-4 flex flex-col gap-3"
            >
              {/* Card Header */}
              <header className="flex items-start justify-between gap-2">
                <div className="flex items-start gap-3 min-w-0">
                  <button
                    type="button"
                    onClick={() => onOpenVideoSheet(exercise)}
                    aria-label={`Watch ${exercise.name} demo`}
                    className="w-14 h-14 rounded-[12px] overflow-hidden shrink-0 block focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                  >
                    <ExerciseThumbnail name={exercise.name} className="w-14 h-14 rounded-[12px]" />
                  </button>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <h2 className="font-title text-[16px] leading-[22px] font-semibold text-on-surface">
                        {exercise.name}
                      </h2>
                      {bestPRHit && (
                        <span className="inline-flex items-center gap-1 text-[11px] font-label font-semibold text-accent">
                          <Icon name="emoji_events" filled className="text-[14px]" />
                          <span>PR</span>
                        </span>
                      )}
                    </div>
                    <p className="font-body text-[13px] leading-[18px] text-on-surface-muted mt-0.5 text-pretty">
                      {exercise.cue}
                    </p>
                  </div>
                </div>
                <span className="font-metric text-[12px] text-on-surface-muted tabular-nums shrink-0">
                  {exercise.sets} × {exercise.reps}
                </span>
              </header>

              {/* Progressive Overload Target Strip */}
              {overload.hasHistory && (
                <div className="rounded-[12px] bg-surface-low border border-outline-subtle px-3 py-2 flex items-center justify-between gap-2.5">
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <Icon
                        name={
                          overload.action === "deload"
                            ? "trending_down"
                            : overload.action === "hold"
                            ? "drag_handle"
                            : "trending_up"
                        }
                        className={`text-[15px] shrink-0 ${
                          overload.action === "deload"
                            ? "text-info"
                            : overload.action === "hold"
                            ? "text-on-surface-muted"
                            : "text-accent"
                        }`}
                      />
                      <span className="font-metric text-[12px] font-medium text-on-surface tabular-nums">
                        {overload.badgeLabel}
                      </span>
                    </div>
                    <p className="font-body text-[11px] text-on-surface-muted mt-0.5 truncate">
                      {overload.reason}
                    </p>
                  </div>

                  {uncheckedSets.length > 0 && (
                    <button
                      type="button"
                      disabled={targetAlreadyApplied}
                      onClick={() =>
                        onApplyOverloadTarget(
                          exercise.id,
                          overload.targetWeight > 0 ? targetWeightStr : "",
                          overload.targetRepsInput
                        )
                      }
                      className={`min-h-[32px] px-3 py-1 rounded-full font-label text-[12px] font-semibold whitespace-nowrap shrink-0 transition-colors ${
                        targetAlreadyApplied
                          ? "bg-accent-muted text-on-accent-muted border border-accent/40 cursor-default"
                          : "bg-accent text-on-accent hover:bg-on-accent-muted"
                      }`}
                    >
                      {targetAlreadyApplied ? "Applied" : "Apply"}
                    </button>
                  )}
                </div>
              )}

              {/* Set-Logging Table */}
              <div>
                <table className="w-full border-separate border-spacing-y-1.5">
                  <thead>
                    <tr className="text-left text-on-surface-muted">
                      <th scope="col" className="pb-0.5 pl-3 font-label text-[12px] font-medium">
                        Set
                      </th>
                      <th scope="col" className="pb-0.5 font-label text-[12px] font-medium">
                        Weight ({unit})
                      </th>
                      <th scope="col" className="pb-0.5 font-label text-[12px] font-medium">
                        {isTimeBased ? "Time" : "Reps"}
                      </th>
                      {showRpeColumn && (
                        <th scope="col" className="pb-0.5 font-label text-[12px] font-medium">
                          RPE
                        </th>
                      )}
                      <th
                        scope="col"
                        className="pb-0.5 pr-2 text-right font-label text-[12px] font-medium"
                      >
                        Done
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {exercise.completed_sets.map((setRow, idx) => {
                      const isDone = setRow.done;
                      const setPR = isDone
                        ? detectLiveSetPR(
                            exercise.name,
                            setRow.weight,
                            setRow.reps,
                            unit,
                            prRecords
                          )
                        : null;
                      const isFirstIncomplete =
                        !isDone &&
                        exercise.completed_sets.findIndex((s) => !s.done) === idx;
                      const rowBg = isDone
                        ? "bg-accent-muted/40"
                        : isFirstIncomplete
                        ? "bg-surface-high"
                        : "bg-surface-low";
                      const textColor = isDone
                        ? "text-on-surface"
                        : isFirstIncomplete
                        ? "text-on-surface"
                        : "text-on-surface-muted";

                      return (
                        <tr key={idx} className={rowBg}>
                          <td
                            className={`py-2 pl-3 rounded-l-[10px] font-metric text-[15px] font-medium tabular-nums ${
                              isDone ? "text-accent" : textColor
                            }`}
                          >
                            <span className="inline-flex items-center gap-1">
                              <span>{idx + 1}</span>
                              {setPR && (
                                <span title={setPR.label} aria-label={setPR.label} className="inline-flex">
                                  <Icon
                                    name="emoji_events"
                                    filled
                                    className="text-[13px] text-accent"
                                  />
                                </span>
                              )}
                            </span>
                          </td>
                          <td className="py-1.5">
                            <div className="inline-flex items-center gap-1">
                              <input
                                type="text"
                                inputMode="decimal"
                                aria-label={`${exercise.name} set ${idx + 1} weight in ${unit}`}
                                value={setRow.weight}
                                onChange={(e) =>
                                  onUpdateSetField(
                                    exercise.id,
                                    idx,
                                    "weight",
                                    e.target.value
                                  )
                                }
                                className={`w-12 bg-transparent border border-transparent focus:border-outline-subtle focus:bg-surface-card rounded-[6px] px-1 py-0.5 font-metric text-[15px] tabular-nums focus:outline-none ${textColor}`}
                              />
                              <span className="font-metric text-[12px] text-on-surface-muted">
                                {unit}
                              </span>
                            </div>
                          </td>
                          <td className="py-1.5">
                            <input
                              type="text"
                              aria-label={`${exercise.name} set ${idx + 1} reps`}
                              value={setRow.reps}
                              onChange={(e) =>
                                onUpdateSetField(
                                  exercise.id,
                                  idx,
                                  "reps",
                                  e.target.value
                                )
                              }
                              className={`w-16 bg-transparent border border-transparent focus:border-outline-subtle focus:bg-surface-card rounded-[6px] px-1 py-0.5 font-metric text-[15px] tabular-nums focus:outline-none ${textColor}`}
                            />
                          </td>
                          {showRpeColumn && (
                            <td className="py-1.5">
                              <input
                                type="number"
                                min={1}
                                max={10}
                                step={0.5}
                                placeholder="—"
                                aria-label={`${exercise.name} set ${idx + 1} RPE`}
                                value={setRow.rpe || ""}
                                onChange={(e) =>
                                  onUpdateSetField(
                                    exercise.id,
                                    idx,
                                    "rpe",
                                    e.target.value
                                  )
                                }
                                className={`w-11 bg-transparent border border-transparent focus:border-outline-subtle focus:bg-surface-card rounded-[6px] px-1 py-0.5 font-metric text-[14px] tabular-nums focus:outline-none ${textColor}`}
                              />
                            </td>
                          )}
                          <td className="py-1.5 pr-2 rounded-r-[10px] text-right">
                            <button
                              type="button"
                              onClick={() => {
                                unlockRestAudio();
                                onToggleSet(exercise.id, idx);
                                if (!isDone) {
                                  const nextTarget = findNextSetLabel(exercise.id, idx);
                                  if (nextTarget && autoStartRest) {
                                    startCountdown(restDurationSec, nextTarget);
                                  } else if (!nextTarget) {
                                    stopAndResetTimer(true);
                                  }
                                }
                              }}
                              aria-label={
                                isDone
                                  ? `Set ${idx + 1} completed`
                                  : `Complete set ${idx + 1}`
                              }
                              className={`inline-flex items-center justify-center w-11 h-10 rounded-[10px] transition-colors duration-100 ${
                                isDone
                                  ? "bg-accent text-on-accent"
                                  : isFirstIncomplete
                                  ? "bg-surface-highest border border-outline text-on-surface-muted hover:border-accent hover:text-accent"
                                  : "bg-surface-card border border-outline-subtle text-on-surface-muted hover:border-accent hover:text-accent"
                              }`}
                            >
                              <Icon name="check" className="text-[20px]" />
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {/* Card Actions: Form Tip, Swap, Form Check */}
              <footer className="flex items-center gap-2 pt-1 flex-wrap">
                <button
                  type="button"
                  onClick={() => onOpenVideoSheet(exercise)}
                  className="inline-flex items-center justify-center gap-1.5 min-h-[40px] px-3 py-2 rounded-full bg-surface-high border border-outline-subtle text-on-surface font-label text-[12px] font-medium hover:bg-surface-highest transition-colors duration-100"
                >
                  <Icon name="lightbulb" className="text-[16px] text-on-surface-muted" />
                  <span>Form Tip</span>
                </button>
                <button
                  type="button"
                  onClick={() => onOpenSwapSheet(exercise)}
                  className="inline-flex items-center justify-center gap-1.5 min-h-[40px] px-3 py-2 rounded-full bg-surface-high border border-outline-subtle text-on-surface font-label text-[12px] font-medium hover:bg-surface-highest transition-colors duration-100"
                >
                  <Icon name="swap_horiz" className="text-[16px] text-on-surface-muted" />
                  <span>Swap</span>
                </button>
                <button
                  type="button"
                  onClick={() => onOpenFormCheckSheet(exercise)}
                  className="inline-flex items-center justify-center gap-1.5 min-h-[40px] px-3 py-2 rounded-full bg-surface-high border border-outline-subtle text-on-surface font-label text-[12px] font-medium whitespace-nowrap hover:bg-surface-highest transition-colors duration-100"
                >
                  <Icon name="videocam" className="text-[16px] text-accent" />
                  <span>Form Check</span>
                </button>
              </footer>
            </article>
          );
        })}
      </main>

      {/* Floating Modify with Coach Bar */}
      {onModifyWithCoach && (
        <div className="fixed bottom-[72px] inset-x-0 z-20 pointer-events-none px-4">
          <div className="max-w-4xl mx-auto flex justify-center sm:justify-end">
            <button
              type="button"
              onClick={() =>
                onModifyWithCoach({
                  id: `ctx-active-${workout.id}-${Date.now()}`,
                  kind: "active_workout",
                  label: `Active • ${workout.title}`,
                  dayDateISO: workout.date,
                  sessionTitle: workout.title,
                  durationMin: workout.duration_min,
                  exercises: workout.exercises.map((e) => ({
                    name: e.name,
                    sets: e.sets,
                    reps: e.reps,
                  })),
                })
              }
              aria-label={`Modify ${workout.title} with Coach`}
              className="pointer-events-auto inline-flex items-center gap-2 min-h-[44px] pl-2 pr-4 py-1.5 rounded-full bg-surface-high/95 backdrop-blur-md border border-accent/55 text-on-surface shadow-[0_8px_24px_rgba(0,0,0,0.5)] hover:bg-surface-highest hover:border-accent active:scale-[0.98] transition-all duration-100"
            >
              <span className="inline-flex items-center justify-center w-7 h-7 rounded-full bg-accent text-on-accent shrink-0">
                <Icon name="tune" className="text-[16px]" />
              </span>
              <span className="font-label text-[13px] font-semibold text-on-surface whitespace-nowrap">
                Modify with Coach
              </span>
              <span className="font-label text-[11px] text-on-surface-muted truncate max-w-[140px]">
                · Active
              </span>
            </button>
          </div>
        </div>
      )}

      {/* Finish Workout Completion Modal */}
      {finishOpen && (
        <>
          <div
            className="fixed inset-0 z-40 bg-surface-lowest/80"
            onClick={() => setFinishOpen(false)}
            aria-hidden="true"
          />
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby="finish-workout-title"
            className="fixed inset-x-0 bottom-0 md:inset-0 md:m-auto md:max-w-md md:h-fit z-50 rounded-t-[20px] md:rounded-[20px] bg-surface-low border-t md:border border-outline-subtle px-4 pt-3 pb-6 flex flex-col gap-4"
          >
            <div className="w-10 h-1 rounded-full bg-outline mx-auto md:hidden" aria-hidden="true" />
            <header className="flex items-start justify-between gap-2">
              <div>
                <h2
                  id="finish-workout-title"
                  className="font-headline text-[20px] font-semibold text-on-surface"
                >
                  Finish Workout
                </h2>
                <p className="font-metric text-[12px] text-on-surface-muted mt-0.5 tabular-nums">
                  {workout.title} · {doneSets} / {totalSets} sets completed
                </p>
              </div>
              <button
                type="button"
                onClick={() => setFinishOpen(false)}
                aria-label="Close finish modal"
                className="inline-flex items-center justify-center w-10 h-10 rounded-full bg-surface-card border border-outline-subtle text-on-surface hover:bg-surface-high"
              >
                <Icon name="close" className="text-[20px]" />
              </button>
            </header>

            <form onSubmit={handleConfirmFinish} className="flex flex-col gap-3.5">
              <div className="flex flex-col gap-1.5">
                <span className="font-label text-[12px] font-medium text-on-surface-muted">
                  How did today’s effort feel?
                </span>
                <div className="grid grid-cols-3 gap-2">
                  {(
                    [
                      { key: "light", label: "Light" },
                      { key: "solid", label: "Just Right" },
                      { key: "too_hard", label: "Too Hard" },
                    ] as const
                  ).map((opt) => {
                    const active = sessionEffort === opt.key;
                    return (
                      <button
                        key={opt.key}
                        type="button"
                        onClick={() => setSessionEffort(opt.key)}
                        className={`min-h-[40px] rounded-[12px] border font-label text-[13px] font-medium transition-colors ${
                          active
                            ? opt.key === "too_hard"
                              ? "bg-danger-container/60 border-danger text-on-danger-container"
                              : "bg-accent-muted border-accent text-on-accent-muted"
                            : "bg-surface-card border-outline-subtle text-on-surface hover:bg-surface-high"
                        }`}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="flex flex-col gap-1.5">
                <label
                  htmlFor="workout-reflection"
                  className="font-label text-[12px] font-medium text-on-surface-muted"
                >
                  1-Line Post-Workout Reflection
                </label>
                <input
                  id="workout-reflection"
                  type="text"
                  value={reflection}
                  onChange={(e) => setReflection(e.target.value)}
                  placeholder="How did joints, energy, and weights feel?"
                  className="w-full min-h-[44px] rounded-[12px] bg-surface-card border border-outline-subtle px-3.5 py-2.5 font-body text-[14px] text-on-surface placeholder:text-on-surface-muted focus:outline-none focus:border-accent"
                />
              </div>

              <button
                type="submit"
                className="w-full inline-flex items-center justify-center gap-2 min-h-[48px] px-6 py-3 rounded-full bg-accent text-on-accent font-label text-[14px] font-semibold hover:bg-on-accent-muted transition-colors"
              >
                <Icon name="check_circle" className="text-[20px]" />
                <span>Archive Session to History</span>
              </button>
            </form>
          </section>
        </>
      )}
    </div>
  );
};
