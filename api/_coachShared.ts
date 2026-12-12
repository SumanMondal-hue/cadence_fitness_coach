import { GoogleGenAI, ThinkingLevel, Type } from "@google/genai";

export const MODEL_NAME = "gemini-3.5-flash-lite";

export function getAiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error("GEMINI_API_KEY is not configured. Please add it in your server environment variables.");
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        "User-Agent": "aistudio-build",
      },
    },
  });
}

export interface ApiReq {
  method?: string;
  body?: unknown;
  headers?: Record<string, string | string[] | undefined>;
}

export interface ApiRes {
  status: (code: number) => ApiRes;
  json: (body: unknown) => void;
  setHeader?: (name: string, value: string) => void;
  end?: () => void;
}

// Basic abuse protection: max requests per minute from one IP address.
// The count lives in memory, so it resets when the server restarts and is not
// shared between server instances. Use a Vercel Firewall rule for a strict limit.
const RATE_LIMIT = 15;
const RATE_WINDOW_MS = 60_000;
const hits = new Map<string, number[]>();

export function isRateLimited(req: ApiReq): boolean {
  const header = req.headers?.["x-real-ip"] ?? req.headers?.["x-forwarded-for"];
  const ip = (Array.isArray(header) ? header[0] : header)?.split(",")[0]?.trim() || "unknown";
  const now = Date.now();
  if (hits.size > 5000) hits.clear();
  const recent = (hits.get(ip) || []).filter((time) => now - time < RATE_WINDOW_MS);
  const limited = recent.length >= RATE_LIMIT;
  if (!limited) recent.push(now);
  hits.set(ip, recent);
  return limited;
}

export interface UserOnboardingContext {
  displayName?: string;
  primaryGoal?: string;
  experienceLevel?: "Beginner" | "Intermediate" | "Advanced";
  equipmentSummary?: string;
  weeklyFrequency?: number;
  sessionDurationMin?: number;
  injuriesNotes?: string;
}

export interface ContextPayload {
  today?: string;
  dayOfWeek?: string;
  unit?: "kg" | "lbs";
  coachTone?: string;
  trainingGoal?: string;
  defaultDurationMin?: number;
  userProfile?: UserOnboardingContext | null;
  permanentProfile?: {
    goals?: string[];
    injuries_or_limits?: string[];
    equipment?: string[];
  };
  temporaryContext?: Array<{
    id?: string;
    note: string;
    event_date?: string;
    expires_at?: string;
  }>;
  recentWorkouts?: Array<{
    id?: string;
    date: string;
    title: string;
    unit: "kg" | "lbs";
    effort?: "light" | "solid" | "too_hard";
    reflection?: string;
    exercises?: Array<{
      name: string;
      sets_completed: number;
      total_sets: number;
      top_weight: string;
      reps: string;
    }>;
  }>;
  overloadTargets?: Array<{
    exercise: string;
    target: string;
    last: string;
    reason: string;
  }>;
  exercisePRs?: Array<{
    exercise: string;
    heaviest: string;
    heaviestDate: string;
    bestE1RM: string;
    bestSessionVolume: string;
  }>;
  activeWorkout?: {
    title: string;
    status: string;
    exercises: Array<{ name: string; sets: number; reps: string }>;
  } | null;
  weeklyPreview?: {
    title: string;
    total_workouts: number;
    days: Array<{
      day_short: string;
      day_name: string;
      is_rest: boolean;
      session_title: string;
      duration_min: number;
      focus: string;
      exercises: Array<{ name: string; sets: number; reps: string }>;
    }>;
  } | null;
}

