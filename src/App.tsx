import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  analyzeFormVideo,
  askExerciseQuestion,
  fetchExerciseSwaps,
  sendCoachChat,
} from "./api";
import { ActiveWorkoutView } from "./components/ActiveWorkoutView";
import { AuthGateScreen } from "./components/AuthGateScreen";
import { CalendarModal } from "./components/CalendarModal";
import { CoachView } from "./components/CoachView";
import { ExerciseVideoSheet } from "./components/ExerciseVideoSheet";
import { FormCheckSheet } from "./components/FormCheckSheet";
import { Icon } from "./components/Icon";
import { MemoryDrawer } from "./components/MemoryDrawer";
import { OnboardingFlow } from "./components/OnboardingFlow";
import { ProgressView } from "./components/ProgressView";
import { SettingsView } from "./components/SettingsView";
import { SwapExerciseSheet } from "./components/SwapExerciseSheet";
import { WeeklyWorkoutsView } from "./components/WeeklyWorkoutsView";
import {
  auth,
  googleProvider,
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  type User,
} from "./firebase";
import {
  deleteTempContextDoc,
  ensureUserAccountDoc,
  loadUserCloudData,
  saveActiveWorkoutDoc,
  saveChatMessageDoc,
  saveOnboardingProfileDoc,
  saveTempContextDoc,
  saveWeeklyPlanDoc,
  saveWorkoutHistoryDoc,
} from "./firestoreSync";
import {
  STORAGE_KEYS,
  buildPersonalizedInitialPlan,
  buildSeedData,
  convertWeightValue,
  dayToProposal,
  formatHeaderDate,
  getActiveTemporaryContext,
  getTodayISO,
  loadInitialState,
  onboardingToPermanentProfile,
  persistState,
  proposalToActiveWorkout,
  resetAllDemoData,
  safeStorageGet,
  safeStorageRemove,
  safeStorageSet,
} from "./storage";
import { calculateWorkoutStreaks } from "./utils/calendar";
import { inferMuscleGroup } from "./utils/progression";
import { applyAppTheme } from "./utils/theme";
import type {
  ActiveExercise,
  ActiveWorkout,
  ChatMessage,
  CoachAttachedContext,
  OnboardingProfile,
  PermanentProfile,
  SessionEffort,
  Settings,
  SwapReplacement,
  TemporaryContextItem,
  WeightUnit,
  WeeklyPreview,
  WeeklyScheduleDay,
  WorkoutHistoryEntry,
  WorkoutProposal,
} from "./types";

type ActiveTab = "coach" | "workout" | "progress" | "settings";
const GUEST_MODE_KEY = "cadence_guest_mode";

function buildStreakPayload(history: WorkoutHistoryEntry[], today = getTodayISO()) {
  const s = calculateWorkoutStreaks(history, today);
  return {
    currentStreak: s.currentStreak,
    bestStreak: s.bestStreak,
    completedDaysCount: s.completedDaysCount,
    lastWorkoutDate: history[0]?.date || "",
  };
}

