import {
  getActiveTemporaryContext,
  getDayOfWeek,
  getRecentWorkouts,
  getTodayISO,
} from "./storage";
import {
  buildOverloadSummaryForCoach,
  computeExercisePRs,
  formatWeightNumber,
  normalizeExerciseName,
} from "./utils/progression";
import type {
  ActiveExercise,
  ActiveWorkout,
  ChatMessage,
  CoachAttachedContext,
  FormCheckResult,
  OnboardingProfile,
  PermanentProfile,
  SwapReplacement,
  TemporaryContextItem,
  WeightUnit,
  WeeklyPreview,
  WorkoutHistoryEntry,
  WorkoutProposal,
} from "./types";

export interface CoachContextInput {
  unit: WeightUnit;
  coachTone?: string;
  trainingGoal?: string;
  defaultDurationMin?: number;
  onboardingProfile?: OnboardingProfile | null;
  permanentProfile: PermanentProfile;
  temporaryContext: TemporaryContextItem[];
  workoutHistory: WorkoutHistoryEntry[];
  activeWorkout: ActiveWorkout | null;
  weeklyPreview?: WeeklyPreview | null;
}

function buildApiContext(input: CoachContextInput) {
  const today = getTodayISO();
  const activeTemp = getActiveTemporaryContext(input.temporaryContext, today);
  const recent14 = getRecentWorkouts(input.workoutHistory, today, 14);
  const ob = input.onboardingProfile;
  const primaryGoal = ob?.primaryGoal || input.permanentProfile.goals[0] || "Hypertrophy";

  // Collect exercises from active workout + recent sessions for overload targets
  const targetInputs: Array<{ name: string; reps: string; sets: number }> = [];
  const seenKeys = new Set<string>();

  for (const ex of input.activeWorkout?.exercises || []) {
    const key = normalizeExerciseName(ex.name);
    if (!seenKeys.has(key)) {
      seenKeys.add(key);
      targetInputs.push({ name: ex.name, reps: ex.reps, sets: ex.sets });
    }
  }
  for (const w of recent14) {
    for (const ex of w.exercises || []) {
      if (targetInputs.length >= 10) break;
      if (ex.sets_completed <= 0) continue;
      const key = normalizeExerciseName(ex.name);
      if (!seenKeys.has(key)) {
        seenKeys.add(key);
        targetInputs.push({
          name: ex.name,
          reps: ex.reps,
          sets: ex.total_sets || ex.sets_completed,
        });
      }
    }
  }

  const overloadTargets = buildOverloadSummaryForCoach(
    targetInputs,
    input.workoutHistory,
    input.unit,
    primaryGoal
  );

  const exercisePRs = computeExercisePRs(input.workoutHistory, input.unit)
    .slice(0, 10)
    .map((pr) => ({
      exercise: pr.exerciseName,
      heaviest: `${formatWeightNumber(pr.heaviestWeight)} ${input.unit} × ${pr.heaviestWeightReps}`,
      heaviestDate: pr.heaviestDate,
      bestE1RM: `${formatWeightNumber(pr.bestE1RM)} ${input.unit}`,
      bestSessionVolume: `${pr.bestSessionVolume} ${input.unit}`,
    }));

  return {
    today,
    dayOfWeek: getDayOfWeek(),
    unit: input.unit,
    coachTone: input.coachTone || "Direct",
    trainingGoal: input.trainingGoal || primaryGoal,
    defaultDurationMin: input.defaultDurationMin || ob?.sessionDurationMin || 45,
    userProfile: ob
      ? {
          displayName: ob.displayName,
          primaryGoal: ob.primaryGoal,
          experienceLevel: ob.experienceLevel,
          equipmentSummary: ob.equipmentSummary,
          weeklyFrequency: ob.weeklyFrequency,
          sessionDurationMin: ob.sessionDurationMin,
          injuriesNotes: ob.injuriesNotes,
        }
      : null,
    permanentProfile: input.permanentProfile,
    temporaryContext: activeTemp,
    recentWorkouts: recent14,
    overloadTargets,
    exercisePRs,
    activeWorkout: input.activeWorkout
      ? {
          title: input.activeWorkout.title,
          status: input.activeWorkout.status,
          exercises: input.activeWorkout.exercises.map((e) => ({
            name: e.name,
            sets: e.sets,
            reps: e.reps,
          })),
        }
      : null,
    weeklyPreview: input.weeklyPreview
      ? {
          title: input.weeklyPreview.title,
          total_workouts: input.weeklyPreview.total_workouts,
          days: input.weeklyPreview.days.map((d) => ({
            day_short: d.day_short,
            day_name: d.day_name,
            is_rest: d.is_rest,
            session_title: d.session_title,
            duration_min: d.duration_min,
            focus: d.focus,
            exercises: d.exercises.map((e) => ({
              name: e.name,
              sets: e.sets,
              reps: e.reps,
            })),
          })),
        }
      : null,
  };
}