export interface AttachedContextPayload {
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

function daysBetween(dateA: string, dateB: string): number {
  const a = new Date(`${dateA}T00:00:00`).getTime();
  const b = new Date(`${dateB}T00:00:00`).getTime();
  if (Number.isNaN(a) || Number.isNaN(b)) return 999;
  return Math.abs(Math.round((b - a) / (1000 * 60 * 60 * 24)));
}

export function safeParseJson<T>(raw: string | undefined, fallback: T): T {
  const text = (raw || "").trim();
  if (!text) return fallback;
  const unfenced = text
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```$/i, "")
    .trim();
  try {
    return JSON.parse(unfenced) as T;
  } catch {
    return fallback;
  }
}

export function parseBody(body: unknown): Record<string, unknown> {
  if (typeof body === "string") {
    return safeParseJson<Record<string, unknown>>(body, {});
  }
  if (body && typeof body === "object") {
    return body as Record<string, unknown>;
  }
  return {};
}

export function buildDeterministicPromptContext(ctx: ContextPayload): string {
  const safe = ctx || {};
  const today = safe.today || new Date().toISOString().slice(0, 10);
  const validTemp = (safe.temporaryContext || []).filter(
    (item) => item?.expires_at && item.expires_at >= today
  );
  const recent14 = (safe.recentWorkouts || []).filter(
    (w) => w?.date && daysBetween(w.date, today) <= 14
  );
  const up = safe.userProfile;

  return [
    `TODAY'S DATE: ${today} (${safe.dayOfWeek || "Today"})`,
    `PREFERRED WEIGHT UNIT: ${safe.unit || "lbs"} (always express weights in ${safe.unit || "lbs"})`,
    `COACHING TONE: ${safe.coachTone || "Direct"} · PRIMARY GOAL: ${safe.trainingGoal || "Hypertrophy"} · DEFAULT DURATION: ${safe.defaultDurationMin || 45} min`,
    up
      ? [
          ``,
          `ATHLETE ONBOARDING PROFILE:`,
          `- Display Name: ${up.displayName || "Athlete"} (greet and address them naturally by name)`,
          `- Primary Fitness Goal: ${up.primaryGoal || "General Fitness"}`,
          `- Experience Level: ${up.experienceLevel || "Intermediate"} (calibrate exercise complexity, set volume, rep ranges, and rest time guidance accordingly)`,
          `- Available Equipment: ${up.equipmentSummary || "Full Gym"} (ONLY program movements achievable with this equipment)`,
          `- Weekly Cadence: ${up.weeklyFrequency || 4} days/week · ${up.sessionDurationMin || 45} min target session duration`,
          `- Injuries / Pain Points / Limitations: ${up.injuriesNotes?.trim() || "None reported"}`,
        ].join("\n")
      : "",
    ``,
    `PERMANENT PROFILE:`,
    `- Goals: ${safe.permanentProfile?.goals?.join("; ") || "None specified"}`,
    `- Injuries / Guardrails: ${safe.permanentProfile?.injuries_or_limits?.join("; ") || "None specified"}`,
    `- Equipment: ${safe.permanentProfile?.equipment?.join("; ") || "Commercial gym"}`,
    ``,
    `ACTIVE TEMPORARY CONTEXT (unexpired as of ${today}):`,
    validTemp.length > 0
      ? validTemp.map((t) => `- ${t.note} (event: ${t.event_date || today}, expires: ${t.expires_at})`).join("\n")
      : "- None active",
    ``,
    `RECENT WORKOUTS (last 14 days):`,
    recent14.length > 0
      ? recent14
          .map(
            (w) =>
              `- ${w.date} | ${w.title} (${w.unit}${w.effort ? `, effort: ${w.effort}` : ""}): ${(w.exercises || [])
                .map((e) => `${e.name} ${e.sets_completed}/${e.total_sets} @ ${e.top_weight} ${w.unit}`)
                .join(", ")}. Reflection: "${w.reflection || "None"}"`
          )
          .join("\n")
      : "- No completed workouts in the last 14 days",
    safe.overloadTargets && safe.overloadTargets.length > 0
      ? `\nPROGRESSIVE OVERLOAD TARGETS:\n${safe.overloadTargets
          .map((t) => `- ${t.exercise}: Target ${t.target} | ${t.last} | Rationale: ${t.reason}`)
          .join("\n")}`
      : "",
    safe.exercisePRs && safe.exercisePRs.length > 0
      ? `\nPERSONAL RECORDS (${safe.unit || "lbs"}):\n${safe.exercisePRs
          .map(
            (p) =>
              `- ${p.exercise}: Heaviest ${p.heaviest} (${p.heaviestDate}) · Best Est. 1RM ${p.bestE1RM} · Best Session Vol ${p.bestSessionVolume}`
          )
          .join("\n")}`
      : "",
    safe.activeWorkout
      ? `\nCURRENT LOCKED/DRAFT WORKOUT:\n- ${safe.activeWorkout.title} (${safe.activeWorkout.status}): ${(safe.activeWorkout.exercises || [])
          .map((e) => `${e.name} ${e.sets}x${e.reps}`)
          .join(", ")}`
      : "",
    safe.weeklyPreview
      ? `\nCURRENT 7-DAY WEEKLY SCHEDULE (${safe.weeklyPreview.title}, ${safe.weeklyPreview.total_workouts} sessions):\n${(safe.weeklyPreview.days || [])
          .map((d) =>
            d.is_rest
              ? `- ${d.day_short} (${d.day_name}): Rest / ${d.session_title}`
              : `- ${d.day_short} (${d.day_name}): ${d.session_title} (${d.duration_min}m · ${d.focus}) [${(d.exercises || [])
                  .map((e) => `${e.name} ${e.sets}x${e.reps}`)
                  .join(", ")}]`
          )
          .join("\n")}`
      : "",
  ]
    .filter(Boolean)
    .join("\n");
}

