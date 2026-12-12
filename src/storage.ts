import type {
  ActiveWorkout,
  ChatMessage,
  OnboardingProfile,
  PermanentProfile,
  Settings,
  TemporaryContextItem,
  WeightUnit,
  WeeklyPreview,
  WeeklyScheduleDay,
  WorkoutHistoryEntry,
  WorkoutProposal,
} from "./types";

export const SCHEMA_VERSION = 2;

export const STORAGE_KEYS = {
  SETTINGS: "settings",
  PERMANENT_PROFILE: "permanent_profile",
  TEMPORARY_CONTEXT: "temporary_context",
  ACTIVE_WORKOUT: "active_workout",
  WORKOUT_HISTORY: "workout_history",
  CHAT_MESSAGES: "chat_messages",
  WEEKLY_PREVIEW: "weekly_preview",
  INITIALIZED: "cadence_initialized_v1",
  SCHEMA_VERSION: "cadence_schema_version",
} as const;

export function getTodayISO(date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function addDaysISO(baseISO: string, days: number): string {
  const dt = new Date(`${baseISO}T12:00:00`);
  dt.setDate(dt.getDate() + days);
  return getTodayISO(dt);
}

export function getDayOfWeek(date = new Date()): string {
  return date.toLocaleDateString("en-US", { weekday: "long" });
}

export function formatHeaderDate(isoDate: string): string {
  const dt = new Date(`${isoDate}T12:00:00`);
  if (Number.isNaN(dt.getTime())) return isoDate;
  return dt.toLocaleDateString("en-US", {
    weekday: "short",
    month: "short",
    day: "numeric",
  });
}

export function formatMonthDay(isoDate: string): string {
  const dt = new Date(`${isoDate}T12:00:00`);
  if (Number.isNaN(dt.getTime())) return isoDate;
  return dt.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
  });
}

export function daysBetweenISO(aISO: string, bISO: string): number {
  const a = new Date(`${aISO}T00:00:00`).getTime();
  const b = new Date(`${bISO}T00:00:00`).getTime();
  if (Number.isNaN(a) || Number.isNaN(b)) return 999;
  return Math.abs(Math.round((b - a) / (1000 * 60 * 60 * 24)));
}

export function getActiveTemporaryContext(
  items: TemporaryContextItem[],
  today = getTodayISO()
): TemporaryContextItem[] {
  return items.filter((item) => Boolean(item.expires_at) && item.expires_at >= today);
}

export function getRecentWorkouts(
  history: WorkoutHistoryEntry[],
  today = getTodayISO(),
  maxDays = 14
): WorkoutHistoryEntry[] {
  return history.filter((w) => w.date && daysBetweenISO(w.date, today) <= maxDays);
}

export function convertWeightValue(value: string, from: WeightUnit, to: WeightUnit): string {
  if (from === to) return value;
  const num = parseFloat(value);
  if (Number.isNaN(num) || num <= 0) return value;
  if (from === "lbs" && to === "kg") {
    const kg = Math.round((num / 2.20462) * 2) / 2;
    return String(kg);
  }
  const lbs = Math.round((num * 2.20462) / 2.5) * 2.5;
  return String(lbs);
}

export function getDefaultSettings(unit: WeightUnit = "lbs"): Settings {
  return {
    unit,
    distance_unit: unit === "kg" ? "km" : "mi",
    rest_duration_sec: 90,
    auto_start_rest: true,
    rest_sound_enabled: true,
    rest_vibration_enabled: true,
    keep_screen_awake: true,
    show_rpe_column: false,
    auto_fill_previous_weights: true,
    coach_tone: "Direct",
    training_goal: "Hypertrophy",
    default_duration_min: 45,
    default_context_expiry_days: 2,
    demo_auto_loop: true,
    demo_mute_by_default: true,
    demo_default_speed: 1,
    accent_color: "lime",
    theme: "dark",
  };
}