export interface CoachChatResponse {
  reply: string;
  permanent_updates?: {
    add_goals?: string[];
    add_injuries?: string[];
    add_equipment?: string[];
  };
  temporary_context?: Array<{
    note: string;
    event_date: string;
    expires_at: string;
  }>;
  workout_proposal?: Omit<WorkoutProposal, "id">;
  weekly_preview?: Omit<WeeklyPreview, "id">;
}

export async function sendCoachChat(
  message: string,
  history: ChatMessage[],
  contextInput: CoachContextInput,
  attachedContext?: CoachAttachedContext | null
): Promise<CoachChatResponse> {
  const res = await fetch("/api/coach/chat", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      message,
      history: history.slice(-8).map((m) => ({ role: m.role, text: m.text })),
      context: buildApiContext(contextInput),
      attachedContext: attachedContext || null,
    }),
  });

  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.error || "Failed to reach AI Coach.");
  }
  return data;
}

export async function fetchExerciseSwaps(
  exercise: ActiveExercise,
  reason: string,
  customNote: string,
  otherExerciseNames: string[],
  contextInput: CoachContextInput
): Promise<SwapReplacement[]> {
  const res = await fetch("/api/workout/swap", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      exercise: {
        name: exercise.name,
        sets: exercise.sets,
        reps: exercise.reps,
      },
      reason,
      customNote,
      otherExerciseNames,
      context: buildApiContext(contextInput),
    }),
  });

  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.error || "Failed to generate exercise replacements.");
  }
  return data.replacements || [];
}

export async function askExerciseQuestion(
  exercise: ActiveExercise,
  question: string,
  contextInput: CoachContextInput
): Promise<string> {
  const res = await fetch("/api/workout/exercise-qa", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      exercise: {
        name: exercise.name,
        sets: exercise.sets,
        reps: exercise.reps,
        cue: exercise.cue,
      },
      question,
      context: buildApiContext(contextInput),
    }),
  });

  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.error || "Failed to ask coach about this exercise.");
  }
  return data.answer || "";
}

export async function analyzeFormVideo(
  file: File,
  exerciseName: string | undefined,
  contextInput: CoachContextInput
): Promise<FormCheckResult> {
  const MAX_BYTES = 15 * 1024 * 1024;
  if (file.size > MAX_BYTES) {
    throw new Error(
      `Video is ${(file.size / (1024 * 1024)).toFixed(1)} MB. Please keep form check clips under 15 MB for fast analysis.`
    );
  }

  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ""));
    reader.onerror = () => reject(new Error("Could not read video file."));
    reader.readAsDataURL(file);
  });

  const commaIdx = dataUrl.indexOf(",");
  const base64 = commaIdx >= 0 ? dataUrl.slice(commaIdx + 1) : dataUrl;
  const mimeType = file.type || "video/mp4";

  const res = await fetch("/api/workout/form-check", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      videoBase64: base64,
      mimeType,
      exerciseName,
      context: buildApiContext(contextInput),
    }),
  });

  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.error || "Failed to analyze form video.");
  }
  return data;
}