export function formatApiError(err: unknown): { status: number; message: string } {
  const raw = err instanceof Error ? err.message : String(err);
  if (raw.includes("GEMINI_API_KEY is not configured")) {
    return { status: 503, message: raw };
  }
  if (raw.includes("API_KEY_INVALID") || raw.includes("PERMISSION_DENIED") || raw.includes("403")) {
    return {
      status: 403,
      message: "Gemini API key is invalid or missing permissions. Check your server environment variables.",
    };
  }
  if (raw.includes("RESOURCE_EXHAUSTED") || raw.includes("429")) {
    return {
      status: 429,
      message: "Gemini API quota reached. Please wait a moment and try again.",
    };
  }
  return { status: 500, message: raw || "Failed to contact AI Coach." };
}

export async function runCoachChat(body: Record<string, unknown>) {
  const message = typeof body.message === "string" ? body.message : "";
  const history = Array.isArray(body.history)
    ? (body.history as Array<{ role: "user" | "coach"; text: string }>)
    : [];
  const context = (body.context || {}) as ContextPayload;
  const attachedContext = (body.attachedContext || null) as AttachedContextPayload | null;

  if (!message.trim()) {
    return { status: 400, payload: { error: "Message is required." } };
  }

  const ai = getAiClient();
  const deterministicContext = buildDeterministicPromptContext(context);
  const athleteName = context?.userProfile?.displayName?.trim();
  const athleteGoal = context?.userProfile?.primaryGoal?.trim() || context?.trainingGoal;
  const athleteExp = context?.userProfile?.experienceLevel;
  const athleteEquip = context?.userProfile?.equipmentSummary?.trim();
  const athleteDur = context?.userProfile?.sessionDurationMin || context?.defaultDurationMin;
  const athleteFreq = context?.userProfile?.weeklyFrequency;
  const athleteInjuries = [
    context?.userProfile?.injuriesNotes,
    ...(context?.permanentProfile?.injuries_or_limits || []),
  ]
    .filter(Boolean)
    .join("; ");

  const attachedBlock = attachedContext
    ? [
        ``,
        `ATTACHED MODIFICATION CONTEXT:`,
        `- Mode: ${attachedContext.kind}`,
        `- Attached Label: ${attachedContext.label}`,
        attachedContext.dayName ? `- Day: ${attachedContext.dayName} (${attachedContext.dayDateISO || "this week"})` : "",
        attachedContext.sessionTitle ? `- Session: ${attachedContext.sessionTitle} (${attachedContext.durationMin || 45} min)` : "",
        attachedContext.focus ? `- Focus: ${attachedContext.focus}` : "",
        attachedContext.exercises && attachedContext.exercises.length > 0
          ? `- Exercises: ${attachedContext.exercises.map((e) => `${e.name} (${e.sets}x${e.reps})`).join(", ")}`
          : "",
      ]
        .filter(Boolean)
        .join("\n")
    : "";

  const systemInstruction = `You are Cadence, an elite, practical personal trainer and strength coach${
    athleteName ? ` coaching ${athleteName}` : ""
  }.
Your tone is ${context?.coachTone || "Direct"}, calm, encouraging, and concise—built for someone scanning their phone before or at the gym.

CRITICAL RULES:
1. ${athleteName ? `Address ${athleteName} naturally by name.` : "Keep coaching personal and direct."}
2. Goal: ${athleteGoal || "Hypertrophy"} | Experience: ${athleteExp || "Intermediate"} | Equipment: ${athleteEquip || "Full gym"} | Schedule: ${athleteFreq || 4} days/week, ~${athleteDur || 45} min/session.
3. Injury & pain guardrails (${athleteInjuries || "None"}): automatically avoid or substitute safer variations.
4. Always respect Active Temporary Context and use ${context?.unit || "lbs"}.
5. Include \`workout_proposal\` when planning/adjusting today's workout or an attached session.
6. Include \`weekly_preview\` (7 days Mon–Sun) when asked for a weekly split/schedule or modifying an attached weekly schedule.
7. Extract genuinely new lasting constraints into \`permanent_updates\` and short-term events into \`temporary_context\`.`;

  const recentTurns = history
    .slice(-8)
    .map((m) => `${m.role === "user" ? "User" : "Coach"}: ${m.text}`)
    .join("\n");

  const prompt = `${deterministicContext}${attachedBlock}

RECENT CONVERSATION:
${recentTurns || "(New conversation)"}

USER MESSAGE:
${message}`;

  const exerciseItemSchema = {
    type: Type.OBJECT,
    properties: {
      name: { type: Type.STRING },
      sets: { type: Type.INTEGER },
      reps: { type: Type.STRING },
      cue: { type: Type.STRING },
      demo_query: { type: Type.STRING },
      key_cues: { type: Type.ARRAY, items: { type: Type.STRING } },
      suggested_weight: { type: Type.NUMBER },
    },
    required: ["name", "sets", "reps", "cue", "demo_query", "key_cues", "suggested_weight"],
  };

  const startedAt = Date.now();
  const response = await ai.models.generateContent({
    model: MODEL_NAME,
    contents: prompt,
    config: {
      systemInstruction,
      thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
      responseMimeType: "application/json",
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          reply: { type: Type.STRING },
          permanent_updates: {
            type: Type.OBJECT,
            properties: {
              add_goals: { type: Type.ARRAY, items: { type: Type.STRING } },
              add_injuries: { type: Type.ARRAY, items: { type: Type.STRING } },
              add_equipment: { type: Type.ARRAY, items: { type: Type.STRING } },
            },
          },
          temporary_context: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                note: { type: Type.STRING },
                event_date: { type: Type.STRING },
                expires_at: { type: Type.STRING },
              },
              required: ["note", "event_date", "expires_at"],
            },
          },
          workout_proposal: {
            type: Type.OBJECT,
            properties: {
              title: { type: Type.STRING },
              duration_min: { type: Type.INTEGER },
              exercises: { type: Type.ARRAY, items: exerciseItemSchema },
            },
            required: ["title", "duration_min", "exercises"],
          },
          weekly_preview: {
            type: Type.OBJECT,
            properties: {
              title: { type: Type.STRING },
              total_workouts: { type: Type.INTEGER },
              estimated_weekly_sets: { type: Type.INTEGER },
              estimated_volume_label: { type: Type.STRING },
              periodization_insight: { type: Type.STRING },
              muscle_distribution: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    group: { type: Type.STRING },
                    sets: { type: Type.INTEGER },
                    percentage: { type: Type.INTEGER },
                  },
                  required: ["group", "sets", "percentage"],
                },
              },
              days: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    day_short: { type: Type.STRING },
                    day_name: { type: Type.STRING },
                    is_rest: { type: Type.BOOLEAN },
                    is_today: { type: Type.BOOLEAN },
                    session_title: { type: Type.STRING },
                    duration_min: { type: Type.INTEGER },
                    focus: { type: Type.STRING },
                    exercises: { type: Type.ARRAY, items: exerciseItemSchema },
                  },
                  required: [
                    "day_short",
                    "day_name",
                    "is_rest",
                    "is_today",
                    "session_title",
                    "duration_min",
                    "focus",
                    "exercises",
                  ],
                },
              },
            },
            required: [
              "title",
              "total_workouts",
              "estimated_weekly_sets",
              "estimated_volume_label",
              "periodization_insight",
              "muscle_distribution",
              "days",
            ],
          },
        },
        required: ["reply"],
      },
    },
  });

  console.log(`coach reply from ${MODEL_NAME} took ${Date.now() - startedAt} ms`);

  const parsed = safeParseJson<{ reply?: string }>(response.text, {});
  if (!parsed.reply) {
    return { status: 200, payload: { reply: (response.text || "").trim() || "I'm ready when you are—tell me what you want to train today." } };
  }
  return { status: 200, payload: parsed };
}