export function buildSeedData(unit: WeightUnit = "lbs") {
  const today = getTodayISO();
  const inThreeDays = addDaysISO(today, 3);

  const settings: Settings = getDefaultSettings(unit);

  const permanent_profile: PermanentProfile = {
    goals: ["Lean muscle & upper-body strength", "4 days/week training split"],
    injuries_or_limits: [
      "Left shoulder impingement — avoid steep 45° pressing",
      "Protect lower back when fatigued",
    ],
    equipment: ["Commercial gym (dumbbells, cables, machines, barbell)"],
  };

  const temporary_context: TemporaryContextItem[] = [
    {
      id: "ctx-softball",
      note: "Softball double header",
      event_date: inThreeDays,
      expires_at: inThreeDays,
    },
    {
      id: "ctx-sleep",
      note: "5h sleep · Lower recovery",
      event_date: today,
      expires_at: addDaysISO(today, 1),
    },
  ];

  const wBench = unit === "lbs" ? "55" : "25";
  const wLat = unit === "lbs" ? "15" : "7";
  const wPlank = unit === "lbs" ? "25" : "10";
  const wFly = unit === "lbs" ? "35" : "16";

  const proposalExercises = [
    {
      name: "Incline Dumbbell Press",
      sets: 3,
      reps: "8–10",
      cue: "30° bench, tuck elbows slightly to protect left shoulder",
      demo_query: "Incline Dumbbell Press proper form short",
      key_cues: [
        "Setup: Set bench to 30°, pin shoulder blades, feet flat.",
        "Execution: Lower for 2 s with elbows tucked 45°; drive up smoothly.",
        "Avoid: Flaring elbows to 90° or bouncing dumbbells off the chest.",
      ],
      suggested_weight: Number(wBench),
    },
    {
      name: "Cable Lateral Raise",
      sets: 3,
      reps: "12–15",
      cue: "Lead with elbows, pause 1 s at shoulder height",
      demo_query: "Cable Lateral Raise proper form short",
      key_cues: [
        "Setup: Set pulley at wrist height and step slightly away for constant tension.",
        "Execution: Sweep arm 20° forward in the scapular plane; pause 1 s at top.",
        "Avoid: Shrugging your upper traps or swinging torso momentum.",
      ],
      suggested_weight: Number(wLat),
    },
    {
      name: "Weighted Plank",
      sets: 3,
      reps: "45 s",
      cue: "Brace ribs down, squeeze glutes, breathe steady",
      demo_query: "Weighted Plank proper form core bracing short",
      key_cues: [
        "Setup: Stack elbows directly under shoulders with feet hip-width apart.",
        "Execution: Tuck pelvis slightly toward ribs and hold steady breath.",
        "Avoid: Letting hips sag or arching the lower back.",
      ],
      suggested_weight: Number(wPlank),
    },
    {
      name: "Seated Cable Fly",
      sets: 3,
      reps: "12–15",
      cue: "Chest tall on pad, soft bend in elbows throughout",
      demo_query: "Seated Cable Chest Fly proper form short",
      key_cues: [
        "Setup: Support upper back firmly on the bench; set pulleys at mid-chest.",
        "Execution: Sweep handles together in a wide arc and squeeze for 1 s.",
        "Avoid: Letting shoulders roll forward at the bottom stretch.",
      ],
      suggested_weight: Number(wFly),
    },
    {
      name: "Dead Bug",
      sets: 3,
      reps: "10 / side",
      cue: "Press lower back flat into floor as limbs extend",
      demo_query: "Dead Bug core exercise proper form short",
      key_cues: [
        "Setup: Lie flat with knees over hips and arms reaching straight up.",
        "Execution: Exhale slowly as opposite arm and leg lower with control.",
        "Avoid: Letting your lower back peel off the mat.",
      ],
      suggested_weight: 0,
    },
  ];

  const active_workout: ActiveWorkout = {
    id: "wk-initial-1",
    date: today,
    title: "Upper Push & Core",
    duration_min: 45,
    status: "locked",
    exercises: proposalExercises.slice(0, 3).map((ex, idx) => ({
      id: `ex-${idx + 1}`,
      name: ex.name,
      sets: ex.sets,
      reps: ex.reps,
      cue: ex.cue,
      demo_query: ex.demo_query,
      key_cues: ex.key_cues,
      completed_sets: Array.from({ length: ex.sets }, (_, sIdx) => ({
        weight: String(ex.suggested_weight),
        reps: ex.reps.includes("s") ? ex.reps : sIdx === 0 && idx === 0 ? "9" : ex.reps,
        done: idx === 0 && sIdx === 0,
      })),
    })),
  };

  const oneDayAgo = addDaysISO(today, -1);
  const twoDaysAgo = addDaysISO(today, -2);
  const threeDaysAgo = addDaysISO(today, -3);
  const sixDaysAgo = addDaysISO(today, -6);
  const nineDaysAgo = addDaysISO(today, -9);
  const twelveDaysAgo = addDaysISO(today, -12);
  const sixteenDaysAgo = addDaysISO(today, -16);

  const wVal = (lbs: number) =>
    unit === "lbs" ? String(lbs) : String(Math.round((lbs / 2.20462) * 2) / 2);
  const mkSets = (lbs: number, reps: string, count = 3, rpe = "8") =>
    Array.from({ length: count }, () => ({ weight: wVal(lbs), reps, unit, rpe }));

  const workout_history: WorkoutHistoryEntry[] = [
    {
      id: "hist-1",
      date: oneDayAgo,
      completed_at: `${oneDayAgo}T18:20:00.000Z`,
      title: "Lower Strength & Mobility",
      duration_min: 50,
      unit,
      effort: "solid",
      reflection: "Hamstrings felt loose after warm-up; smooth depth on squats.",
      exercises: [
        {
          name: "Goblet Squat",
          muscle_group: "Legs",
          sets_completed: 3,
          total_sets: 3,
          top_weight: wVal(65),
          reps: "10",
          logged_sets: mkSets(65, "10", 3, "8"),
        },
        {
          name: "Dumbbell RDL",
          muscle_group: "Legs",
          sets_completed: 3,
          total_sets: 3,
          top_weight: wVal(45),
          reps: "10",
          logged_sets: mkSets(45, "10", 3, "7.5"),
        },
        {
          name: "Seated Leg Curl",
          muscle_group: "Legs",
          sets_completed: 3,
          total_sets: 3,
          top_weight: wVal(90),
          reps: "12",
          logged_sets: mkSets(90, "12", 3, "8.5"),
        },
      ],
    },
    {
      id: "hist-2",
      date: twoDaysAgo,
      completed_at: `${twoDaysAgo}T17:45:00.000Z`,
      title: "Upper Pull & Rear Delts",
      duration_min: 45,
      unit,
      effort: "solid",
      reflection: "Grip held up well on chest-supported rows; zero shoulder pinch.",
      exercises: [
        {
          name: "Chest-Supported Row",
          muscle_group: "Back",
          sets_completed: 4,
          total_sets: 4,
          top_weight: wVal(70),
          reps: "10",
          logged_sets: mkSets(70, "10", 4, "8"),
        },
        {
          name: "Neutral Lat Pulldown",
          muscle_group: "Back",
          sets_completed: 3,
          total_sets: 3,
          top_weight: wVal(110),
          reps: "10",
          logged_sets: mkSets(110, "10", 3, "8"),
        },
        {
          name: "Cable Face Pull",
          muscle_group: "Shoulders",
          sets_completed: 3,
          total_sets: 3,
          top_weight: wVal(35),
          reps: "15",
          logged_sets: mkSets(35, "15", 3, "7.5"),
        },
      ],
    },
    {
      id: "hist-3",
      date: threeDaysAgo,
      completed_at: `${threeDaysAgo}T11:10:00.000Z`,
      title: "Upper Push & Core",
      duration_min: 45,
      unit,
      effort: "solid",
      reflection: "Hit all 10s on 30° incline press with smooth shoulder control.",
      exercises: [
        {
          name: "Incline Dumbbell Press",
          muscle_group: "Chest",
          sets_completed: 3,
          total_sets: 3,
          top_weight: wVal(55),
          reps: "10",
          logged_sets: mkSets(55, "10", 3, "8.5"),
        },
        {
          name: "Cable Lateral Raise",
          muscle_group: "Shoulders",
          sets_completed: 3,
          total_sets: 3,
          top_weight: wVal(15),
          reps: "14",
          logged_sets: mkSets(15, "14", 3, "8"),
        },
        {
          name: "Weighted Plank",
          muscle_group: "Core & Conditioning",
          sets_completed: 3,
          total_sets: 3,
          top_weight: wVal(25),
          reps: "45 s",
          logged_sets: mkSets(25, "45 s", 3, "8"),
        },
      ],
    },
    {
      id: "hist-4",
      date: sixDaysAgo,
      completed_at: `${sixDaysAgo}T18:05:00.000Z`,
      title: "Lower Strength & Mobility",
      duration_min: 48,
      unit,
      effort: "solid",
      reflection: "Steady tempo on squats, increased bell by 5 lbs next session.",
      exercises: [
        {
          name: "Goblet Squat",
          muscle_group: "Legs",
          sets_completed: 3,
          total_sets: 3,
          top_weight: wVal(60),
          reps: "10",
          logged_sets: mkSets(60, "10", 3, "8"),
        },
        {
          name: "Dumbbell RDL",
          muscle_group: "Legs",
          sets_completed: 3,
          total_sets: 3,
          top_weight: wVal(40),
          reps: "10",
          logged_sets: mkSets(40, "10", 3, "7.5"),
        },
        {
          name: "Dead Bug",
          muscle_group: "Core & Conditioning",
          sets_completed: 3,
          total_sets: 3,
          top_weight: "0",
          reps: "10",
          logged_sets: mkSets(0, "10", 3, "7"),
        },
      ],
    },
    {
      id: "hist-5",
      date: nineDaysAgo,
      completed_at: `${nineDaysAgo}T17:30:00.000Z`,
      title: "Upper Push & Core",
      duration_min: 45,
      unit,
      effort: "solid",
      reflection: "Dialed in 30° bench angle; got 8–9 reps across sets.",
      exercises: [
        {
          name: "Incline Dumbbell Press",
          muscle_group: "Chest",
          sets_completed: 3,
          total_sets: 3,
          top_weight: wVal(55),
          reps: "9",
          logged_sets: [
            { weight: wVal(55), reps: "9", unit, rpe: "8" },
            { weight: wVal(55), reps: "9", unit, rpe: "8.5" },
            { weight: wVal(55), reps: "8", unit, rpe: "9" },
          ],
        },
        {
          name: "Cable Lateral Raise",
          muscle_group: "Shoulders",
          sets_completed: 3,
          total_sets: 3,
          top_weight: wVal(15),
          reps: "12",
          logged_sets: mkSets(15, "12", 3, "8"),
        },
        {
          name: "Seated Cable Fly",
          muscle_group: "Chest",
          sets_completed: 3,
          total_sets: 3,
          top_weight: wVal(35),
          reps: "12",
          logged_sets: mkSets(35, "12", 3, "8"),
        },
      ],
    },
    {
      id: "hist-6",
      date: twelveDaysAgo,
      completed_at: `${twelveDaysAgo}T17:15:00.000Z`,
      title: "Upper Pull & Rear Delts",
      duration_min: 44,
      unit,
      effort: "solid",
      reflection: "Strong lat pull-downs and clean rear delt squeezes.",
      exercises: [
        {
          name: "Chest-Supported Row",
          muscle_group: "Back",
          sets_completed: 3,
          total_sets: 3,
          top_weight: wVal(65),
          reps: "10",
          logged_sets: mkSets(65, "10", 3, "8"),
        },
        {
          name: "Neutral Lat Pulldown",
          muscle_group: "Back",
          sets_completed: 3,
          total_sets: 3,
          top_weight: wVal(105),
          reps: "10",
          logged_sets: mkSets(105, "10", 3, "8"),
        },
        {
          name: "Cable Face Pull",
          muscle_group: "Shoulders",
          sets_completed: 3,
          total_sets: 3,
          top_weight: wVal(30),
          reps: "15",
          logged_sets: mkSets(30, "15", 3, "7.5"),
        },
      ],
    },
    {
      id: "hist-6b",
      date: sixteenDaysAgo,
      completed_at: `${sixteenDaysAgo}T17:15:00.000Z`,
      title: "Upper Push & Core",
      duration_min: 45,
      unit,
      effort: "solid",
      reflection: "First week back on incline pressing; zero shoulder discomfort.",
      exercises: [
        {
          name: "Incline Dumbbell Press",
          muscle_group: "Chest",
          sets_completed: 3,
          total_sets: 3,
          top_weight: wVal(50),
          reps: "10",
          logged_sets: mkSets(50, "10", 3, "8"),
        },
        {
          name: "Cable Lateral Raise",
          muscle_group: "Shoulders",
          sets_completed: 3,
          total_sets: 3,
          top_weight: wVal(12.5),
          reps: "14",
          logged_sets: [
            { weight: wVal(12.5), reps: "14", unit, rpe: "8" },
            { weight: wVal(12.5), reps: "14", unit, rpe: "8" },
            { weight: wVal(12.5), reps: "12", unit, rpe: "8.5" },
          ],
        },
      ],
    },
    ...(() => {
      const w = (lbs: number) =>
        unit === "lbs" ? String(lbs) : String(Math.round((lbs / 2.20462) * 2) / 2);
      const makeSets = (lbs: number, reps: string, count = 3) =>
        Array.from({ length: count }, () => ({ weight: w(lbs), reps, unit, rpe: "8" }));

      const olderTemplates: Array<{
        id: string;
        daysAgo: number;
        title: string;
        duration_min: number;
        effort: "light" | "solid" | "too_hard";
        reflection: string;
        exercises: WorkoutHistoryEntry["exercises"];
      }> = [
        {
          id: "hist-7",
          daysAgo: 19,
          title: "Lower Strength & Core",
          duration_min: 50,
          effort: "solid",
          reflection: "Depth felt crisp on Back Squat; core braced cleanly.",
          exercises: [
            { name: "Back Squat", muscle_group: "Legs", sets_completed: 4, total_sets: 4, top_weight: w(185), reps: "6", logged_sets: makeSets(185, "6", 4) },
            { name: "Romanian Deadlift", muscle_group: "Legs", sets_completed: 3, total_sets: 3, top_weight: w(155), reps: "8", logged_sets: makeSets(155, "8", 3) },
            { name: "Weighted Plank", muscle_group: "Core & Conditioning", sets_completed: 3, total_sets: 3, top_weight: w(25), reps: "45 s", logged_sets: makeSets(25, "45 s", 3) },
          ],
        },
        {
          id: "hist-8",
          daysAgo: 21,
          title: "Upper Pull & Arms",
          duration_min: 45,
          effort: "solid",
          reflection: "Smooth full-ROM Pull-Ups with strict control.",
          exercises: [
            { name: "Pull-Ups", muscle_group: "Back", sets_completed: 3, total_sets: 3, top_weight: w(20), reps: "8", logged_sets: makeSets(20, "8", 3) },
            { name: "Chest-Supported Row", muscle_group: "Back", sets_completed: 4, total_sets: 4, top_weight: w(65), reps: "10", logged_sets: makeSets(65, "10", 4) },
            { name: "Cable Face Pull", muscle_group: "Shoulders", sets_completed: 3, total_sets: 3, top_weight: w(30), reps: "15", logged_sets: makeSets(30, "15", 3) },
          ],
        },
        {
          id: "hist-9",
          daysAgo: 24,
          title: "Upper Push & Shoulders",
          duration_min: 45,
          effort: "solid",
          reflection: "Felt strong moving up from 45s on Incline DB Press.",
          exercises: [
            { name: "Incline Dumbbell Press", muscle_group: "Chest", sets_completed: 3, total_sets: 3, top_weight: w(47.5), reps: "10", logged_sets: makeSets(47.5, "10", 3) },
            { name: "Cable Lateral Raise", muscle_group: "Shoulders", sets_completed: 3, total_sets: 3, top_weight: w(12.5), reps: "12", logged_sets: makeSets(12.5, "12", 3) },
            { name: "Seated Cable Fly", muscle_group: "Chest", sets_completed: 3, total_sets: 3, top_weight: w(32.5), reps: "12", logged_sets: makeSets(32.5, "12", 3) },
          ],
        },
        {
          id: "hist-10",
          daysAgo: 27,
          title: "Lower Strength & Mobility",
          duration_min: 52,
          effort: "solid",
          reflection: "Bar speed stayed snappy through set 4.",
          exercises: [
            { name: "Back Squat", muscle_group: "Legs", sets_completed: 4, total_sets: 4, top_weight: w(175), reps: "6", logged_sets: makeSets(175, "6", 4) },
            { name: "Romanian Deadlift", muscle_group: "Legs", sets_completed: 3, total_sets: 3, top_weight: w(145), reps: "8", logged_sets: makeSets(145, "8", 3) },
            { name: "Dead Bug", muscle_group: "Core & Conditioning", sets_completed: 3, total_sets: 3, top_weight: "0", reps: "10", logged_sets: makeSets(0, "10", 3) },
          ],
        },
        {
          id: "hist-11",
          daysAgo: 30,
          title: "Pull & Core",
          duration_min: 44,
          effort: "solid",
          reflection: "Clean lat engagement and steady breathing.",
          exercises: [
            { name: "Pull-Ups", muscle_group: "Back", sets_completed: 3, total_sets: 3, top_weight: w(15), reps: "8", logged_sets: makeSets(15, "8", 3) },
            { name: "Neutral Lat Pulldown", muscle_group: "Back", sets_completed: 3, total_sets: 3, top_weight: w(105), reps: "10", logged_sets: makeSets(105, "10", 3) },
            { name: "Weighted Plank", muscle_group: "Core & Conditioning", sets_completed: 3, total_sets: 3, top_weight: w(20), reps: "45 s", logged_sets: makeSets(20, "45 s", 3) },
          ],
        },
        {
          id: "hist-12",
          daysAgo: 33,
          title: "Upper Push & Core",
          duration_min: 46,
          effort: "solid",
          reflection: "Controlled eccentrics kept left shoulder calm.",
          exercises: [
            { name: "Incline Dumbbell Press", muscle_group: "Chest", sets_completed: 3, total_sets: 3, top_weight: w(45), reps: "10", logged_sets: makeSets(45, "10", 3) },
            { name: "Seated Cable Fly", muscle_group: "Chest", sets_completed: 3, total_sets: 3, top_weight: w(30), reps: "12", logged_sets: makeSets(30, "12", 3) },
            { name: "Cable Lateral Raise", muscle_group: "Shoulders", sets_completed: 3, total_sets: 3, top_weight: w(10), reps: "15", logged_sets: makeSets(10, "15", 3) },
          ],
        },
        {
          id: "hist-13",
          daysAgo: 36,
          title: "Lower Strength & Core",
          duration_min: 48,
          effort: "solid",
          reflection: "Hamstring stretch on RDLs felt dialed in.",
          exercises: [
            { name: "Back Squat", muscle_group: "Legs", sets_completed: 4, total_sets: 4, top_weight: w(165), reps: "6", logged_sets: makeSets(165, "6", 4) },
            { name: "Romanian Deadlift", muscle_group: "Legs", sets_completed: 3, total_sets: 3, top_weight: w(135), reps: "8", logged_sets: makeSets(135, "8", 3) },
          ],
        },
        {
          id: "hist-14",
          daysAgo: 40,
          title: "Full Body Athletic",
          duration_min: 50,
          effort: "solid",
          reflection: "Great conditioning pace between supersets.",
          exercises: [
            { name: "Back Squat", muscle_group: "Legs", sets_completed: 3, total_sets: 3, top_weight: w(160), reps: "6", logged_sets: makeSets(160, "6", 3) },
            { name: "Incline Dumbbell Press", muscle_group: "Chest", sets_completed: 3, total_sets: 3, top_weight: w(45), reps: "8", logged_sets: makeSets(45, "8", 3) },
            { name: "Pull-Ups", muscle_group: "Back", sets_completed: 3, total_sets: 3, top_weight: w(10), reps: "8", logged_sets: makeSets(10, "8", 3) },
          ],
        },
        {
          id: "hist-15",
          daysAgo: 44,
          title: "Upper Pull & Rear Delts",
          duration_min: 42,
          effort: "solid",
          reflection: "Solid upper-back pump and easy recovery.",
          exercises: [
            { name: "Chest-Supported Row", muscle_group: "Back", sets_completed: 3, total_sets: 3, top_weight: w(60), reps: "10", logged_sets: makeSets(60, "10", 3) },
            { name: "Neutral Lat Pulldown", muscle_group: "Back", sets_completed: 3, total_sets: 3, top_weight: w(100), reps: "10", logged_sets: makeSets(100, "10", 3) },
            { name: "Cable Face Pull", muscle_group: "Shoulders", sets_completed: 3, total_sets: 3, top_weight: w(25), reps: "15", logged_sets: makeSets(25, "15", 3) },
          ],
        },
        {
          id: "hist-16",
          daysAgo: 47,
          title: "Lower Strength",
          duration_min: 48,
          effort: "solid",
          reflection: "Baseline squat progression week.",
          exercises: [
            { name: "Back Squat", muscle_group: "Legs", sets_completed: 3, total_sets: 3, top_weight: w(155), reps: "6", logged_sets: makeSets(155, "6", 3) },
            { name: "Romanian Deadlift", muscle_group: "Legs", sets_completed: 3, total_sets: 3, top_weight: w(125), reps: "8", logged_sets: makeSets(125, "8", 3) },
            { name: "Seated Leg Curl", muscle_group: "Legs", sets_completed: 3, total_sets: 3, top_weight: w(75), reps: "12", logged_sets: makeSets(75, "12", 3) },
          ],
        },
        {
          id: "hist-17",
          daysAgo: 51,
          title: "Upper Push & Core",
          duration_min: 44,
          effort: "light",
          reflection: "Smooth ramp-in session focusing on technique.",
          exercises: [
            { name: "Incline Dumbbell Press", muscle_group: "Chest", sets_completed: 3, total_sets: 3, top_weight: w(40), reps: "10", logged_sets: makeSets(40, "10", 3) },
            { name: "Cable Lateral Raise", muscle_group: "Shoulders", sets_completed: 3, total_sets: 3, top_weight: w(10), reps: "12", logged_sets: makeSets(10, "12", 3) },
            { name: "Weighted Plank", muscle_group: "Core & Conditioning", sets_completed: 2, total_sets: 2, top_weight: w(15), reps: "45 s", logged_sets: makeSets(15, "45 s", 2) },
          ],
        },
        {
          id: "hist-18",
          daysAgo: 55,
          title: "Full Body Baseline",
          duration_min: 45,
          effort: "solid",
          reflection: "Great starting benchmark across main lifts.",
          exercises: [
            { name: "Back Squat", muscle_group: "Legs", sets_completed: 3, total_sets: 3, top_weight: w(145), reps: "6", logged_sets: makeSets(145, "6", 3) },
            { name: "Incline Dumbbell Press", muscle_group: "Chest", sets_completed: 3, total_sets: 3, top_weight: w(37.5), reps: "10", logged_sets: makeSets(37.5, "10", 3) },
            { name: "Pull-Ups", muscle_group: "Back", sets_completed: 3, total_sets: 3, top_weight: w(5), reps: "6", logged_sets: makeSets(5, "6", 3) },
          ],
        },
      ];

      return olderTemplates.map((t) => {
        const dt = addDaysISO(today, -t.daysAgo);
        return {
          id: t.id,
          date: dt,
          completed_at: `${dt}T17:45:00.000Z`,
          title: t.title,
          duration_min: t.duration_min,
          unit,
          effort: t.effort,
          reflection: t.reflection,
          exercises: t.exercises,
        };
      });
    })(),
  ];

  const proposal: WorkoutProposal = {
    id: "prop-initial-1",
    title: "Upper Push & Core",
    duration_min: 45,
    exercises: proposalExercises,
  };

  const chat_messages: ChatMessage[] = [
    {
      id: "msg-1",
      role: "user",
      text: "Slept 5 hours last night and my legs are still heavy from softball. Want to hit upper body today without frying my lower back.",
      created_at: new Date().toISOString(),
    },
    {
      id: "msg-2",
      role: "coach",
      text: "Got it. We’ll keep everything seated or supported, trim total sets for your 5h recovery, and tuck elbows on incline press to protect your left shoulder.",
      created_at: new Date().toISOString(),
      workout_proposal: proposal,
    },
    {
      id: "msg-3",
      role: "user",
      text: "Check my Incline DB Press set from warm-up.",
      created_at: new Date().toISOString(),
      video_preview: {
        label: "0:18 · Incline DB Press",
      },
    },
    {
      id: "msg-4",
      role: "coach",
      text: "Solid control through the sticking point. Here are the key timestamped takeaways for your working sets:",
      created_at: new Date().toISOString(),
      form_check: {
        exercise_detected: "Incline Dumbbell Press",
        summary: "Controlled bar path with safe elbow angle for your left shoulder.",
        cues: [
          {
            timestamp: "0:06",
            observation: "Great elbow angle—45° tuck keeps your shoulder packed.",
            status: "good",
          },
          {
            timestamp: "0:12",
            observation: "Pause 1 second at the bottom to keep tension off your left shoulder.",
            status: "fix",
          },
        ],
        next_set_fix: "Hold a full 1-second pause 1 inch above your chest before pressing.",
      },
    },
  ];

  const todayDayName = getDayOfWeek();
  const weekly_preview: WeeklyPreview = {
    id: "week-initial-1",
    title: "Upper / Lower 4-Day Split",
    total_workouts: 4,
    estimated_weekly_sets: 52,
    estimated_volume_label: unit === "lbs" ? "52 sets · ~16.8k lbs" : "52 sets · ~7.6k kg",
    periodization_insight:
      "Front-loads upper push with 30° elbow-tucked pressing for your left shoulder, trims lower axial load ahead of your softball double header, and spaces 48h recovery between heavy lower and pull days.",
    muscle_distribution: [
      { group: "Upper Push", sets: 15, percentage: 29 },
      { group: "Upper Pull", sets: 15, percentage: 29 },
      { group: "Legs & Posterior", sets: 14, percentage: 27 },
      { group: "Core & Conditioning", sets: 8, percentage: 15 },
    ],
    days: [
      {
        day_short: "Mon",
        day_name: "Monday",
        is_rest: false,
        is_today: todayDayName === "Monday",
        session_title: "Upper Push & Core",
        duration_min: 45,
        focus: "Chest, side delts & anti-extension core",
        exercises: proposalExercises,
      },
      {
        day_short: "Tue",
        day_name: "Tuesday",
        is_rest: false,
        is_today: todayDayName === "Tuesday",
        session_title: "Lower Strength & Mobility",
        duration_min: 50,
        focus: "Quads, hamstrings & hip stability",
        exercises: [
          {
            name: "Goblet Squat",
            sets: 3,
            reps: "8–10",
            cue: "Keep torso upright and elbows inside knees",
            demo_query: "Goblet Squat proper form short",
            key_cues: [
              "Setup: Hold bell tight to sternum, feet shoulder-width.",
              "Execution: Sit between hips for 2 s down, drive through midfoot.",
              "Avoid: Letting heels lift or rounding lumbar spine.",
            ],
            suggested_weight: unit === "lbs" ? 65 : 30,
          },
          {
            name: "Dumbbell RDL",
            sets: 3,
            reps: "10",
            cue: "Push hips back, stop mid-shin to spare lower back",
            demo_query: "Dumbbell Romanian Deadlift form short",
            key_cues: [
              "Setup: Soft knees, shoulders packed back.",
              "Execution: Hinge until hamstrings tighten; drive hips forward.",
              "Avoid: Letting weights drift away from shins.",
            ],
            suggested_weight: unit === "lbs" ? 45 : 20,
          },
          {
            name: "Seated Leg Curl",
            sets: 3,
            reps: "12–15",
            cue: "Lock thigh pad snug, control 2 s return",
            demo_query: "Seated Leg Curl proper form short",
            key_cues: [
              "Setup: Align knee joint with machine pivot.",
              "Execution: Pull heels back briskly, pause, lower slowly.",
              "Avoid: Lifting hips off the seat.",
            ],
            suggested_weight: unit === "lbs" ? 90 : 40,
          },
        ],
      },
      {
        day_short: "Wed",
        day_name: "Wednesday",
        is_rest: true,
        is_today: todayDayName === "Wednesday",
        session_title: "Active Recovery & Walk",
        duration_min: 25,
        focus: "Light mobility + 8k steps",
        exercises: [],
      },
      {
        day_short: "Thu",
        day_name: "Thursday",
        is_rest: false,
        is_today: todayDayName === "Thursday",
        session_title: "Upper Pull & Rear Delts",
        duration_min: 45,
        focus: "Mid-back thickness & shoulder health",
        exercises: [
          {
            name: "Chest-Supported Dumbbell Row",
            sets: 4,
            reps: "10–12",
            cue: "Pin chest to 30° bench to unload lower back",
            demo_query: "Chest Supported Dumbbell Row form short",
            key_cues: [
              "Setup: Set bench to 30°, chest anchored firmly.",
              "Execution: Drive elbows toward hips; squeeze shoulder blades.",
              "Avoid: Shrugging shoulders toward ears.",
            ],
            suggested_weight: unit === "lbs" ? 50 : 22,
          },
          {
            name: "Neutral-Grip Lat Pulldown",
            sets: 3,
            reps: "10–12",
            cue: "Pull elbows down to ribs without leaning far back",
            demo_query: "Neutral Grip Lat Pulldown form short",
            key_cues: [
              "Setup: Secure thighs under pad with neutral attachment.",
              "Execution: Pull bar to upper chest, pause 1 s.",
              "Avoid: Swinging torso for momentum.",
            ],
            suggested_weight: unit === "lbs" ? 110 : 50,
          },
          {
            name: "Cable Face Pull",
            sets: 3,
            reps: "15",
            cue: "Pull rope to eye level with external rotation",
            demo_query: "Cable Face Pull shoulder health form short",
            key_cues: [
              "Setup: Set pulley at upper-chest height with rope.",
              "Execution: Lead with thumbs back beside ears.",
              "Avoid: Overloading weight and arching lower back.",
            ],
            suggested_weight: unit === "lbs" ? 35 : 16,
          },
        ],
      },
      {
        day_short: "Fri",
        day_name: "Friday",
        is_rest: false,
        is_today: todayDayName === "Friday",
        session_title: "Upper Pump & Core Stability",
        duration_min: 40,
        focus: "Shoulder-friendly arms, chest & bracing",
        exercises: proposalExercises.slice(0, 4),
      },
      {
        day_short: "Sat",
        day_name: "Saturday",
        is_rest: true,
        is_today: todayDayName === "Saturday",
        session_title: "Softball / Light Conditioning",
        duration_min: 30,
        focus: "Game readiness & dynamic warm-up",
        exercises: [],
      },
      {
        day_short: "Sun",
        day_name: "Sunday",
        is_rest: true,
        is_today: todayDayName === "Sunday",
        session_title: "Full Rest & Recovery",
        duration_min: 0,
        focus: "Sleep, hydration & thoracic mobility",
        exercises: [],
      },
    ],
  };

  return {
    settings,
    permanent_profile,
    temporary_context,
    active_workout,
    workout_history,
    chat_messages,
    latest_proposal: proposal,
    weekly_preview,
  };
}

