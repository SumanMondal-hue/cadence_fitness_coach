import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from "firebase/firestore";
import { db, handleFirestoreError, OperationType } from "./firebase";
import type {
  ActiveWorkout,
  ChatMessage,
  ExperienceLevel,
  OnboardingProfile,
  PermanentProfile,
  Settings,
  TemporaryContextItem,
  WeightUnit,
  WeeklyPreview,
  WorkoutHistoryEntry,
} from "./types";

const knownExistingPaths = new Set<string>();

function sanitizeId(raw: string, fallbackPrefix = "id"): string {
  const cleaned = raw.replace(/[^a-zA-Z0-9_-]/g, "_").slice(0, 120);
  return cleaned || `${fallbackPrefix}-${Date.now()}`;
}

function clampInt(value: number | undefined, fallback: number, min: number, max: number): number {
  const num = Number(value);
  if (!Number.isFinite(num)) return fallback;
  return Math.max(min, Math.min(max, Math.round(num)));
}

function clampStr(value: string | undefined, max: number, fallback = ""): string {
  const s = (value ?? fallback).trim();
  return s.slice(0, max);
}

function validISODateOrFallback(value: string | undefined, fallback: string): string {
  if (value && /^\d{4}-\d{2}-\d{2}$/.test(value)) return value;
  return fallback;
}

function cleanStringList(items: string[] | undefined, maxItems = 12, maxItemLen = 160): string[] {
  if (!Array.isArray(items)) return [];
  return items
    .map((s) => String(s ?? "").trim().slice(0, maxItemLen))
    .filter(Boolean)
    .slice(0, maxItems);
}

function stripUndefined<T>(value: T): T {
  if (Array.isArray(value)) {
    return value.map((item) => stripUndefined(item)) as unknown as T;
  }
  if (value !== null && typeof value === "object") {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (v !== undefined) {
        out[k] = stripUndefined(v);
      }
    }
    return out as T;
  }
  return value;
}

export interface LoadedCloudState {
  hasAccountDoc: boolean;
  settings: Settings;
  onboardingProfile: OnboardingProfile | null;
  permanentProfile: PermanentProfile | null;
  temporaryContext: TemporaryContextItem[];
  workoutHistory: WorkoutHistoryEntry[];
  activeWorkout: ActiveWorkout | null;
  weeklyPreview: WeeklyPreview | null;
  chatMessages: ChatMessage[];
}

export interface StreakPayload {
  currentStreak: number;
  bestStreak: number;
  completedDaysCount: number;
  lastWorkoutDate: string;
}

