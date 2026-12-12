export type WeightUnit = "kg" | "lbs";
export type DistanceUnit = "km" | "mi";
export type CoachTone = "Supportive" | "Direct" | "Analytical";
export type TrainingGoal = "Hypertrophy" | "Strength" | "Athletic" | "General Fitness";
export type AccentColor = "lime" | "coral" | "cyan" | "violet";
export type ThemeMode = "dark" | "light";

export interface Settings {
  unit: WeightUnit;
  distance_unit?: DistanceUnit;
  rest_duration_sec?: number;
  auto_start_rest?: boolean;
  rest_sound_enabled?: boolean;
  rest_vibration_enabled?: boolean;
  keep_screen_awake?: boolean;
  show_rpe_column?: boolean;
  auto_fill_previous_weights?: boolean;
  coach_tone?: CoachTone;
  training_goal?: TrainingGoal;
  default_duration_min?: number;
  default_context_expiry_days?: number;
  demo_auto_loop?: boolean;
  demo_mute_by_default?: boolean;
  demo_default_speed?: 0.5 | 1;
  accent_color?: AccentColor;
  theme?: ThemeMode;
}

export type ExperienceLevel = "Beginner" | "Intermediate" | "Advanced";

export interface OnboardingProfile {
  displayName: string;
  photoUrl?: string;
  primaryGoal: string;
  experienceLevel: ExperienceLevel;
  equipmentSummary: string;
  weeklyFrequency: number;
  sessionDurationMin: number;
  injuriesNotes: string;
  onboardingCompleted: boolean;
}

export interface PermanentProfile {
  goals: string[];
  injuries_or_limits: string[];
  equipment: string[];
}

export interface TemporaryContextItem {
  id: string;
  note: string;
  event_date: string; // YYYY-MM-DD
  expires_at: string; // YYYY-MM-DD
}

export interface CompletedSet {
  weight: string;
  reps: string;
  rpe?: string;
  done: boolean;
}

export interface ActiveExercise {
  id: string;
  name: string;
  muscleGroup?: string;
  sets: number;
  reps: string;
  cue: string;
  demo_query: string;
  key_cues: string[];
  custom_video_url?: string;
  completed_sets: CompletedSet[];
}

export interface ActiveWorkout {
  id: string;
  date: string; // YYYY-MM-DD
  title: string;
  duration_min: number;
  status: "draft" | "locked";
  exercises: ActiveExercise[];
}

export type SessionEffort = "light" | "solid" | "too_hard";

export interface LoggedWorkingSet {
  weight: string;
  reps: string;
  rpe?: string;
  unit?: WeightUnit;
}

export interface WorkoutHistoryExercise {
  name: string;
  sets_completed: number;
  total_sets: number;
  top_weight: string;
  reps: string;
  logged_sets?: LoggedWorkingSet[];
  muscle_group?: string;
}

export interface WorkoutHistoryEntry {
  id: string;
  date: string; // YYYY-MM-DD
  completed_at: string; // ISO timestamp
  title: string;
  duration_min: number;
  unit: WeightUnit;
  reflection: string;
  effort?: SessionEffort;
  exercises: WorkoutHistoryExercise[];
}

export interface ProposedExercise {
  name: string;
  sets: number;
  reps: string;
  cue: string;
  demo_query: string;
  key_cues: string[];
  suggested_weight: number;
}

export interface WorkoutProposal {
  id: string;
  title: string;
  duration_min: number;
  exercises: ProposedExercise[];
}

export interface MuscleDistributionItem {
  group: string;
  sets: number;
  percentage: number;
}

export interface WeeklyScheduleDay {
  day_short: string; // Mon..Sun
  day_name: string; // Monday..Sunday
  is_rest: boolean;
  is_today: boolean;
  session_title: string;
  duration_min: number;
  focus: string;
  exercises: ProposedExercise[];
}

export interface WeeklyPreview {
  id: string;
  title: string;
  total_workouts: number;
  estimated_weekly_sets: number;
  estimated_volume_label: string;
  periodization_insight: string;
  muscle_distribution: MuscleDistributionItem[];
  days: WeeklyScheduleDay[];
}

export interface FormCheckCue {
  timestamp: string;
  observation: string;
  status: "good" | "fix";
}

export interface FormCheckResult {
  exercise_detected: string;
  summary: string;
  cues: FormCheckCue[];
  next_set_fix: string;
}

export interface CoachAttachedContext {
  id: string;
  kind: "session" | "weekly" | "active_workout";
  label: string;
  dayShort?: string;
  dayName?: string;
  dayDateISO?: string;
  sessionTitle?: string;
  focus?: string;
  durationMin?: number;
  exercises?: Array<{ name: string; sets: number; reps: string }>;
  weeklySummary?: {
    title: string;
    totalWorkouts: number;
    days: Array<{
      day_short: string;
      day_name: string;
      is_rest: boolean;
      session_title: string;
      focus: string;
      duration_min: number;
    }>;
  };
}

export interface ChatMessage {
  id: string;
  role: "user" | "coach";
  text: string;
  created_at: string;
  attached_context_label?: string;
  workout_proposal?: WorkoutProposal;
  weekly_preview?: WeeklyPreview;
  video_preview?: {
    url?: string;
    label: string;
  };
  form_check?: FormCheckResult;
  extracted_badges?: string[];
}

export interface SwapReplacement {
  name: string;
  sets: number;
  reps: string;
  cue: string;
  rationale: string;
  demo_query: string;
  key_cues: string[];
  suggested_weight: number;
}