export function safeStorageGet(key: string): string | null {
  try {
    return typeof window !== "undefined" ? window.localStorage.getItem(key) : null;
  } catch {
    return null;
  }
}

export function safeStorageSet(key: string, value: string): void {
  try {
    if (typeof window !== "undefined") {
      window.localStorage.setItem(key, value);
    }
  } catch {
    // Ignore storage quota or private-mode errors cleanly
  }
}

export function safeStorageRemove(key: string): void {
  try {
    if (typeof window !== "undefined") {
      window.localStorage.removeItem(key);
    }
  } catch {
    // Ignore storage errors cleanly
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function readJson<T>(
  key: string,
  fallback: T,
  validator?: (value: unknown) => value is T
): T {
  try {
    const raw = safeStorageGet(key);
    if (!raw) return fallback;
    const parsed: unknown = JSON.parse(raw);
    if (validator && !validator(parsed)) return fallback;
    return parsed as T;
  } catch {
    return fallback;
  }
}

function writeJson<T>(key: string, value: T): void {
  try {
    safeStorageSet(key, JSON.stringify(value));
  } catch {
    // Ignore serialization or quota errors cleanly
  }
}

function isPermanentProfile(value: unknown): value is PermanentProfile {
  return (
    isRecord(value) &&
    Array.isArray(value.goals) &&
    Array.isArray(value.injuries_or_limits) &&
    Array.isArray(value.equipment)
  );
}

function isWorkoutHistoryArray(value: unknown): value is WorkoutHistoryEntry[] {
  return (
    Array.isArray(value) &&
    value.every(
      (item) =>
        isRecord(item) &&
        typeof item.id === "string" &&
        typeof item.date === "string" &&
        Array.isArray(item.exercises)
    )
  );
}

function isTempContextArray(value: unknown): value is TemporaryContextItem[] {
  return (
    Array.isArray(value) &&
    value.every(
      (item) =>
        isRecord(item) &&
        typeof item.id === "string" &&
        typeof item.note === "string" &&
        typeof item.expires_at === "string"
    )
  );
}

function isChatMessageArray(value: unknown): value is ChatMessage[] {
  return (
    Array.isArray(value) &&
    value.every(
      (item) =>
        isRecord(item) &&
        typeof item.id === "string" &&
        (item.role === "user" || item.role === "coach") &&
        typeof item.text === "string"
    )
  );
}

function isWeeklyPreview(value: unknown): value is WeeklyPreview {
  return isRecord(value) && Array.isArray(value.days) && value.days.length > 0;
}

function isActiveWorkoutOrNull(value: unknown): value is ActiveWorkout | null {
  if (value === null) return true;
  return isRecord(value) && typeof value.id === "string" && Array.isArray(value.exercises);
}

function isStaleShortHistory(history: WorkoutHistoryEntry[], today = getTodayISO()): boolean {
  if (history.length < 10) return true;
  const maxSpanDays = history.reduce(
    (max, entry) => Math.max(max, daysBetweenISO(entry.date, today)),
    0
  );
  return maxSpanDays < 21;
}

function writeSeedSnapshot(seed: ReturnType<typeof buildSeedData>): void {
  writeJson(STORAGE_KEYS.SETTINGS, seed.settings);
  writeJson(STORAGE_KEYS.PERMANENT_PROFILE, seed.permanent_profile);
  writeJson(STORAGE_KEYS.TEMPORARY_CONTEXT, seed.temporary_context);
  writeJson(STORAGE_KEYS.ACTIVE_WORKOUT, seed.active_workout);
  writeJson(STORAGE_KEYS.WORKOUT_HISTORY, seed.workout_history);
  writeJson(STORAGE_KEYS.CHAT_MESSAGES, seed.chat_messages);
  writeJson(STORAGE_KEYS.WEEKLY_PREVIEW, seed.weekly_preview);
  safeStorageSet(STORAGE_KEYS.INITIALIZED, "true");
  safeStorageSet(STORAGE_KEYS.SCHEMA_VERSION, String(SCHEMA_VERSION));
}

export function loadInitialState() {
  const alreadyInit = safeStorageGet(STORAGE_KEYS.INITIALIZED);
  const storedVersionRaw = safeStorageGet(STORAGE_KEYS.SCHEMA_VERSION);
  const storedVersion = storedVersionRaw ? parseInt(storedVersionRaw, 10) : 0;

  // Fresh install or missing initialization flag
  if (!alreadyInit) {
    const seed = buildSeedData("lbs");
    writeSeedSnapshot(seed);
    return seed;
  }

  const savedSettingsRaw = readJson<Record<string, unknown>>(
    STORAGE_KEYS.SETTINGS,
    { unit: "lbs" },
    isRecord
  );
  const preferredUnit: WeightUnit = savedSettingsRaw.unit === "kg" ? "kg" : "lbs";
  const savedSettings: Settings = {
    ...getDefaultSettings(preferredUnit),
    ...(savedSettingsRaw as Partial<Settings>),
    unit: preferredUnit,
  };

  const fallback = buildSeedData(preferredUnit);

  const storedHistory = readJson<WorkoutHistoryEntry[]>(
    STORAGE_KEYS.WORKOUT_HISTORY,
    [],
    isWorkoutHistoryArray
  );
  const storedProfile = readJson<PermanentProfile>(
    STORAGE_KEYS.PERMANENT_PROFILE,
    fallback.permanent_profile,
    isPermanentProfile
  );
  const storedTemp = readJson<TemporaryContextItem[]>(
    STORAGE_KEYS.TEMPORARY_CONTEXT,
    fallback.temporary_context,
    isTempContextArray
  );
  const storedActive = readJson<ActiveWorkout | null>(
    STORAGE_KEYS.ACTIVE_WORKOUT,
    fallback.active_workout,
    isActiveWorkoutOrNull
  );
  const storedChat = readJson<ChatMessage[]>(
    STORAGE_KEYS.CHAT_MESSAGES,
    fallback.chat_messages,
    isChatMessageArray
  );
  const storedWeekly = readJson<WeeklyPreview>(
    STORAGE_KEYS.WEEKLY_PREVIEW,
    fallback.weekly_preview,
    isWeeklyPreview
  );

  // Safe schema migration when upgrading from an older or corrupted schemaVersion
  if (!Number.isFinite(storedVersion) || storedVersion < SCHEMA_VERSION) {
    const nextHistory = isStaleShortHistory(storedHistory)
      ? fallback.workout_history
      : storedHistory;

    const migrated = {
      settings: savedSettings,
      permanent_profile: storedProfile,
      temporary_context: storedTemp,
      active_workout: storedActive ?? fallback.active_workout,
      workout_history: nextHistory,
      chat_messages: storedChat.length > 0 ? storedChat : fallback.chat_messages,
      latest_proposal: fallback.latest_proposal,
      weekly_preview: storedWeekly,
    };

    writeJson(STORAGE_KEYS.SETTINGS, migrated.settings);
    writeJson(STORAGE_KEYS.PERMANENT_PROFILE, migrated.permanent_profile);
    writeJson(STORAGE_KEYS.TEMPORARY_CONTEXT, migrated.temporary_context);
    writeJson(STORAGE_KEYS.ACTIVE_WORKOUT, migrated.active_workout);
    writeJson(STORAGE_KEYS.WORKOUT_HISTORY, migrated.workout_history);
    writeJson(STORAGE_KEYS.CHAT_MESSAGES, migrated.chat_messages);
    writeJson(STORAGE_KEYS.WEEKLY_PREVIEW, migrated.weekly_preview);
    safeStorageSet(STORAGE_KEYS.SCHEMA_VERSION, String(SCHEMA_VERSION));
    return migrated;
  }

  return {
    settings: savedSettings,
    permanent_profile: storedProfile,
    temporary_context: storedTemp,
    active_workout: storedActive,
    workout_history: storedHistory,
    chat_messages: storedChat,
    latest_proposal: fallback.latest_proposal,
    weekly_preview: storedWeekly,
  };
}

export function persistState(
  key: (typeof STORAGE_KEYS)[keyof typeof STORAGE_KEYS],
  value: unknown
): void {
  writeJson(key, value);
}

export function resetAllDemoData(unit: WeightUnit = "lbs") {
  const seed = buildSeedData(unit);
  writeSeedSnapshot(seed);
  return seed;
}

export function dayToProposal(day: WeeklyScheduleDay): WorkoutProposal {
  return {
    id: `prop-day-${day.day_short.toLowerCase()}-${Date.now()}`,
    title: day.session_title,
    duration_min: day.duration_min || 45,
    exercises: day.exercises,
  };
}

export function proposalToActiveWorkout(
  proposal: WorkoutProposal,
  today = getTodayISO()
): ActiveWorkout {
  return {
    id: `wk-${Date.now()}`,
    date: today,
    title: proposal.title,
    duration_min: proposal.duration_min,
    status: "locked",
    exercises: proposal.exercises.map((ex, idx) => ({
      id: `ex-${Date.now()}-${idx}`,
      name: ex.name,
      sets: ex.sets,
      reps: ex.reps,
      cue: ex.cue,
      demo_query: ex.demo_query,
      key_cues: ex.key_cues?.length ? ex.key_cues : [ex.cue],
      completed_sets: Array.from({ length: Math.max(1, ex.sets) }, () => ({
        weight: ex.suggested_weight > 0 ? String(ex.suggested_weight) : "0",
        reps: ex.reps,
        done: false,
      })),
    })),
  };
}

export function onboardingToPermanentProfile(onboarding: OnboardingProfile): PermanentProfile {
  const goals = [
    onboarding.primaryGoal.trim(),
    `${onboarding.weeklyFrequency} days/week · ${onboarding.sessionDurationMin} min sessions`,
    `${onboarding.experienceLevel} level`,
  ].filter(Boolean);

  const injuries_or_limits = onboarding.injuriesNotes
    .split(/[\n,;]+/)
    .map((s) => s.trim())
    .filter(Boolean);

  const equipment = onboarding.equipmentSummary
    .split(/[\n,;]+/)
    .map((s) => s.trim())
    .filter(Boolean);

  return {
    goals,
    injuries_or_limits,
    equipment: equipment.length > 0 ? equipment : [onboarding.equipmentSummary],
  };
}

export function buildPersonalizedInitialPlan(
  onboarding: OnboardingProfile,
  unit: WeightUnit = "lbs"
): { weekly_preview: WeeklyPreview; chat_messages: ChatMessage[] } {
  const seed = buildSeedData(unit);
  const todayDayName = getDayOfWeek();
  const isHomeBodyweight = onboarding.equipmentSummary.toLowerCase().includes("bodyweight");
  const isDumbbellsOnly = onboarding.equipmentSummary.toLowerCase().includes("dumbbell");
  const dur = onboarding.sessionDurationMin || 45;
  const freq = Math.max(1, Math.min(7, onboarding.weeklyFrequency || 4));
  const setsPerEx = onboarding.experienceLevel === "Beginner" ? 2 : onboarding.experienceLevel === "Advanced" ? 4 : 3;

  const adaptExercises = (exercises: WeeklyScheduleDay["exercises"]) =>
    exercises.map((ex) => {
      let nextName = ex.name;
      let nextWeight = ex.suggested_weight;
      if (isHomeBodyweight) {
        if (ex.name.includes("Incline Dumbbell")) nextName = "Incline Push-Up";
        else if (ex.name.includes("Cable Lateral")) nextName = "Pike Shoulder Tap";
        else if (ex.name.includes("Seated Cable Fly")) nextName = "Tempo Push-Up";
        else if (ex.name.includes("Lat Pulldown")) nextName = "Towel / Doorway Row";
        else if (ex.name.includes("Leg Curl")) nextName = "Single-Leg Glute Bridge";
        nextWeight = 0;
      } else if (isDumbbellsOnly) {
        if (ex.name.includes("Cable Lateral")) nextName = "Dumbbell Lateral Raise";
        else if (ex.name.includes("Seated Cable Fly")) nextName = "Dumbbell Floor Fly";
        else if (ex.name.includes("Lat Pulldown")) nextName = "Single-Arm Dumbbell Row";
        else if (ex.name.includes("Leg Curl")) nextName = "Dumbbell Romanian Deadlift";
        else if (ex.name.includes("Face Pull")) nextName = "Bent-Over Dumbbell Rear Delt Fly";
      }
      return {
        ...ex,
        name: nextName,
        sets: setsPerEx,
        suggested_weight: nextWeight,
      };
    });

  const trainingDayFlags =
    freq === 1
      ? [true, false, false, false, false, false, false]
      : freq === 2
      ? [true, false, false, true, false, false, false]
      : freq === 3
      ? [true, false, true, false, true, false, false]
      : freq === 4
      ? [true, true, false, true, true, false, false]
      : freq === 5
      ? [true, true, true, false, true, true, false]
      : freq === 6
      ? [true, true, true, true, true, true, false]
      : [true, true, true, true, true, true, true];

  const baseTemplates = seed.weekly_preview.days.filter((d) => !d.is_rest);
  let templateIdx = 0;

  const days: WeeklyScheduleDay[] = (
    [
      ["Mon", "Monday"],
      ["Tue", "Tuesday"],
      ["Wed", "Wednesday"],
      ["Thu", "Thursday"],
      ["Fri", "Friday"],
      ["Sat", "Saturday"],
      ["Sun", "Sunday"],
    ] as const
  ).map(([day_short, day_name], i) => {
    const isTraining = trainingDayFlags[i];
    if (!isTraining) {
      return {
        day_short,
        day_name,
        is_rest: true,
        is_today: todayDayName === day_name,
        session_title: "Active Recovery & Mobility",
        duration_min: 20,
        focus: "Light walk, hydration & joint recovery",
        exercises: [],
      };
    }
    const tpl = baseTemplates[templateIdx % baseTemplates.length];
    templateIdx += 1;
    return {
      day_short,
      day_name,
      is_rest: false,
      is_today: todayDayName === day_name,
      session_title: tpl.session_title,
      duration_min: dur,
      focus: tpl.focus,
      exercises: adaptExercises(tpl.exercises),
    };
  });

  const totalSets = days.reduce(
    (sum, d) => sum + d.exercises.reduce((s, ex) => s + ex.sets, 0),
    0
  );

  const todaySession = days.find((d) => d.is_today && !d.is_rest) || days.find((d) => !d.is_rest) || days[0];

  const injuryLine = onboarding.injuriesNotes.trim()
    ? ` I’ve already noted your guardrails (${onboarding.injuriesNotes.trim()}) so exercises avoid aggravating those areas.`
    : "";

  const weekly_preview: WeeklyPreview = {
    id: `week-onboard-${Date.now()}`,
    title: `${onboarding.primaryGoal} · ${freq}-Day Plan`,
    total_workouts: freq,
    estimated_weekly_sets: totalSets,
    estimated_volume_label: `${totalSets} sets · ${dur}m avg`,
    periodization_insight: `Tailored for ${onboarding.displayName} (${onboarding.experienceLevel}) using ${onboarding.equipmentSummary} across ${freq} sessions/week.${injuryLine}`,
    muscle_distribution: seed.weekly_preview.muscle_distribution,
    days,
  };

  const welcomeProposal: WorkoutProposal = {
    id: `prop-onboard-${Date.now()}`,
    title: todaySession.session_title,
    duration_min: dur,
    exercises: todaySession.exercises,
  };

  const chat_messages: ChatMessage[] = [
    {
      id: `msg-welcome-${Date.now()}`,
      role: "coach",
      text: `Welcome, ${onboarding.displayName}! I’ve built your ${freq}-day ${onboarding.primaryGoal.toLowerCase()} plan for ${onboarding.equipmentSummary.toLowerCase()} (${dur} min sessions, ${onboarding.experienceLevel} volume).${injuryLine} Tap below to start today’s session or tell me how you’re feeling.`,
      created_at: new Date().toISOString(),
      workout_proposal: welcomeProposal,
    },
  ];

  return { weekly_preview, chat_messages };
}