export async function runWorkoutSwap(body: Record<string, unknown>) {
  const exercise = (body.exercise || {}) as { name?: string; sets?: number; reps?: string };
  const reason = typeof body.reason === "string" ? body.reason : "Preference";
  const customNote = typeof body.customNote === "string" ? body.customNote : "";
  const otherExerciseNames = Array.isArray(body.otherExerciseNames)
    ? (body.otherExerciseNames as string[])
    : [];
  const context = (body.context || {}) as ContextPayload;

  if (!exercise?.name) {
    return { status: 400, payload: { error: "Exercise details are required." } };
  }

  const ai = getAiClient();
  const deterministicContext = buildDeterministicPromptContext(context);

  const prompt = `${deterministicContext}

TASK: Suggest exactly 2 smart replacement exercises for "${exercise.name}" (${exercise.sets || 3} x ${exercise.reps || "10"}).
SWAP REASON: ${reason}${customNote ? ` — Note: ${customNote}` : ""}
ALREADY IN THIS WORKOUT (do NOT duplicate): ${otherExerciseNames.join(", ") || "None"}`;

  const response = await ai.models.generateContent({
    model: MODEL_NAME,
    contents: prompt,
    config: {
      thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
      responseMimeType: "application/json",
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          replacements: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                name: { type: Type.STRING },
                sets: { type: Type.INTEGER },
                reps: { type: Type.STRING },
                cue: { type: Type.STRING },
                rationale: { type: Type.STRING },
                demo_query: { type: Type.STRING },
                key_cues: { type: Type.ARRAY, items: { type: Type.STRING } },
                suggested_weight: { type: Type.NUMBER },
              },
              required: ["name", "sets", "reps", "cue", "rationale", "demo_query", "key_cues", "suggested_weight"],
            },
          },
        },
        required: ["replacements"],
      },
    },
  });

  return { status: 200, payload: safeParseJson(response.text, { replacements: [] }) };
}