export async function ensureUserAccountDoc(
  uid: string,
  settings: Settings,
  streaks: StreakPayload
): Promise<void> {
  const path = `users/${uid}`;
  const ref = doc(db, "users", uid);
  const payload = {
    uid,
    unit: (settings.unit === "kg" ? "kg" : "lbs") as WeightUnit,
    restDurationSec: clampInt(settings.rest_duration_sec, 90, 15, 300),
    autoStartRest: settings.auto_start_rest ?? true,
    restSoundEnabled: settings.rest_sound_enabled ?? true,
    restVibrationEnabled: settings.rest_vibration_enabled ?? true,
    currentStreak: clampInt(streaks.currentStreak, 0, 0, 10000),
    bestStreak: clampInt(streaks.bestStreak, 0, 0, 10000),
    completedDaysCount: clampInt(streaks.completedDaysCount, 0, 0, 100000),
    lastWorkoutDate: clampStr(streaks.lastWorkoutDate, 20, ""),
  };

  try {
    if (!knownExistingPaths.has(path)) {
      const snap = await getDoc(ref);
      if (!snap.exists()) {
        await setDoc(ref, {
          ...payload,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        knownExistingPaths.add(path);
        return;
      }
      knownExistingPaths.add(path);
    }

    const { uid: _omitUid, ...updateFields } = payload;
    await updateDoc(ref, {
      ...updateFields,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function saveOnboardingProfileDoc(
  uid: string,
  onboarding: OnboardingProfile,
  permanent: PermanentProfile
): Promise<void> {
  const path = `users/${uid}/profile/onboarding`;
  const ref = doc(db, "users", uid, "profile", "onboarding");

  const safeExp: ExperienceLevel =
    onboarding.experienceLevel === "Beginner" ||
    onboarding.experienceLevel === "Intermediate" ||
    onboarding.experienceLevel === "Advanced"
      ? onboarding.experienceLevel
      : "Intermediate";

  const payload: Record<string, unknown> = {
    uid,
    displayName: clampStr(onboarding.displayName, 80, "Athlete") || "Athlete",
    primaryGoal: clampStr(onboarding.primaryGoal, 80, "Hypertrophy / Muscle Gain") || "Hypertrophy / Muscle Gain",
    experienceLevel: safeExp,
    equipmentSummary: clampStr(onboarding.equipmentSummary, 120, "Full Gym") || "Full Gym",
    weeklyFrequency: clampInt(onboarding.weeklyFrequency, 4, 1, 7),
    sessionDurationMin: clampInt(onboarding.sessionDurationMin, 45, 15, 120),
    injuriesNotes: clampStr(onboarding.injuriesNotes, 500, ""),
    goals: cleanStringList(permanent.goals, 12, 160),
    injuriesOrLimits: cleanStringList(permanent.injuries_or_limits, 12, 200),
    equipment: cleanStringList(permanent.equipment, 12, 160),
    onboardingCompleted: Boolean(onboarding.onboardingCompleted),
  };

  if (onboarding.photoUrl && onboarding.photoUrl.trim().length > 0) {
    payload.photoUrl = onboarding.photoUrl.trim().slice(0, 1000);
  }

  try {
    if (!knownExistingPaths.has(path)) {
      const snap = await getDoc(ref);
      if (!snap.exists()) {
        await setDoc(ref, {
          ...payload,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        knownExistingPaths.add(path);
        return;
      }
      knownExistingPaths.add(path);
    }

    const { uid: _omitUid, ...updateFields } = payload;
    await updateDoc(ref, {
      ...updateFields,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function saveTempContextDoc(uid: string, item: TemporaryContextItem): Promise<void> {
  const id = sanitizeId(item.id, "ctx");
  const path = `users/${uid}/tempContext/${id}`;
  const ref = doc(db, "users", uid, "tempContext", id);
  const todayFallback = new Date().toISOString().slice(0, 10);

  const payload = {
    id,
    uid,
    note: clampStr(item.note, 160, "Readiness note") || "Readiness note",
    eventDate: validISODateOrFallback(item.event_date, todayFallback),
    expiresAt: validISODateOrFallback(item.expires_at, todayFallback),
  };

  try {
    if (!knownExistingPaths.has(path)) {
      const snap = await getDoc(ref);
      if (!snap.exists()) {
        await setDoc(ref, {
          ...payload,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        knownExistingPaths.add(path);
        return;
      }
      knownExistingPaths.add(path);
    }

    await updateDoc(ref, {
      note: payload.note,
      eventDate: payload.eventDate,
      expiresAt: payload.expiresAt,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteTempContextDoc(uid: string, contextId: string): Promise<void> {
  const id = sanitizeId(contextId, "ctx");
  const path = `users/${uid}/tempContext/${id}`;
  const ref = doc(db, "users", uid, "tempContext", id);
  try {
    await deleteDoc(ref);
    knownExistingPaths.delete(path);
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function saveWorkoutHistoryDoc(
  uid: string,
  entry: WorkoutHistoryEntry
): Promise<void> {
  const id = sanitizeId(entry.id, "hist");
  const path = `users/${uid}/workouts/${id}`;
  const ref = doc(db, "users", uid, "workouts", id);
  const todayFallback = new Date().toISOString().slice(0, 10);

  const payload = stripUndefined({
    id,
    uid,
    date: validISODateOrFallback(entry.date, todayFallback),
    completedAt: clampStr(entry.completed_at, 64, new Date().toISOString()),
    title: clampStr(entry.title, 120, "Workout") || "Workout",
    durationMin: clampInt(entry.duration_min, 45, 1, 300),
    unit: entry.unit === "kg" ? "kg" : "lbs",
    reflection: clampStr(entry.reflection, 500, ""),
    ...(entry.effort ? { effort: entry.effort } : {}),
    exercises: (entry.exercises || []).slice(0, 25),
  });

  try {
    if (!knownExistingPaths.has(path)) {
      const snap = await getDoc(ref);
      if (!snap.exists()) {
        await setDoc(ref, {
          ...payload,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        knownExistingPaths.add(path);
        return;
      }
      knownExistingPaths.add(path);
    }

    await updateDoc(ref, {
      reflection: payload.reflection,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function saveActiveWorkoutDoc(
  uid: string,
  activeWorkout: ActiveWorkout | null
): Promise<void> {
  const path = `users/${uid}/activeWorkout/current`;
  const ref = doc(db, "users", uid, "activeWorkout", "current");

  const payload = activeWorkout
    ? stripUndefined({
        uid,
        hasActive: true,
        id: sanitizeId(activeWorkout.id, "wk"),
        date: clampStr(activeWorkout.date, 20, ""),
        title: clampStr(activeWorkout.title, 120, "Workout") || "Workout",
        durationMin: clampInt(activeWorkout.duration_min, 45, 0, 300),
        status: activeWorkout.status === "draft" ? "draft" : "locked",
        exercises: (activeWorkout.exercises || []).slice(0, 25),
      })
    : {
        uid,
        hasActive: false,
        id: "",
        date: "",
        title: "",
        durationMin: 0,
        status: "draft" as const,
        exercises: [],
      };

  try {
    if (!knownExistingPaths.has(path)) {
      const snap = await getDoc(ref);
      if (!snap.exists()) {
        await setDoc(ref, {
          ...payload,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        knownExistingPaths.add(path);
        return;
      }
      knownExistingPaths.add(path);
    }

    const { uid: _omitUid, ...updateFields } = payload;
    await updateDoc(ref, {
      ...updateFields,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function saveWeeklyPlanDoc(uid: string, weekly: WeeklyPreview): Promise<void> {
  const path = `users/${uid}/weeklyPlan/current`;
  const ref = doc(db, "users", uid, "weeklyPlan", "current");

  const payload = stripUndefined({
    uid,
    id: sanitizeId(weekly.id || "week-current", "week"),
    title: clampStr(weekly.title, 120, "Weekly Split") || "Weekly Split",
    totalWorkouts: clampInt(weekly.total_workouts, 4, 0, 14),
    estimatedWeeklySets: clampInt(weekly.estimated_weekly_sets, 40, 0, 300),
    estimatedVolumeLabel: clampStr(weekly.estimated_volume_label, 80, ""),
    periodizationInsight: clampStr(weekly.periodization_insight, 800, ""),
    muscleDistribution: (weekly.muscle_distribution || []).slice(0, 8),
    days: (weekly.days || []).slice(0, 7),
  });

  try {
    if (!knownExistingPaths.has(path)) {
      const snap = await getDoc(ref);
      if (!snap.exists()) {
        await setDoc(ref, {
          ...payload,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        knownExistingPaths.add(path);
        return;
      }
      knownExistingPaths.add(path);
    }

    const { uid: _omitUid, ...updateFields } = payload;
    await updateDoc(ref, {
      ...updateFields,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function saveChatMessageDoc(uid: string, message: ChatMessage): Promise<void> {
  const id = sanitizeId(message.id, "msg");
  const path = `users/${uid}/chatMessages/${id}`;
  if (knownExistingPaths.has(path)) return;

  const ref = doc(db, "users", uid, "chatMessages", id);
  const payload: Record<string, unknown> = {
    id,
    uid,
    role: message.role === "user" ? "user" : "coach",
    text: clampStr(message.text, 4000, ""),
    createdAtIso: clampStr(message.created_at, 64, new Date().toISOString()),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  if (message.workout_proposal) {
    payload.workoutProposal = stripUndefined(message.workout_proposal);
  }
  if (message.weekly_preview) {
    payload.weeklyPreview = stripUndefined(message.weekly_preview);
  }
  if (message.form_check) {
    payload.formCheck = stripUndefined(message.form_check);
  }
  if (message.extracted_badges && message.extracted_badges.length > 0) {
    payload.extractedBadges = cleanStringList(message.extracted_badges, 12, 160);
  }
  if (message.video_preview?.label) {
    payload.videoLabel = clampStr(message.video_preview.label, 160, "Form Check Clip");
  }

  try {
    await setDoc(ref, payload);
    knownExistingPaths.add(path);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function loadUserCloudData(uid: string): Promise<LoadedCloudState> {
  knownExistingPaths.clear();

  let hasAccountDoc = false;
  let settings: Settings = {
    unit: "lbs",
    rest_duration_sec: 90,
    auto_start_rest: true,
    rest_sound_enabled: true,
    rest_vibration_enabled: true,
  };

  const userPath = `users/${uid}`;
  try {
    const userSnap = await getDoc(doc(db, "users", uid));
    if (userSnap.exists()) {
      hasAccountDoc = true;
      knownExistingPaths.add(userPath);
      const d = userSnap.data();
      settings = {
        unit: d.unit === "kg" ? "kg" : "lbs",
        rest_duration_sec: typeof d.restDurationSec === "number" ? d.restDurationSec : 90,
        auto_start_rest: typeof d.autoStartRest === "boolean" ? d.autoStartRest : true,
        rest_sound_enabled: typeof d.restSoundEnabled === "boolean" ? d.restSoundEnabled : true,
        rest_vibration_enabled:
          typeof d.restVibrationEnabled === "boolean" ? d.restVibrationEnabled : true,
      };
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, userPath);
  }

  let onboardingProfile: OnboardingProfile | null = null;
  let permanentProfile: PermanentProfile | null = null;
  const profilePath = `users/${uid}/profile/onboarding`;
  try {
    const profileSnap = await getDoc(doc(db, "users", uid, "profile", "onboarding"));
    if (profileSnap.exists()) {
      knownExistingPaths.add(profilePath);
      const d = profileSnap.data();
      onboardingProfile = {
        displayName: String(d.displayName || "Athlete"),
        photoUrl: typeof d.photoUrl === "string" ? d.photoUrl : undefined,
        primaryGoal: String(d.primaryGoal || "Hypertrophy / Muscle Gain"),
        experienceLevel:
          d.experienceLevel === "Beginner" ||
          d.experienceLevel === "Intermediate" ||
          d.experienceLevel === "Advanced"
            ? d.experienceLevel
            : "Intermediate",
        equipmentSummary: String(d.equipmentSummary || "Full Gym"),
        weeklyFrequency: typeof d.weeklyFrequency === "number" ? d.weeklyFrequency : 4,
        sessionDurationMin: typeof d.sessionDurationMin === "number" ? d.sessionDurationMin : 45,
        injuriesNotes: String(d.injuriesNotes || ""),
        onboardingCompleted: Boolean(d.onboardingCompleted),
      };
      permanentProfile = {
        goals: Array.isArray(d.goals) ? d.goals.map(String) : [onboardingProfile.primaryGoal],
        injuries_or_limits: Array.isArray(d.injuriesOrLimits)
          ? d.injuriesOrLimits.map(String)
          : [],
        equipment: Array.isArray(d.equipment)
          ? d.equipment.map(String)
          : [onboardingProfile.equipmentSummary],
      };
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, profilePath);
  }

  let temporaryContext: TemporaryContextItem[] = [];
  const tempPath = `users/${uid}/tempContext`;
  try {
    const q = query(collection(db, "users", uid, "tempContext"), where("uid", "==", uid), limit(30));
    const snap = await getDocs(q);
    temporaryContext = snap.docs.map((docSnap) => {
      knownExistingPaths.add(`${tempPath}/${docSnap.id}`);
      const d = docSnap.data();
      return {
        id: String(d.id || docSnap.id),
        note: String(d.note || ""),
        event_date: String(d.eventDate || ""),
        expires_at: String(d.expiresAt || ""),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, tempPath);
  }

  let workoutHistory: WorkoutHistoryEntry[] = [];
  const workoutsPath = `users/${uid}/workouts`;
  try {
    const q = query(collection(db, "users", uid, "workouts"), where("uid", "==", uid), limit(100));
    const snap = await getDocs(q);
    workoutHistory = snap.docs
      .map((docSnap) => {
        knownExistingPaths.add(`${workoutsPath}/${docSnap.id}`);
        const d = docSnap.data();
        return {
          id: String(d.id || docSnap.id),
          date: String(d.date || ""),
          completed_at: String(d.completedAt || ""),
          title: String(d.title || "Workout"),
          duration_min: typeof d.durationMin === "number" ? d.durationMin : 45,
          unit: (d.unit === "kg" ? "kg" : "lbs") as WeightUnit,
          reflection: String(d.reflection || ""),
          ...(d.effort === "light" || d.effort === "solid" || d.effort === "too_hard"
            ? { effort: d.effort }
            : {}),
          exercises: Array.isArray(d.exercises) ? d.exercises : [],
        };
      })
      .sort((a, b) => (b.completed_at || b.date).localeCompare(a.completed_at || a.date));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, workoutsPath);
  }

  let activeWorkout: ActiveWorkout | null = null;
  const activePath = `users/${uid}/activeWorkout/current`;
  try {
    const snap = await getDoc(doc(db, "users", uid, "activeWorkout", "current"));
    if (snap.exists()) {
      knownExistingPaths.add(activePath);
      const d = snap.data();
      if (d.hasActive) {
        activeWorkout = {
          id: String(d.id || `wk-${Date.now()}`),
          date: String(d.date || ""),
          title: String(d.title || "Workout"),
          duration_min: typeof d.durationMin === "number" ? d.durationMin : 45,
          status: d.status === "draft" ? "draft" : "locked",
          exercises: Array.isArray(d.exercises) ? d.exercises : [],
        };
      }
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, activePath);
  }

  let weeklyPreview: WeeklyPreview | null = null;
  const weeklyPath = `users/${uid}/weeklyPlan/current`;
  try {
    const snap = await getDoc(doc(db, "users", uid, "weeklyPlan", "current"));
    if (snap.exists()) {
      knownExistingPaths.add(weeklyPath);
      const d = snap.data();
      weeklyPreview = {
        id: String(d.id || "week-current"),
        title: String(d.title || "Weekly Split"),
        total_workouts: typeof d.totalWorkouts === "number" ? d.totalWorkouts : 4,
        estimated_weekly_sets:
          typeof d.estimatedWeeklySets === "number" ? d.estimatedWeeklySets : 40,
        estimated_volume_label: String(d.estimatedVolumeLabel || ""),
        periodization_insight: String(d.periodizationInsight || ""),
        muscle_distribution: Array.isArray(d.muscleDistribution) ? d.muscleDistribution : [],
        days: Array.isArray(d.days) ? d.days : [],
      };
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, weeklyPath);
  }

  let chatMessages: ChatMessage[] = [];
  const chatPath = `users/${uid}/chatMessages`;
  try {
    const q = query(collection(db, "users", uid, "chatMessages"), where("uid", "==", uid), limit(60));
    const snap = await getDocs(q);
    chatMessages = snap.docs
      .map((docSnap) => {
        knownExistingPaths.add(`${chatPath}/${docSnap.id}`);
        const d = docSnap.data();
        const msg: ChatMessage = {
          id: String(d.id || docSnap.id),
          role: d.role === "user" ? "user" : "coach",
          text: String(d.text || ""),
          created_at: String(d.createdAtIso || ""),
        };
        if (d.workoutProposal) msg.workout_proposal = d.workoutProposal;
        if (d.weeklyPreview) msg.weekly_preview = d.weeklyPreview;
        if (d.formCheck) msg.form_check = d.formCheck;
        if (Array.isArray(d.extractedBadges)) msg.extracted_badges = d.extractedBadges;
        if (typeof d.videoLabel === "string") {
          msg.video_preview = { label: d.videoLabel };
        }
        return msg;
      })
      .sort((a, b) => a.created_at.localeCompare(b.created_at));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, chatPath);
  }

  return {
    hasAccountDoc,
    settings,
    onboardingProfile,
    permanentProfile,
    temporaryContext,
    workoutHistory,
    activeWorkout,
    weeklyPreview,
    chatMessages,
  };
}
