import "dotenv/config";
import express from "express";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { createServer as createViteServer } from "vite";
import { GoogleGenAI, ThinkingLevel, Type } from "@google/genai";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const MODEL_NAME = "gemini-4-hydrogen";

function getAiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error("GEMINI_API_KEY is not configured. Please check Settings > Secrets.");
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

interface UserOnboardingContext {
  displayName?: string;
  primaryGoal?: string;
  experienceLevel?: "Beginner" | "Intermediate" | "Advanced";
  equipmentSummary?: string;
  weeklyFrequency?: number;
  sessionDurationMin?: number;
  injuriesNotes?: string;
}

interface ContextPayload {
  today: string;
  dayOfWeek: string;
  unit: "kg" | "lbs";
  coachTone?: string;
  trainingGoal?: string;
  defaultDurationMin?: number;
  userProfile?: UserOnboardingContext | null;
  permanentProfile: {
    goals: string[];
    injuries_or_limits: string[];
    equipment: string[];
  };
  temporaryContext: Array<{
    id: string;
    note: string;
    event_date: string;
    expires_at: string;
  }>;
  recentWorkouts: Array<{
    id: string;
    date: string;
    title: string;
    unit: "kg" | "lbs";
    effort?: "light" | "solid" | "too_hard";
    reflection: string;
    exercises: Array<{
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

interface AttachedContextPayload {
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

function buildDeterministicPromptContext(ctx: ContextPayload): string {
  const today = ctx.today || new Date().toISOString().slice(0, 10);
  const validTemp = (ctx.temporaryContext || []).filter(
    (item) => item.expires_at && item.expires_at >= today
  );
  const recent14 = (ctx.recentWorkouts || []).filter(
    (w) => w.date && daysBetween(w.date, today) <= 14
  );
  const up = ctx.userProfile;

  return [
    `TODAY'S DATE: ${today} (${ctx.dayOfWeek || "Today"})`,
    `PREFERRED WEIGHT UNIT: ${ctx.unit || "lbs"} (always express weights in ${ctx.unit || "lbs"})`,
    `COACHING TONE: ${ctx.coachTone || "Direct"} · PRIMARY GOAL: ${ctx.trainingGoal || "Hypertrophy"} · DEFAULT DURATION: ${ctx.defaultDurationMin || 45} min`,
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
    `- Goals: ${ctx.permanentProfile?.goals?.join("; ") || "None specified"}`,
    `- Injuries / Guardrails: ${ctx.permanentProfile?.injuries_or_limits?.join("; ") || "None specified"}`,
    `- Equipment: ${ctx.permanentProfile?.equipment?.join("; ") || "Commercial gym"}`,
    ``,
    `ACTIVE TEMPORARY CONTEXT (unexpired as of ${today}):`,
    validTemp.length > 0
      ? validTemp.map((t) => `- ${t.note} (event: ${t.event_date}, expires: ${t.expires_at})`).join("\n")
      : "- None active",
    ``,
    `RECENT WORKOUTS (last 14 days):`,
    recent14.length > 0
      ? recent14
          .map(
            (w) =>
              `- ${w.date} | ${w.title} (${w.unit}${w.effort ? `, effort: ${w.effort}` : ""}): ${w.exercises
                .map((e) => `${e.name} ${e.sets_completed}/${e.total_sets} @ ${e.top_weight} ${w.unit}`)
                .join(", ")}. Reflection: "${w.reflection || "None"}"`
          )
          .join("\n")
      : "- No completed workouts in the last 14 days",
    ctx.overloadTargets && ctx.overloadTargets.length > 0
      ? `\nPROGRESSIVE OVERLOAD TARGETS (auto-calculated from working sets & effort):\n${ctx.overloadTargets
          .map((t) => `- ${t.exercise}: Target ${t.target} | ${t.last} | Rationale: ${t.reason}`)
          .join("\n")}`
      : "",
    ctx.exercisePRs && ctx.exercisePRs.length > 0
      ? `\nPERSONAL RECORDS (${ctx.unit}):\n${ctx.exercisePRs
          .map(
            (p) =>
              `- ${p.exercise}: Heaviest ${p.heaviest} (${p.heaviestDate}) · Best Est. 1RM ${p.bestE1RM} · Best Session Vol ${p.bestSessionVolume}`
          )
          .join("\n")}`
      : "",
    ctx.activeWorkout
      ? `\nCURRENT LOCKED/DRAFT WORKOUT:\n- ${ctx.activeWorkout.title} (${ctx.activeWorkout.status}): ${ctx.activeWorkout.exercises
          .map((e) => `${e.name} ${e.sets}x${e.reps}`)
          .join(", ")}`
      : "",
    ctx.weeklyPreview
      ? `\nCURRENT 7-DAY WEEKLY SCHEDULE (${ctx.weeklyPreview.title}, ${ctx.weeklyPreview.total_workouts} sessions):\n${ctx.weeklyPreview.days
          .map((d) =>
            d.is_rest
              ? `- ${d.day_short} (${d.day_name}): Rest / ${d.session_title}`
              : `- ${d.day_short} (${d.day_name}): ${d.session_title} (${d.duration_min}m · ${d.focus}) [${d.exercises
                  .map((e) => `${e.name} ${e.sets}x${e.reps}`)
                  .join(", ")}]`
          )
          .join("\n")}`
      : "",
  ]
    .filter(Boolean)
    .join("\n");
}

function safeParseModelJson<T>(raw: string | undefined, fallback: T): T {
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

function formatApiError(err: unknown): { status: number; message: string } {
  const raw = err instanceof Error ? err.message : String(err);
  if (raw.includes("GEMINI_API_KEY is not configured")) {
    return { status: 503, message: raw };
  }
  if (raw.includes("API_KEY_INVALID") || raw.includes("PERMISSION_DENIED") || raw.includes("403")) {
    return {
      status: 403,
      message: "Gemini API key is invalid or missing permissions. Check Settings > Secrets.",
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

async function startServer() {
  const app = express();
  app.use(express.json({ limit: "25mb" }));

  // 1. Coach Chat & Check-In Endpoint (Structured Output)
  app.post("/api/coach/chat", async (req, res) => {
    try {
      const { message, history = [], context, attachedContext } = req.body as {
        message: string;
        history?: Array<{ role: "user" | "coach"; text: string }>;
        context: ContextPayload;
        attachedContext?: AttachedContextPayload | null;
      };

      if (!message || typeof message !== "string") {
        res.status(400).json({ error: "Message is required." });
        return;
      }

      const ai = getAiClient();
      const deterministicContext = buildDeterministicPromptContext(context);
      const athleteName = context?.userProfile?.displayName?.trim();
      const athleteGoal = context?.userProfile?.primaryGoal?.trim();
      const athleteExp = context?.userProfile?.experienceLevel;
      const athleteEquip = context?.userProfile?.equipmentSummary?.trim();
      const athleteDur = context?.userProfile?.sessionDurationMin;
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
            `ATTACHED MODIFICATION CONTEXT (User navigated directly from Workouts tab to modify this):`,
            `- Mode: ${attachedContext.kind}`,
            `- Attached Label: ${attachedContext.label}`,
            attachedContext.dayName ? `- Day: ${attachedContext.dayName} (${attachedContext.dayDateISO || "this week"})` : "",
            attachedContext.sessionTitle ? `- Session: ${attachedContext.sessionTitle} (${attachedContext.durationMin || 45} min)` : "",
            attachedContext.focus ? `- Focus: ${attachedContext.focus}` : "",
            attachedContext.exercises && attachedContext.exercises.length > 0
              ? `- Exercises: ${attachedContext.exercises.map((e) => `${e.name} (${e.sets}x${e.reps})`).join(", ")}`
              : attachedContext.kind === "session"
              ? "- Exercises: Rest / Recovery day (no weighted sets currently)"
              : "",
            attachedContext.weeklySummary
              ? `- Schedule Overview: ${attachedContext.weeklySummary.title} (${attachedContext.weeklySummary.totalWorkouts} workouts)`
              : "",
          ]
            .filter(Boolean)
            .join("\n")
        : "";

      const systemInstruction = `You are Cadence, an elite, practical personal trainer and strength coach${
        athleteName ? ` coaching ${athleteName}` : ""
      }.
Your tone is concise, calm, encouraging, and direct—built for someone scanning their phone before or at the gym.

CRITICAL PERSONALIZATION RULES:
1. ${
        athleteName
          ? `Address ${athleteName} naturally by first name when greeting or giving personalized guidance.`
          : "Keep coaching personal and direct."
      }
2. Tailor EVERY workout, weekly split, exercise choice, rep range, set volume, and rest cue to the athlete's profile:
   - Goal: ${athleteGoal || "General fitness & muscle"}
   - Experience: ${athleteExp || "Intermediate"}
   - Equipment: ${athleteEquip || "Full gym"} (strictly avoid prescribing equipment they do not have)
   - Target Schedule: ${athleteFreq || 4} days/week, ~${athleteDur || 45} min/session
3. INJURY & PAIN GUARDRAILS (${athleteInjuries || "None"}): NEVER ignore an injury or pain point. Automatically avoid or substitute safer joint-friendly variations without needing to be reminded, and mention brief setup cues in \`cue\` when helpful.
4. Always respect Active Temporary Context (sleep, soreness, upcoming sports).
5. All weights must be in the user's preferred unit (${context?.unit || "lbs"}).
6. PROGRESSIVE OVERLOAD & PR COACHING: Use the PROGRESSIVE OVERLOAD TARGETS and PERSONAL RECORDS above whenever setting \`suggested_weight\`/\`reps\` or answering training questions. Briefly explain *why* a target was chosen (e.g., hitting the rep ceiling earns a weight bump, staying inside the range earns +1 rep, or a "too_hard" session triggers a deload/hold) and adapt dynamically if the user asks to push harder or back off today.
7. ATTACHED MODIFICATION CONTEXT: If an \`ATTACHED MODIFICATION CONTEXT\` block is present:
   - When modifying a **weekly** schedule (\`kind: "weekly"\`), return a complete updated \`weekly_preview\` (all 7 days Mon–Sun) implementing their requested schedule, split, or volume changes, and explain the update concisely in \`reply\`.
   - When modifying an individual **session** (\`kind: "session"\`) or **active_workout** (\`kind: "active_workout"\`), focus directly on that specific session and return an updated \`workout_proposal\` reflecting their changes (shorter duration, swapped movements, fatigue adjustment, or extra volume).
8. Automatically extract NEW permanent preferences (goals, injuries/limitations, equipment) into \`permanent_updates\` ONLY when the user explicitly reveals a new lasting constraint or goal not already in their profile.
9. Automatically extract NEW short-term context (poor sleep, soreness, travel, upcoming sports event) into \`temporary_context\` with accurate \`event_date\` and \`expires_at\` (\`YYYY-MM-DD\`, typically 1-3 days after today ${context?.today}, or matching the event date). Do NOT duplicate items already in Active Temporary Context.
10. TODAY'S WORKOUT PROPOSAL (\`workout_proposal\`): Include \`workout_proposal\` whenever the user asks to plan today, "Show today's workout", adjust today's or an attached session, checks in with readiness/time, or asks for an alternative session. Fit duration around ${athleteDur || 45} min unless they ask to shorten/extend it, keep exercises focused (4-6 movements), with a short coaching cue (<15 words), a clean YouTube search \`demo_query\`, 3 concise \`key_cues\` (Setup, Execution, Avoid), and a realistic \`suggested_weight\` number in ${context?.unit || "lbs"} (0 for bodyweight) calibrated to their progressive overload targets.
11. WEEKLY PREVIEW (\`weekly_preview\`): Include \`weekly_preview\` whenever the user asks for a weekly preview, weekly split, 7-day schedule, "What's my schedule for the week?" / "Show my weekly preview", OR asks to modify an attached weekly schedule. Structure training days across all 7 days (Mon–Sun in order), mark today's day (${context?.dayOfWeek || "Monday"}) with \`is_today: true\`, include full exercise breakdowns for every non-rest training day, provide realistic \`muscle_distribution\` percentages summing to ~100, \`estimated_weekly_sets\`, \`estimated_volume_label\` in ${context?.unit || "lbs"}, and a crisp \`periodization_insight\` honoring their injuries, overload targets, and temporary context.
12. If the user asks a general question unrelated to building/modifying a workout or weekly schedule, omit both \`workout_proposal\` and \`weekly_preview\` and keep \`reply\` crisp and actionable.`;

      const recentTurns = (history || [])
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
          reps: { type: Type.STRING, description: "e.g. '8-10' or '45 s'" },
          cue: { type: Type.STRING, description: "1-line coaching cue under 15 words" },
          demo_query: { type: Type.STRING, description: "YouTube demo search query" },
          key_cues: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
            description: "Exactly 3 cues: Setup, Execution, Avoid",
          },
          suggested_weight: {
            type: Type.NUMBER,
            description: "Suggested starting weight in user's preferred unit (0 for bodyweight)",
          },
        },
        required: ["name", "sets", "reps", "cue", "demo_query", "key_cues", "suggested_weight"],
      };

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
              reply: {
                type: Type.STRING,
                description: "Concise coaching response addressing the user's message and context.",
              },
              permanent_updates: {
                type: Type.OBJECT,
                description: "Optional new permanent profile items discovered from the user's message.",
                properties: {
                  add_goals: { type: Type.ARRAY, items: { type: Type.STRING } },
                  add_injuries: { type: Type.ARRAY, items: { type: Type.STRING } },
                  add_equipment: { type: Type.ARRAY, items: { type: Type.STRING } },
                },
              },
              temporary_context: {
                type: Type.ARRAY,
                description: "Optional short-term expiring context items extracted from the user's message.",
                items: {
                  type: Type.OBJECT,
                  properties: {
                    note: { type: Type.STRING, description: "Short label, e.g. '5h sleep' or 'Lower back tight'" },
                    event_date: { type: Type.STRING, description: "YYYY-MM-DD" },
                    expires_at: { type: Type.STRING, description: "YYYY-MM-DD when this context expires" },
                  },
                  required: ["note", "event_date", "expires_at"],
                },
              },
              workout_proposal: {
                type: Type.OBJECT,
                description: "Optional structured workout proposal when planning or showing today's workout.",
                properties: {
                  title: { type: Type.STRING },
                  duration_min: { type: Type.INTEGER },
                  exercises: {
                    type: Type.ARRAY,
                    items: exerciseItemSchema,
                  },
                },
                required: ["title", "duration_min", "exercises"],
              },
              weekly_preview: {
                type: Type.OBJECT,
                description: "Optional 7-day weekly training split summary card with periodization insight, muscle distribution, and daily movement breakdowns.",
                properties: {
                  title: { type: Type.STRING },
                  total_workouts: { type: Type.INTEGER },
                  estimated_weekly_sets: { type: Type.INTEGER },
                  estimated_volume_label: { type: Type.STRING, description: "e.g. '52 sets · ~16.8k lbs'" },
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
                        day_short: { type: Type.STRING, description: "Mon, Tue, Wed, Thu, Fri, Sat, or Sun" },
                        day_name: { type: Type.STRING, description: "Monday..Sunday" },
                        is_rest: { type: Type.BOOLEAN },
                        is_today: { type: Type.BOOLEAN },
                        session_title: { type: Type.STRING },
                        duration_min: { type: Type.INTEGER },
                        focus: { type: Type.STRING },
                        exercises: {
                          type: Type.ARRAY,
                          items: exerciseItemSchema,
                        },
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

      const parsed = safeParseModelJson<{ reply?: string }>(response.text, {});
      res.json(
        parsed.reply
          ? parsed
          : { reply: (response.text || "").trim() || "Ready whenever you are—tell me what you want to train." }
      );
    } catch (err) {
      const formatted = formatApiError(err);
      res.status(formatted.status).json({ error: formatted.message });
    }
  });

  // 2. Swap Single Exercise Endpoint
  app.post("/api/workout/swap", async (req, res) => {
    try {
      const { exercise, reason, customNote, otherExerciseNames = [], context } = req.body as {
        exercise: { name: string; sets: number; reps: string };
        reason: string;
        customNote?: string;
        otherExerciseNames?: string[];
        context: ContextPayload;
      };

      if (!exercise?.name) {
        res.status(400).json({ error: "Exercise details are required." });
        return;
      }

      const ai = getAiClient();
      const deterministicContext = buildDeterministicPromptContext(context);

      const prompt = `${deterministicContext}

TASK: Suggest exactly 2 smart replacement exercises for "${exercise.name}" (${exercise.sets} x ${exercise.reps}).
SWAP REASON: ${reason || "Preference"}${customNote ? ` — Note: ${customNote}` : ""}
ALREADY IN THIS WORKOUT (do NOT duplicate): ${otherExerciseNames.join(", ") || "None"}

Rules:
- Only prescribe movements achievable with their equipment (${context?.userProfile?.equipmentSummary || context?.permanentProfile?.equipment?.join(", ") || "Full gym"}) and calibrated to their ${context?.userProfile?.experienceLevel || "Intermediate"} level and ${context?.userProfile?.primaryGoal || "fitness"} goal.
- Respect all permanent injuries/guardrails (${[context?.userProfile?.injuriesNotes, ...(context?.permanentProfile?.injuries_or_limits || [])].filter(Boolean).join("; ") || "None"}) and active temporary context.
- Match the movement pattern / muscle stimulus unless the swap reason is Joint pain (then choose a joint-friendly variation).
- Keep suggested_weight realistic in ${context?.unit || "lbs"}.`;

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
                    cue: { type: Type.STRING, description: "Short 1-line cue under 15 words" },
                    rationale: { type: Type.STRING, description: "Brief reason why this fits (under 12 words)" },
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

      const parsed = safeParseModelJson(response.text, { replacements: [] });
      res.json(parsed);
    } catch (err) {
      const formatted = formatApiError(err);
      res.status(formatted.status).json({ error: formatted.message });
    }
  });

  // 3. Scoped Exercise Q&A Endpoint (Never alters active_workout)
  app.post("/api/workout/exercise-qa", async (req, res) => {
    try {
      const { exercise, question, context } = req.body as {
        exercise: { name: string; sets: number; reps: string; cue: string };
        question: string;
        context: ContextPayload;
      };

      if (!exercise?.name || !question) {
        res.status(400).json({ error: "Exercise and question are required." });
        return;
      }

      const ai = getAiClient();
      const deterministicContext = buildDeterministicPromptContext(context);

      const response = await ai.models.generateContent({
        model: MODEL_NAME,
        contents: `${deterministicContext}

EXERCISE IN PROGRESS: ${exercise.name} (${exercise.sets} x ${exercise.reps}) — Current cue: "${exercise.cue}"
USER QUESTION: ${question}`,
        config: {
          systemInstruction:
            `You are Cadence, an elite personal trainer coaching ${context?.userProfile?.displayName || "the athlete"} (${context?.userProfile?.experienceLevel || "Intermediate"} level, goal: ${context?.userProfile?.primaryGoal || "fitness"}). Answer the question about THIS specific exercise clearly in 2-4 concise sentences, accounting for their injuries/guardrails (${[context?.userProfile?.injuriesNotes, ...(context?.permanentProfile?.injuries_or_limits || [])].filter(Boolean).join("; ") || "None"}) and available equipment. Do NOT propose changing or replacing the locked workout unless they ask what to watch out for.`,
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        },
      });

      res.json({ answer: (response.text || "").trim() });
    } catch (err) {
      const formatted = formatApiError(err);
      res.status(formatted.status).json({ error: formatted.message });
    }
  });

  // 4. Multimodal Video Form Check Endpoint
  app.post("/api/workout/form-check", async (req, res) => {
    try {
      const { videoBase64, mimeType, exerciseName, context } = req.body as {
        videoBase64: string;
        mimeType: string;
        exerciseName?: string;
        context: ContextPayload;
      };

      if (!videoBase64 || !mimeType) {
        res.status(400).json({ error: "Video data and MIME type are required." });
        return;
      }

      if (!mimeType.startsWith("video/")) {
        res.status(400).json({ error: "Please upload a valid video file." });
        return;
      }

      const ai = getAiClient();
      const deterministicContext = buildDeterministicPromptContext(context);

      const textPart = {
        text: `${deterministicContext}

TASK: Analyze ${context?.userProfile?.displayName ? `${context.userProfile.displayName}'s` : "this user's"} lift video clip for form quality and safety (${context?.userProfile?.experienceLevel || "Intermediate"} level).
${exerciseName ? `TARGET EXERCISE: ${exerciseName}` : "Identify the exercise being performed."}
Pay close attention to the athlete's Injuries/Guardrails (${
          [context?.userProfile?.injuriesNotes, ...(context?.permanentProfile?.injuries_or_limits || [])]
            .filter(Boolean)
            .join("; ") || "None"
        }).
Return 2 to 4 concrete timestamped observations (e.g. "0:04", "0:11") marking what looks good ("good") vs what needs adjustment ("fix"), plus 1 clear actionable fix for their next set.`,
      };

      const videoPart = {
        inlineData: {
          mimeType,
          data: videoBase64,
        },
      };

      const response = await ai.models.generateContent({
        model: MODEL_NAME,
        contents: { parts: [videoPart, textPart] },
        config: {
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          responseMimeType: "application/json",
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              exercise_detected: { type: Type.STRING },
              summary: { type: Type.STRING, description: "1-sentence overall assessment" },
              cues: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    timestamp: { type: Type.STRING, description: "M:SS format e.g. 0:04" },
                    observation: { type: Type.STRING },
                    status: { type: Type.STRING, description: "Either 'good' or 'fix'" },
                  },
                  required: ["timestamp", "observation", "status"],
                },
              },
              next_set_fix: {
                type: Type.STRING,
                description: "Single actionable cue to apply on the very next set",
              },
            },
            required: ["exercise_detected", "summary", "cues", "next_set_fix"],
          },
        },
      });

      const parsed = safeParseModelJson(response.text, {});
      res.json(parsed);
    } catch (err) {
      const formatted = formatApiError(err);
      res.status(formatted.status).json({ error: formatted.message });
    }
  });

  // Vite middleware in development, static dist in production
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, "dist");
    if (fs.existsSync(distPath)) {
      app.use(express.static(distPath));
      app.get("*", (_req, res) => {
        res.sendFile(path.join(distPath, "index.html"));
      });
    }
  }

  const PORT = Number(process.env.PORT) || 3000;
  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Cadence server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer();