export default function App() {
  const initialGuest = useMemo(() => loadInitialState(), []);

  // Auth & Boot State
  const [authReady, setAuthReady] = useState(false);
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [isGuestMode, setIsGuestMode] = useState<boolean>(
    () => safeStorageGet(GUEST_MODE_KEY) === "true"
  );
  const [cloudLoading, setCloudLoading] = useState(false);
  const [isSigningIn, setIsSigningIn] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [fatalError, setFatalError] = useState<Error | null>(null);

  // Onboarding State (for authenticated users)
  const [onboardingProfile, setOnboardingProfile] = useState<OnboardingProfile | null>(null);
  const [onboardingSaving, setOnboardingSaving] = useState(false);
  const [onboardingError, setOnboardingError] = useState<string | null>(null);

  // Core App State
  const [activeTab, setActiveTab] = useState<ActiveTab>("coach");
  const [settings, setSettings] = useState<Settings>(initialGuest.settings);
  const [permanentProfile, setPermanentProfile] = useState<PermanentProfile>(
    initialGuest.permanent_profile
  );
  const [temporaryContext, setTemporaryContext] = useState<TemporaryContextItem[]>(
    initialGuest.temporary_context
  );
  const [activeWorkout, setActiveWorkout] = useState<ActiveWorkout | null>(
    initialGuest.active_workout
  );
  const [workoutHistory, setWorkoutHistory] = useState<WorkoutHistoryEntry[]>(
    initialGuest.workout_history
  );
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>(
    initialGuest.chat_messages
  );
  const [weeklyPreview, setWeeklyPreview] = useState<WeeklyPreview>(
    initialGuest.weekly_preview
  );
  const [workoutSubView, setWorkoutSubView] = useState<"week" | "active">("week");
  const [selectedWeekDay, setSelectedWeekDay] = useState<string | null>(null);
  const [attachedCoachContext, setAttachedCoachContext] =
    useState<CoachAttachedContext | null>(null);

  const [memoryOpen, setMemoryOpen] = useState(false);
  const [calendarOpen, setCalendarOpen] = useState(false);
  const [isCoachLoading, setIsCoachLoading] = useState(false);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);
  const [lockedProposalIds, setLockedProposalIds] = useState<string[]>(["prop-initial-1"]);

  // Active Workout Bottom Sheets
  const [videoSheetExercise, setVideoSheetExercise] = useState<ActiveExercise | null>(null);
  const [swapSheetExercise, setSwapSheetExercise] = useState<ActiveExercise | null>(null);
  const [formCheckSheetExercise, setFormCheckSheetExercise] = useState<ActiveExercise | null>(
    null
  );

  const activeWorkoutSaveTimerRef = useRef<number | null>(null);

  if (fatalError) {
    throw fatalError;
  }

  // Subscribe to Firebase Authentication state
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      setFirebaseUser(user);
      setAuthReady(true);

      if (!user) {
        setCloudLoading(false);
        setOnboardingProfile(null);
        if (safeStorageGet(GUEST_MODE_KEY) === "true") {
          const guest = loadInitialState();
          setIsGuestMode(true);
          setSettings(guest.settings);
          setPermanentProfile(guest.permanent_profile);
          setTemporaryContext(guest.temporary_context);
          setActiveWorkout(guest.active_workout);
          setWorkoutHistory(guest.workout_history);
          setChatMessages(guest.chat_messages);
          setWeeklyPreview(guest.weekly_preview);
        }
        return;
      }

      // Signed-in Google user -> load Firestore state
      setIsGuestMode(false);
      safeStorageRemove(GUEST_MODE_KEY);
      setCloudLoading(true);
      setErrorBanner(null);

      try {
        const cloud = await loadUserCloudData(user.uid);
        if (!cloud.hasAccountDoc) {
          await ensureUserAccountDoc(user.uid, cloud.settings, buildStreakPayload([]));
        }

        const fallbackSeed = buildSeedData(cloud.settings.unit);
        setSettings(cloud.settings);
        setOnboardingProfile(cloud.onboardingProfile);
        setPermanentProfile(
          cloud.permanentProfile || {
            goals: [],
            injuries_or_limits: [],
            equipment: [],
          }
        );
        setTemporaryContext(cloud.temporaryContext);
        setWorkoutHistory(cloud.workoutHistory);
        setActiveWorkout(cloud.activeWorkout);
        setWeeklyPreview(cloud.weeklyPreview || fallbackSeed.weekly_preview);
        setChatMessages(cloud.chatMessages);
        setWorkoutSubView("week");
        setSelectedWeekDay(null);
        setLockedProposalIds([]);
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        console.error("Cloud sync load failed:", message);
        const guest = loadInitialState();
        setSettings(guest.settings);
        setPermanentProfile(guest.permanent_profile);
        setTemporaryContext(guest.temporary_context);
        setActiveWorkout(guest.active_workout);
        setWorkoutHistory(guest.workout_history);
        setChatMessages(guest.chat_messages);
        setWeeklyPreview(guest.weekly_preview);
        setErrorBanner(
          "Signed in, but cloud sync could not load right now. Using local data until reconnected."
        );
      } finally {
        setCloudLoading(false);
      }
    });

    return unsubscribe;
  }, []);

  // Persist Guest mode state cleanly to localStorage only when in Guest mode
  useEffect(() => {
    if (!isGuestMode || firebaseUser) return;
    persistState(STORAGE_KEYS.SETTINGS, settings);
  }, [settings, isGuestMode, firebaseUser]);

  useEffect(() => {
    if (!isGuestMode || firebaseUser) return;
    persistState(STORAGE_KEYS.PERMANENT_PROFILE, permanentProfile);
  }, [permanentProfile, isGuestMode, firebaseUser]);

  useEffect(() => {
    if (!isGuestMode || firebaseUser) return;
    persistState(STORAGE_KEYS.TEMPORARY_CONTEXT, temporaryContext);
  }, [temporaryContext, isGuestMode, firebaseUser]);

  useEffect(() => {
    if (!isGuestMode || firebaseUser) return;
    persistState(STORAGE_KEYS.ACTIVE_WORKOUT, activeWorkout);
  }, [activeWorkout, isGuestMode, firebaseUser]);

  useEffect(() => {
    if (!isGuestMode || firebaseUser) return;
    persistState(STORAGE_KEYS.WORKOUT_HISTORY, workoutHistory);
  }, [workoutHistory, isGuestMode, firebaseUser]);

  useEffect(() => {
    if (!isGuestMode || firebaseUser) return;
    persistState(STORAGE_KEYS.CHAT_MESSAGES, chatMessages);
  }, [chatMessages, isGuestMode, firebaseUser]);

  useEffect(() => {
    if (!isGuestMode || firebaseUser) return;
    persistState(STORAGE_KEYS.WEEKLY_PREVIEW, weeklyPreview);
  }, [weeklyPreview, isGuestMode, firebaseUser]);

  useEffect(() => {
    applyAppTheme(settings.accent_color || "lime", settings.theme || "dark");
  }, [settings.accent_color, settings.theme]);

  useEffect(() => {
    return () => {
      if (activeWorkoutSaveTimerRef.current) {
        window.clearTimeout(activeWorkoutSaveTimerRef.current);
      }
    };
  }, []);

  // Deterministic expiry filter: never show or send expired temporary_context items
  const activeTempContext = useMemo(
    () => getActiveTemporaryContext(temporaryContext, getTodayISO()),
    [temporaryContext]
  );

  const coachContext = useMemo(
    () => ({
      unit: settings.unit,
      coachTone: settings.coach_tone,
      trainingGoal: settings.training_goal,
      defaultDurationMin: settings.default_duration_min,
      onboardingProfile,
      permanentProfile,
      temporaryContext: activeTempContext,
      workoutHistory,
      activeWorkout,
      weeklyPreview,
    }),
    [
      settings.unit,
      settings.coach_tone,
      settings.training_goal,
      settings.default_duration_min,
      onboardingProfile,
      permanentProfile,
      activeTempContext,
      workoutHistory,
      activeWorkout,
      weeklyPreview,
    ]
  );

  const uid = firebaseUser?.uid || null;

  const scheduleActiveWorkoutSync = (nextWorkout: ActiveWorkout | null) => {
    if (!uid) return;
    if (activeWorkoutSaveTimerRef.current) {
      window.clearTimeout(activeWorkoutSaveTimerRef.current);
    }
    activeWorkoutSaveTimerRef.current = window.setTimeout(() => {
      saveActiveWorkoutDoc(uid, nextWorkout).catch((err) =>
        setErrorBanner(err instanceof Error ? err.message : "Failed to sync workout.")
      );
    }, 1200);
  };

  const handleSignInWithGoogle = async () => {
    setAuthError(null);
    setIsSigningIn(true);
    try {
      await signInWithPopup(auth, googleProvider);
      setMemoryOpen(false);
    } catch (err) {
      const code =
        typeof err === "object" && err !== null && "code" in err
          ? String((err as { code?: unknown }).code || "")
          : "";
      const msg = err instanceof Error ? err.message : String(err);
      console.error("Google Sign-In failed:", code || msg);
      if (
        code === "auth/popup-closed-by-user" ||
        code === "auth/cancelled-popup-request" ||
        msg.includes("popup-closed-by-user") ||
        msg.includes("cancelled-popup-request")
      ) {
        setAuthError("Google sign-in was cancelled. Try again or continue as Guest.");
      } else if (code === "auth/popup-blocked" || msg.includes("popup-blocked")) {
        setAuthError(
          "Pop-up was blocked by your browser. Allow pop-ups for this site and try again, or continue as Guest."
        );
      } else if (code === "auth/unauthorized-domain" || msg.includes("unauthorized-domain")) {
        const host = typeof window !== "undefined" ? window.location.hostname : "this domain";
        setAuthError(
          `Google Sign-In is not authorized on "${host}" yet. Add "${host}" in Firebase Console → Authentication → Settings → Authorized domains, or continue as Guest.`
        );
      } else if (code === "auth/operation-not-allowed") {
        setAuthError(
          "Google Sign-In is currently disabled in Firebase Console → Authentication → Sign-in method."
        );
      } else if (code === "auth/network-request-failed") {
        setAuthError(
          "Network error while contacting Google Sign-In. Check your connection and try again."
        );
      } else {
        setAuthError(
          `Unable to sign in with Google${code ? ` (${code})` : ""}. Please try again or continue as Guest.`
        );
      }
    } finally {
      setIsSigningIn(false);
    }
  };

  const handleContinueAsGuest = () => {
    setAuthError(null);
    safeStorageSet(GUEST_MODE_KEY, "true");
    const guest = loadInitialState();
    setSettings(guest.settings);
    setPermanentProfile(guest.permanent_profile);
    setTemporaryContext(guest.temporary_context);
    setActiveWorkout(guest.active_workout);
    setWorkoutHistory(guest.workout_history);
    setChatMessages(guest.chat_messages);
    setWeeklyPreview(guest.weekly_preview);
    setOnboardingProfile(null);
    setIsGuestMode(true);
  };

  const handleSignOut = async () => {
    setMemoryOpen(false);
    setCalendarOpen(false);
    safeStorageRemove(GUEST_MODE_KEY);
    setIsGuestMode(false);
    setOnboardingProfile(null);
    if (auth.currentUser) {
      await signOut(auth);
    }
  };

  const handleCompleteOnboarding = async (profile: OnboardingProfile) => {
    if (!uid) return;
    setOnboardingSaving(true);
    setOnboardingError(null);
    try {
      const nextPermanent = onboardingToPermanentProfile(profile);
      await ensureUserAccountDoc(uid, settings, buildStreakPayload(workoutHistory));
      await saveOnboardingProfileDoc(uid, profile, nextPermanent);

      const initialPlan = buildPersonalizedInitialPlan(profile, settings.unit);
      setOnboardingProfile(profile);
      setPermanentProfile(nextPermanent);

      if (chatMessages.length === 0) {
        setWeeklyPreview(initialPlan.weekly_preview);
        setChatMessages(initialPlan.chat_messages);
        await saveWeeklyPlanDoc(uid, initialPlan.weekly_preview);
        for (const msg of initialPlan.chat_messages) {
          await saveChatMessageDoc(uid, msg);
        }
      }
    } catch (err) {
      setOnboardingError(
        err instanceof Error ? err.message : "Could not save your profile. Please try again."
      );
    } finally {
      setOnboardingSaving(false);
    }
  };

  const handleUpdateOnboardingFromDrawer = (
    nextOnboarding: OnboardingProfile,
    nextPermanent: PermanentProfile
  ) => {
    setOnboardingProfile(nextOnboarding);
    setPermanentProfile(nextPermanent);
    if (uid) {
      saveOnboardingProfileDoc(uid, nextOnboarding, nextPermanent).catch((err) =>
        setErrorBanner(err instanceof Error ? err.message : "Failed to save profile.")
      );
    }
  };

  const handleUpdatePermanentProfile = (nextPermanent: PermanentProfile) => {
    setPermanentProfile(nextPermanent);
    if (uid && onboardingProfile) {
      const updatedOnboarding: OnboardingProfile = {
        ...onboardingProfile,
        injuriesNotes: nextPermanent.injuries_or_limits.join("; "),
      };
      setOnboardingProfile(updatedOnboarding);
      saveOnboardingProfileDoc(uid, updatedOnboarding, nextPermanent).catch((err) =>
        setErrorBanner(err instanceof Error ? err.message : "Failed to save profile.")
      );
    }
  };

  const handleUpdateSettings = (patch: Partial<Settings>) => {
    const nextSettings = { ...settings, ...patch };
    setSettings(nextSettings);
    persistState(STORAGE_KEYS.SETTINGS, nextSettings);
    if (uid) {
      ensureUserAccountDoc(uid, nextSettings, buildStreakPayload(workoutHistory)).catch((err) =>
        setErrorBanner(err instanceof Error ? err.message : "Failed to save settings.")
      );
    }
  };

  const handleSetWeightUnit = (nextUnit: WeightUnit) => {
    const prevUnit = settings.unit;
    if (prevUnit === nextUnit) return;
    const nextSettings: Settings = { ...settings, unit: nextUnit };
    setSettings(nextSettings);
    persistState(STORAGE_KEYS.SETTINGS, nextSettings);
    if (uid) {
      ensureUserAccountDoc(uid, nextSettings, buildStreakPayload(workoutHistory)).catch((err) =>
        setErrorBanner(err instanceof Error ? err.message : "Failed to save unit preference.")
      );
    }
    if (activeWorkout) {
      const updatedWorkout: ActiveWorkout = {
        ...activeWorkout,
        exercises: activeWorkout.exercises.map((ex) => ({
          ...ex,
          completed_sets: ex.completed_sets.map((s) => ({
            ...s,
            weight: convertWeightValue(s.weight, prevUnit, nextUnit),
          })),
        })),
      };
      setActiveWorkout(updatedWorkout);
      if (uid) {
        saveActiveWorkoutDoc(uid, updatedWorkout).catch((err) =>
          setErrorBanner(err instanceof Error ? err.message : "Failed to sync weights.")
        );
      }
    }
  };

  const handleToggleUnit = () => {
    handleSetWeightUnit(settings.unit === "lbs" ? "kg" : "lbs");
  };

  const handleUpdateRestSettings = (
    patch: Partial<
      Pick<
        Settings,
        | "rest_duration_sec"
        | "auto_start_rest"
        | "rest_sound_enabled"
        | "rest_vibration_enabled"
      >
    >
  ) => {
    handleUpdateSettings(patch);
  };

  const triggerDownload = (filename: string, content: string, mime: string) => {
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  const handleExportJson = () => {
    const payload = {
      exportedAt: new Date().toISOString(),
      settings,
      permanent_profile: permanentProfile,
      temporary_context: temporaryContext,
      active_workout: activeWorkout,
      workout_history: workoutHistory,
      weekly_preview: weeklyPreview,
      chat_messages: chatMessages,
    };
    triggerDownload(
      `cadence-backup-${getTodayISO()}.json`,
      JSON.stringify(payload, null, 2),
      "application/json"
    );
  };

  const handleImportJson = (raw: string): { ok: boolean; message: string } => {
    try {
      const parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== "object") {
        return { ok: false, message: "Invalid backup format." };
      }
      if (parsed.settings && typeof parsed.settings === "object") {
        const merged = { ...settings, ...parsed.settings };
        setSettings(merged);
        persistState(STORAGE_KEYS.SETTINGS, merged);
      }
      if (parsed.permanent_profile && typeof parsed.permanent_profile === "object") {
        setPermanentProfile(parsed.permanent_profile);
        persistState(STORAGE_KEYS.PERMANENT_PROFILE, parsed.permanent_profile);
      }
      if (Array.isArray(parsed.temporary_context)) {
        setTemporaryContext(parsed.temporary_context);
        persistState(STORAGE_KEYS.TEMPORARY_CONTEXT, parsed.temporary_context);
      }
      if (Array.isArray(parsed.workout_history)) {
        setWorkoutHistory(parsed.workout_history);
        persistState(STORAGE_KEYS.WORKOUT_HISTORY, parsed.workout_history);
      }
      if (parsed.weekly_preview && Array.isArray(parsed.weekly_preview.days)) {
        setWeeklyPreview(parsed.weekly_preview);
        persistState(STORAGE_KEYS.WEEKLY_PREVIEW, parsed.weekly_preview);
      }
      if (parsed.active_workout !== undefined) {
        setActiveWorkout(parsed.active_workout);
        persistState(STORAGE_KEYS.ACTIVE_WORKOUT, parsed.active_workout);
      }
      return { ok: true, message: "Backup restored" };
    } catch {
      return { ok: false, message: "Could not parse JSON file." };
    }
  };

  const handleExportCsv = () => {
    const rows = [["Date", "Workout", "Exercise", "Weight", "Unit", "Reps", "RPE", "Effort", "Reflection"]];
    const esc = (v: unknown) => `"${String(v ?? "").replace(/"/g, '""')}"`;
    for (const entry of workoutHistory) {
      for (const ex of entry.exercises || []) {
        if (ex.logged_sets && ex.logged_sets.length > 0) {
          for (const s of ex.logged_sets) {
            rows.push([
              entry.date,
              entry.title,
              ex.name,
              s.weight,
              s.unit || entry.unit,
              s.reps,
              s.rpe || "",
              entry.effort || "",
              entry.reflection || "",
            ]);
          }
        } else {
          rows.push([
            entry.date,
            entry.title,
            ex.name,
            ex.top_weight,
            entry.unit,
            ex.reps,
            "",
            entry.effort || "",
            entry.reflection || "",
          ]);
        }
      }
    }
    const csv = rows.map((r) => r.map(esc).join(",")).join("\n");
    triggerDownload(`cadence-history-${getTodayISO()}.csv`, csv, "text/csv;charset=utf-8");
  };

  const handleClearAllData = () => {
    setTemporaryContext([]);
    setWorkoutHistory([]);
    setActiveWorkout(null);
    setChatMessages([]);
    setAttachedCoachContext(null);
    persistState(STORAGE_KEYS.TEMPORARY_CONTEXT, []);
    persistState(STORAGE_KEYS.WORKOUT_HISTORY, []);
    persistState(STORAGE_KEYS.ACTIVE_WORKOUT, null);
    persistState(STORAGE_KEYS.CHAT_MESSAGES, []);
  };

  const handleAddTempContext = (
    items: Array<{ note: string; event_date: string; expires_at: string }>
  ) => {
    const today = getTodayISO();
    const validNew = items
      .filter((i) => i.note.trim() && i.expires_at >= today)
      .map((i, idx) => ({
        id: `ctx-${Date.now()}-${idx}`,
        note: i.note.trim(),
        event_date: i.event_date || today,
        expires_at: i.expires_at,
      }));

    if (validNew.length === 0) return;
    const existingNotes = new Set(temporaryContext.map((p) => p.note.toLowerCase()));
    const deduped = validNew.filter((v) => !existingNotes.has(v.note.toLowerCase()));
    if (deduped.length === 0) return;

    setTemporaryContext((prev) => [...deduped, ...prev]);
    if (uid) {
      deduped.forEach((item) => {
        saveTempContextDoc(uid, item).catch((err) =>
          setErrorBanner(err instanceof Error ? err.message : "Failed to save note.")
        );
      });
    }
  };

  const handleDismissTempContext = (id: string) => {
    setTemporaryContext((prev) => prev.filter((item) => item.id !== id));
    if (uid) {
      deleteTempContextDoc(uid, id).catch((err) =>
        setErrorBanner(err instanceof Error ? err.message : "Failed to remove note.")
      );
    }
  };

  const handleUpdateTempExpiry = (id: string, expiresAt: string) => {
    let updatedItem: TemporaryContextItem | null = null;
    setTemporaryContext((prev) =>
      prev.map((item) => {
        if (item.id === id) {
          updatedItem = { ...item, expires_at: expiresAt };
          return updatedItem;
        }
        return item;
      })
    );
    if (uid && updatedItem) {
      saveTempContextDoc(uid, updatedItem).catch((err) =>
        setErrorBanner(err instanceof Error ? err.message : "Failed to update expiry.")
      );
    }
  };

  const handleModifyWithCoach = (context: CoachAttachedContext) => {
    setAttachedCoachContext(context);
    setActiveTab("coach");
  };

  const handleSendMessage = async (
    text: string,
    attachedContext?: CoachAttachedContext | null
  ) => {
    setErrorBanner(null);
    const activeAttached = attachedContext ?? attachedCoachContext;
    if (activeAttached) {
      setAttachedCoachContext(null);
    }

    const userMsg: ChatMessage = {
      id: `msg-${Date.now()}-u`,
      role: "user",
      text,
      created_at: new Date().toISOString(),
      attached_context_label: activeAttached?.label,
    };
    const nextHistory = [...chatMessages, userMsg];
    setChatMessages(nextHistory);
    if (uid) {
      saveChatMessageDoc(uid, userMsg).catch((err) =>
        setErrorBanner(err instanceof Error ? err.message : "Failed to sync message.")
      );
    }
    setIsCoachLoading(true);

    try {
      const res = await sendCoachChat(text, nextHistory, coachContext, activeAttached);
      const extractedBadges: string[] = [];

      if (res.permanent_updates) {
        const { add_goals, add_injuries, add_equipment } = res.permanent_updates;
        const hasPerm =
          (add_goals && add_goals.length > 0) ||
          (add_injuries && add_injuries.length > 0) ||
          (add_equipment && add_equipment.length > 0);
        if (hasPerm) {
          const mergeUnique = (arr: string[], additions?: string[]) => {
            if (!additions?.length) return arr;
            const lower = new Set(arr.map((a) => a.toLowerCase()));
            return [...arr, ...additions.filter((x) => x.trim() && !lower.has(x.toLowerCase()))];
          };
          const nextPerm: PermanentProfile = {
            goals: mergeUnique(permanentProfile.goals, add_goals),
            injuries_or_limits: mergeUnique(permanentProfile.injuries_or_limits, add_injuries),
            equipment: mergeUnique(permanentProfile.equipment, add_equipment),
          };
          handleUpdatePermanentProfile(nextPerm);
          extractedBadges.push(
            ...(add_goals || []),
            ...(add_injuries || []),
            ...(add_equipment || [])
          );
        }
      }

      if (res.temporary_context && res.temporary_context.length > 0) {
        handleAddTempContext(res.temporary_context);
        extractedBadges.push(...res.temporary_context.map((t) => t.note));
      }

      const nextProposal: WorkoutProposal | undefined = res.workout_proposal
        ? {
            id: `prop-${Date.now()}`,
            ...res.workout_proposal,
          }
        : undefined;

      const nextWeekly: WeeklyPreview | undefined = res.weekly_preview
        ? {
            id: `week-${Date.now()}`,
            ...res.weekly_preview,
          }
        : undefined;

      if (nextWeekly) {
        setWeeklyPreview(nextWeekly);
        if (uid) {
          saveWeeklyPlanDoc(uid, nextWeekly).catch((err) =>
            setErrorBanner(err instanceof Error ? err.message : "Failed to sync weekly split.")
          );
        }
      } else if (
        activeAttached?.kind === "session" &&
        activeAttached.dayShort &&
        nextProposal
      ) {
        const updatedWeekly: WeeklyPreview = {
          ...weeklyPreview,
          days: weeklyPreview.days.map((d) =>
            d.day_short === activeAttached.dayShort
              ? {
                  ...d,
                  is_rest: nextProposal.exercises.length === 0,
                  session_title: nextProposal.title,
                  duration_min: nextProposal.duration_min,
                  exercises: nextProposal.exercises,
                }
              : d
          ),
        };
        setWeeklyPreview(updatedWeekly);
        if (uid) {
          saveWeeklyPlanDoc(uid, updatedWeekly).catch((err) =>
            setErrorBanner(err instanceof Error ? err.message : "Failed to sync updated session.")
          );
        }
      }

      const coachMsg: ChatMessage = {
        id: `msg-${Date.now()}-c`,
        role: "coach",
        text: res.reply,
        created_at: new Date().toISOString(),
        extracted_badges: extractedBadges.length > 0 ? extractedBadges : undefined,
        workout_proposal: nextProposal,
        weekly_preview: nextWeekly,
      };
      setChatMessages((prev) => [...prev, coachMsg]);
      if (uid) {
        saveChatMessageDoc(uid, coachMsg).catch((err) =>
          setErrorBanner(err instanceof Error ? err.message : "Failed to sync coach reply.")
        );
      }
    } catch (err) {
      setErrorBanner(
        err instanceof Error ? err.message : "Could not reach AI Coach. Please try again."
      );
    } finally {
      setIsCoachLoading(false);
    }
  };

  const handleUploadFormCheckInChat = async (file: File) => {
    setErrorBanner(null);
    if (file.size > 15 * 1024 * 1024) {
      setErrorBanner(
        `Clip is ${(file.size / (1024 * 1024)).toFixed(
          1
        )} MB. Please upload a short video under 15 MB so inline analysis stays fast.`
      );
      return;
    }

    const previewUrl = URL.createObjectURL(file);
    const userMsg: ChatMessage = {
      id: `msg-${Date.now()}-vid`,
      role: "user",
      text: "Check my form on this set.",
      created_at: new Date().toISOString(),
      video_preview: {
        url: previewUrl,
        label: file.name,
      },
    };
    setChatMessages((prev) => [...prev, userMsg]);
    if (uid) {
      saveChatMessageDoc(uid, userMsg).catch(() => undefined);
    }
    setIsCoachLoading(true);

    try {
      const result = await analyzeFormVideo(file, undefined, coachContext);
      const coachMsg: ChatMessage = {
        id: `msg-${Date.now()}-fc`,
        role: "coach",
        text: `Analyzed your ${result.exercise_detected} clip:`,
        created_at: new Date().toISOString(),
        form_check: result,
      };
      setChatMessages((prev) => [...prev, coachMsg]);
      if (uid) {
        saveChatMessageDoc(uid, coachMsg).catch(() => undefined);
      }
    } catch (err) {
      setErrorBanner(
        err instanceof Error ? err.message : "Could not analyze form video."
      );
    } finally {
      setIsCoachLoading(false);
    }
  };

  const handleLockProposal = (proposal: WorkoutProposal) => {
    if (lockedProposalIds.includes(proposal.id) && activeWorkout) {
      setWorkoutSubView("active");
      setActiveTab("workout");
      return;
    }
    const locked = proposalToActiveWorkout(proposal, getTodayISO());
    setActiveWorkout(locked);
    setLockedProposalIds((prev) => [...prev, proposal.id]);
    setSelectedWeekDay(null);
    setWorkoutSubView("active");
    setActiveTab("workout");
    if (uid) {
      saveActiveWorkoutDoc(uid, locked).catch((err) =>
        setErrorBanner(err instanceof Error ? err.message : "Failed to save workout.")
      );
    }
  };

  const handleStartDayWorkout = (day: WeeklyScheduleDay, dayDateISO: string) => {
    const proposal = dayToProposal(day);
    const locked = proposalToActiveWorkout(proposal, dayDateISO);
    setActiveWorkout(locked);
    setWorkoutSubView("active");
    setActiveTab("workout");
    if (uid) {
      saveActiveWorkoutDoc(uid, locked).catch((err) =>
        setErrorBanner(err instanceof Error ? err.message : "Failed to save workout.")
      );
    }
  };

  const handleViewDayInWorkouts = (day: WeeklyScheduleDay) => {
    setSelectedWeekDay(day.day_short);
    setWorkoutSubView("week");
    setActiveTab("workout");
  };

  const handleToggleSet = (exerciseId: string, setIndex: number) => {
    setActiveWorkout((prev) => {
      if (!prev) return prev;
      const next: ActiveWorkout = {
        ...prev,
        exercises: prev.exercises.map((ex) =>
          ex.id === exerciseId
            ? {
                ...ex,
                completed_sets: ex.completed_sets.map((s, i) =>
                  i === setIndex ? { ...s, done: !s.done } : s
                ),
              }
            : ex
        ),
      };
      if (uid) {
        saveActiveWorkoutDoc(uid, next).catch(() => undefined);
      }
      return next;
    });
  };

  const handleUpdateSetField = (
    exerciseId: string,
    setIndex: number,
    field: "weight" | "reps" | "rpe",
    value: string
  ) => {
    setActiveWorkout((prev) => {
      if (!prev) return prev;
      const next: ActiveWorkout = {
        ...prev,
        exercises: prev.exercises.map((ex) =>
          ex.id === exerciseId
            ? {
                ...ex,
                completed_sets: ex.completed_sets.map((s, i) =>
                  i === setIndex ? { ...s, [field]: value } : s
                ),
              }
            : ex
        ),
      };
      scheduleActiveWorkoutSync(next);
      return next;
    });
  };

  const handleApplyOverloadTarget = (
    exerciseId: string,
    weightStr: string,
    repsStr: string
  ) => {
    setActiveWorkout((prev) => {
      if (!prev) return prev;
      const next: ActiveWorkout = {
        ...prev,
        exercises: prev.exercises.map((ex) =>
          ex.id === exerciseId
            ? {
                ...ex,
                completed_sets: ex.completed_sets.map((s) =>
                  s.done
                    ? s
                    : {
                        ...s,
                        weight: weightStr !== "" ? weightStr : s.weight,
                        reps: repsStr !== "" ? repsStr : s.reps,
                      }
                ),
              }
            : ex
        ),
      };
      if (uid) {
        saveActiveWorkoutDoc(uid, next).catch(() => undefined);
      }
      return next;
    });
  };

  const handleSaveCustomVideoUrl = (exerciseId: string, url: string) => {
    setActiveWorkout((prev) => {
      if (!prev) return prev;
      const next: ActiveWorkout = {
        ...prev,
        exercises: prev.exercises.map((ex) =>
          ex.id === exerciseId ? { ...ex, custom_video_url: url } : ex
        ),
      };
      if (uid) {
        saveActiveWorkoutDoc(uid, next).catch(() => undefined);
      }
      return next;
    });
    setVideoSheetExercise((prev) =>
      prev && prev.id === exerciseId ? { ...prev, custom_video_url: url } : prev
    );
  };

  const handleFetchSwapReplacements = async (
    exercise: ActiveExercise,
    reason: string,
    customNote: string
  ): Promise<SwapReplacement[]> => {
    const otherNames = (activeWorkout?.exercises || [])
      .filter((e) => e.id !== exercise.id)
      .map((e) => e.name);
    return fetchExerciseSwaps(exercise, reason, customNote, otherNames, coachContext);
  };

  const handleSelectSwapReplacement = (
    exerciseId: string,
    replacement: SwapReplacement
  ) => {
    setActiveWorkout((prev) => {
      if (!prev) return prev;
      const next: ActiveWorkout = {
        ...prev,
        exercises: prev.exercises.map((ex) => {
          if (ex.id !== exerciseId) return ex;
          const setsCount = Math.max(1, replacement.sets || ex.sets);
          return {
            id: ex.id,
            name: replacement.name,
            sets: setsCount,
            reps: replacement.reps,
            cue: replacement.cue,
            demo_query: replacement.demo_query,
            key_cues: replacement.key_cues?.length
              ? replacement.key_cues
              : [replacement.cue],
            completed_sets: Array.from({ length: setsCount }, () => ({
              weight:
                replacement.suggested_weight > 0
                  ? String(replacement.suggested_weight)
                  : "0",
              reps: replacement.reps,
              done: false,
            })),
          };
        }),
      };
      if (uid) {
        saveActiveWorkoutDoc(uid, next).catch(() => undefined);
      }
      return next;
    });
  };

  const handleFinishWorkout = (reflection: string, effort: SessionEffort) => {
    if (!activeWorkout) return;
    const today = getTodayISO();
    const entry: WorkoutHistoryEntry = {
      id: `hist-${Date.now()}`,
      date: today,
      completed_at: new Date().toISOString(),
      title: activeWorkout.title,
      duration_min: activeWorkout.duration_min,
      unit: settings.unit,
      effort,
      reflection: reflection || "Completed session.",
      exercises: activeWorkout.exercises.map((ex) => {
        const doneSets = ex.completed_sets.filter((s) => s.done);
        const maxWeight = doneSets.reduce((max, s) => {
          const val = parseFloat(s.weight);
          return !Number.isNaN(val) && val > max ? val : max;
        }, 0);
        return {
          name: ex.name,
          muscle_group: inferMuscleGroup(ex.name),
          sets_completed: doneSets.length,
          total_sets: ex.completed_sets.length,
          top_weight: String(maxWeight),
          reps: ex.reps,
          logged_sets: doneSets.map((s) => ({
            weight: s.weight,
            reps: s.reps,
            unit: settings.unit,
            ...(s.rpe ? { rpe: s.rpe } : {}),
          })),
        };
      }),
    };

    const nextHistory = [entry, ...workoutHistory];
    const streaks = calculateWorkoutStreaks(nextHistory, today);
    const streakText =
      streaks.currentStreak === 1
        ? "1-day streak started"
        : `${streaks.currentStreak}-day streak`;

    const doneCoachMsg: ChatMessage = {
      id: `msg-${Date.now()}-done`,
      role: "coach",
      text: `Logged "${entry.title}" and ticked ${formatHeaderDate(today)} on your calendar (${streakText}${
        streaks.bestStreak > streaks.currentStreak ? ` · Best: ${streaks.bestStreak} days` : ""
      }). ${reflection ? `Noted: "${reflection}".` : ""} Ready whenever you want to plan the next session.`,
      created_at: new Date().toISOString(),
    };

    setWorkoutHistory(nextHistory);
    setActiveWorkout(null);
    setWorkoutSubView("week");
    setSelectedWeekDay(null);
    setActiveTab("coach");
    setChatMessages((prev) => [...prev, doneCoachMsg]);

    if (uid) {
      if (activeWorkoutSaveTimerRef.current) {
        window.clearTimeout(activeWorkoutSaveTimerRef.current);
      }
      saveWorkoutHistoryDoc(uid, entry).catch((err) =>
        setErrorBanner(err instanceof Error ? err.message : "Failed to log workout.")
      );
      saveActiveWorkoutDoc(uid, null).catch(() => undefined);
      ensureUserAccountDoc(uid, settings, buildStreakPayload(nextHistory, today)).catch(() => undefined);
      saveChatMessageDoc(uid, doneCoachMsg).catch(() => undefined);
    }
  };

  const handleResetDemoData = () => {
    const fresh = resetAllDemoData(settings.unit);
    setSettings(fresh.settings);
    setPermanentProfile(fresh.permanent_profile);
    setTemporaryContext(fresh.temporary_context);
    setActiveWorkout(fresh.active_workout);
    setWorkoutHistory(fresh.workout_history);
    setChatMessages(fresh.chat_messages);
    setWeeklyPreview(fresh.weekly_preview);
    setWorkoutSubView("week");
    setSelectedWeekDay(null);
    setLockedProposalIds(["prop-initial-1"]);
    setErrorBanner(null);
  };

  // Loading Screen while Auth or Cloud Data initializes
  if (!authReady || cloudLoading) {
    return (
      <div className="min-h-screen bg-surface text-on-surface flex flex-col items-center justify-center gap-4 px-5">
        <span className="inline-flex items-center justify-center w-12 h-12 rounded-[14px] bg-accent text-on-accent animate-pulse">
          <Icon name="fitness_center" filled className="text-[24px]" />
        </span>
        <div className="text-center">
          <p className="font-headline text-[18px] font-semibold text-on-surface">
            Cadence
          </p>
          <p className="font-label text-[13px] text-on-surface-muted mt-1">
            {cloudLoading ? "Syncing your training profile..." : "Loading..."}
          </p>
        </div>
      </div>
    );
  }

  // Auth Gate Screen (when not signed in and not in Guest mode)
  if (!firebaseUser && !isGuestMode) {
    return (
      <AuthGateScreen
        onSignInWithGoogle={handleSignInWithGoogle}
        onContinueAsGuest={handleContinueAsGuest}
        isSigningIn={isSigningIn}
        authError={authError}
      />
    );
  }

  // First-Time Onboarding Questionnaire (for signed-in Google users with no saved profile yet)
  if (firebaseUser && (!onboardingProfile || !onboardingProfile.onboardingCompleted)) {
    return (
      <OnboardingFlow
        initialDisplayName={firebaseUser.displayName || "Athlete"}
        photoUrl={firebaseUser.photoURL || undefined}
        isSaving={onboardingSaving}
        error={onboardingError}
        onComplete={handleCompleteOnboarding}
        onSignOut={handleSignOut}
      />
    );
  }

  const resolvedDisplayName =
    onboardingProfile?.displayName || firebaseUser?.displayName || (isGuestMode ? "Guest" : "Athlete");
  const resolvedPhotoUrl = onboardingProfile?.photoUrl || firebaseUser?.photoURL || undefined;

  return (
    <div className="min-h-screen bg-surface text-on-surface flex flex-col">
      {activeTab === "coach" ? (
        <CoachView
          unit={settings.unit}
          onToggleUnit={handleToggleUnit}
          onOpenMemory={() => setMemoryOpen(true)}
          onOpenCalendar={() => setCalendarOpen(true)}
          userDisplayName={resolvedDisplayName}
          userPhotoUrl={resolvedPhotoUrl}
          isGuest={isGuestMode && !firebaseUser}
          activeTempContext={activeTempContext}
          onDismissTempContext={handleDismissTempContext}
          onAddTempContext={handleAddTempContext}
          messages={chatMessages}
          isCoachLoading={isCoachLoading}
          errorBanner={errorBanner}
          onClearError={() => setErrorBanner(null)}
          onSendMessage={handleSendMessage}
          onUploadFormCheckVideo={handleUploadFormCheckInChat}
          onLockProposal={handleLockProposal}
          lockedProposalIds={lockedProposalIds}
          workoutHistory={workoutHistory}
          onViewDayInWorkouts={handleViewDayInWorkouts}
          attachedContext={attachedCoachContext}
          onDismissAttachedContext={() => setAttachedCoachContext(null)}
        />
      ) : activeTab === "progress" ? (
        <ProgressView
          unit={settings.unit}
          accentColor={settings.accent_color}
          workoutHistory={workoutHistory}
          onOpenCalendar={() => setCalendarOpen(true)}
          onGoToWorkouts={() => setActiveTab("workout")}
          onGoToCoach={() => setActiveTab("coach")}
        />
      ) : activeTab === "settings" ? (
        <SettingsView
          settings={settings}
          onUpdateSettings={handleUpdateSettings}
          onSetWeightUnit={handleSetWeightUnit}
          permanentProfile={permanentProfile}
          onUpdatePermanentProfile={handleUpdatePermanentProfile}
          activeTempContext={activeTempContext}
          onUpdateTempExpiry={handleUpdateTempExpiry}
          onDeleteTempContext={handleDismissTempContext}
          workoutHistory={workoutHistory}
          onExportJson={handleExportJson}
          onImportJson={handleImportJson}
          onExportCsv={handleExportCsv}
          onResetSampleData={handleResetDemoData}
          onClearAllData={handleClearAllData}
        />
      ) : workoutSubView === "active" && activeWorkout ? (
        <ActiveWorkoutView
          workout={activeWorkout}
          unit={settings.unit}
          workoutHistory={workoutHistory}
          primaryGoal={onboardingProfile?.primaryGoal || settings.training_goal}
          restDurationSec={settings.rest_duration_sec ?? 90}
          autoStartRest={settings.auto_start_rest ?? true}
          restSoundEnabled={settings.rest_sound_enabled ?? true}
          restVibrationEnabled={settings.rest_vibration_enabled ?? true}
          keepScreenAwake={settings.keep_screen_awake ?? true}
          showRpeColumn={settings.show_rpe_column ?? false}
          onUpdateRestSettings={handleUpdateRestSettings}
          onToggleSet={handleToggleSet}
          onUpdateSetField={handleUpdateSetField}
          onApplyOverloadTarget={handleApplyOverloadTarget}
          onOpenVideoSheet={(ex) => setVideoSheetExercise(ex)}
          onOpenSwapSheet={(ex) => setSwapSheetExercise(ex)}
          onOpenFormCheckSheet={(ex) => setFormCheckSheetExercise(ex)}
          onFinishWorkout={handleFinishWorkout}
          onGoToCoach={() => setActiveTab("coach")}
          onOpenCalendar={() => setCalendarOpen(true)}
          onBackToWeek={() => setWorkoutSubView("week")}
          onModifyWithCoach={handleModifyWithCoach}
        />
      ) : (
        <WeeklyWorkoutsView
          weekly={weeklyPreview}
          unit={settings.unit}
          workoutHistory={workoutHistory}
          activeWorkout={activeWorkout}
          activeTempContext={activeTempContext}
          selectedDayShort={selectedWeekDay}
          onSelectDay={setSelectedWeekDay}
          onStartDayWorkout={handleStartDayWorkout}
          onResumeActiveWorkout={() => setWorkoutSubView("active")}
          onOpenCalendar={() => setCalendarOpen(true)}
          onGoToCoach={() => setActiveTab("coach")}
          onModifyWithCoach={handleModifyWithCoach}
        />
      )}

      {/* Persistent 4-Tab Bottom Navigation Bar */}
      <div className="fixed bottom-0 inset-x-0 z-30 bg-surface-low border-t border-outline-subtle">
        <nav
          aria-label="Primary navigation"
          className="max-w-3xl mx-auto px-2 sm:px-4 py-1.5 bg-surface-low"
        >
          <div role="tablist" className="grid grid-cols-4 gap-1 sm:gap-2">
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === "coach"}
              onClick={() => setActiveTab("coach")}
              className={`flex flex-col items-center justify-center gap-0.5 min-h-[48px] rounded-[12px] transition-colors duration-100 cursor-pointer ${
                activeTab === "coach"
                  ? "text-accent"
                  : "text-on-surface-muted hover:text-on-surface"
              }`}
            >
              <Icon
                name="forum"
                filled={activeTab === "coach"}
                className="text-[22px]"
              />
              <span className="font-label text-[11px] sm:text-[12px] font-medium">Coach</span>
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={activeTab === "workout"}
              onClick={() => {
                if (activeTab === "workout") {
                  setWorkoutSubView("week");
                  setSelectedWeekDay(null);
                } else {
                  setActiveTab("workout");
                }
              }}
              className={`relative flex flex-col items-center justify-center gap-0.5 min-h-[48px] rounded-[12px] transition-colors duration-100 cursor-pointer ${
                activeTab === "workout"
                  ? "text-accent"
                  : "text-on-surface-muted hover:text-on-surface"
              }`}
            >
              <Icon
                name="fitness_center"
                filled={activeTab === "workout"}
                className="text-[22px]"
              />
              <span className="font-label text-[11px] sm:text-[12px] font-medium">Workout</span>
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={activeTab === "progress"}
              onClick={() => setActiveTab("progress")}
              className={`flex flex-col items-center justify-center gap-0.5 min-h-[48px] rounded-[12px] transition-colors duration-100 cursor-pointer ${
                activeTab === "progress"
                  ? "text-accent"
                  : "text-on-surface-muted hover:text-on-surface"
              }`}
            >
              <Icon
                name="trending_up"
                filled={activeTab === "progress"}
                className="text-[22px]"
              />
              <span className="font-label text-[11px] sm:text-[12px] font-medium">Progress</span>
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={activeTab === "settings"}
              onClick={() => setActiveTab("settings")}
              className={`flex flex-col items-center justify-center gap-0.5 min-h-[48px] rounded-[12px] transition-colors duration-100 cursor-pointer ${
                activeTab === "settings"
                  ? "text-accent"
                  : "text-on-surface-muted hover:text-on-surface"
              }`}
            >
              <Icon
                name="settings"
                filled={activeTab === "settings"}
                className="text-[22px]"
              />
              <span className="font-label text-[11px] sm:text-[12px] font-medium">Settings</span>
            </button>
          </div>
        </nav>
      </div>

      {/* Bottom Sheets & Memory Drawer */}
      <ExerciseVideoSheet
        exercise={videoSheetExercise}
        onClose={() => setVideoSheetExercise(null)}
        onSaveCustomVideoUrl={handleSaveCustomVideoUrl}
        onAskCoach={(ex, q) => askExerciseQuestion(ex, q, coachContext)}
        onOpenFormCheck={(ex) => setFormCheckSheetExercise(ex)}
      />

      <SwapExerciseSheet
        exercise={swapSheetExercise}
        onClose={() => setSwapSheetExercise(null)}
        onFetchReplacements={handleFetchSwapReplacements}
        onSelectReplacement={handleSelectSwapReplacement}
      />

      <FormCheckSheet
        exercise={formCheckSheetExercise}
        onClose={() => setFormCheckSheetExercise(null)}
        onAnalyzeVideo={(file, exName) => analyzeFormVideo(file, exName, coachContext)}
      />

      <MemoryDrawer
        open={memoryOpen}
        onClose={() => setMemoryOpen(false)}
        onOpenCalendar={() => setCalendarOpen(true)}
        onOpenProgress={() => setActiveTab("progress")}
        unit={settings.unit}
        onToggleUnit={handleToggleUnit}
        userEmail={firebaseUser?.email}
        userDisplayName={resolvedDisplayName}
        userPhotoUrl={resolvedPhotoUrl}
        isGuest={isGuestMode && !firebaseUser}
        onSignOut={handleSignOut}
        onSignInWithGoogle={handleSignInWithGoogle}
        onboardingProfile={onboardingProfile}
        onUpdateOnboarding={handleUpdateOnboardingFromDrawer}
        profile={permanentProfile}
        onUpdateProfile={handleUpdatePermanentProfile}
        activeTempContext={activeTempContext}
        onUpdateTempExpiry={handleUpdateTempExpiry}
        onDeleteTempContext={handleDismissTempContext}
        onAddTempContext={handleAddTempContext}
        workoutHistory={workoutHistory}
        onResetDemoData={handleResetDemoData}
      />

      <CalendarModal
        open={calendarOpen}
        onClose={() => setCalendarOpen(false)}
        workoutHistory={workoutHistory}
        activeWorkout={activeWorkout}
        activeTempContext={activeTempContext}
        onOpenActiveWorkout={() => {
          setWorkoutSubView("active");
          setActiveTab("workout");
        }}
      />
    </div>
  );
}