export async function runExerciseQa(body: Record<string, unknown>) {
  const exercise = (body.exercise || {}) as { name?: string; sets?: number; reps?: string; cue?: string };
  const question = typeof body.question === "string" ? body.question : "";
  const context = (body.context || {}) as ContextPayload;

  if (!exercise?.name || !question.trim()) {
    return { status: 400, payload: { error: "Exercise and question are required." } };
  }

  const ai = getAiClient();
  const deterministicContext = buildDeterministicPromptContext(context);

  const response = await ai.models.generateContent({
    model: MODEL_NAME,
    contents: `${deterministicContext}

EXERCISE IN PROGRESS: ${exercise.name} (${exercise.sets || 3} x ${exercise.reps || "10"}) — Current cue: "${exercise.cue || ""}"
USER QUESTION: ${question}`,
    config: {
      systemInstruction: `You are Cadence, an elite personal trainer coaching ${
        context?.userProfile?.displayName || "the athlete"
      }. Answer in 2-4 concise sentences honoring their injuries and equipment.`,
      thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
    },
  });

  return { status: 200, payload: { answer: (response.text || "").trim() } };
}

export async function runFormCheck(body: Record<string, unknown>) {
  const videoBase64 = typeof body.videoBase64 === "string" ? body.videoBase64 : "";
  const mimeType = typeof body.mimeType === "string" ? body.mimeType : "";
  const exerciseName = typeof body.exerciseName === "string" ? body.exerciseName : undefined;
  const context = (body.context || {}) as ContextPayload;

  if (!videoBase64 || !mimeType) {
    return { status: 400, payload: { error: "Video data and MIME type are required." } };
  }
  if (!mimeType.startsWith("video/")) {
    return { status: 400, payload: { error: "Please upload a valid video file." } };
  }

  const ai = getAiClient();
  const deterministicContext = buildDeterministicPromptContext(context);

  const response = await ai.models.generateContent({
    model: MODEL_NAME,
    contents: {
      parts: [
        { inlineData: { mimeType, data: videoBase64 } },
        {
          text: `${deterministicContext}

TASK: Analyze this lift video clip for form quality and safety.
${exerciseName ? `TARGET EXERCISE: ${exerciseName}` : "Identify the exercise being performed."}
Return 2 to 4 timestamped observations ("good" vs "fix") plus 1 clear actionable fix for the next set.`,
        },
      ],
    },
    config: {
      thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
      responseMimeType: "application/json",
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          exercise_detected: { type: Type.STRING },
          summary: { type: Type.STRING },
          cues: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                timestamp: { type: Type.STRING },
                observation: { type: Type.STRING },
                status: { type: Type.STRING },
              },
              required: ["timestamp", "observation", "status"],
            },
          },
          next_set_fix: { type: Type.STRING },
        },
        required: ["exercise_detected", "summary", "cues", "next_set_fix"],
      },
    },
  });

  return { status: 200, payload: safeParseJson(response.text, {}) };
}
