import { formatMonthDay, getTodayISO } from "../storage";
import { parseISODate, shiftISODate } from "./calendar";
import type {
  LoggedWorkingSet,
  WeightUnit,
  WorkoutHistoryEntry,
  WorkoutHistoryExercise,
} from "../types";

export type MuscleGroup =
  | "Chest"
  | "Back"
  | "Shoulders"
  | "Legs"
  | "Arms"
  | "Core & Conditioning";

export const ALL_MUSCLE_GROUPS: MuscleGroup[] = [
  "Chest",
  "Back",
  "Shoulders",
  "Legs",
  "Arms",
  "Core & Conditioning",
];

export type TimeRangeFilter = "4W" | "8W" | "12W" | "All";

export function normalizeExerciseName(name: string): string {
  return name
    .toLowerCase()
    .replace(/\bdb\b/g, "dumbbell")
    .replace(/\bbb\b/g, "barbell")
    .replace(/\brdl\b/g, "romanian deadlift")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

export function inferMuscleGroup(name: string): MuscleGroup {
  const n = name.toLowerCase();
  if (
    n.includes("chest") ||
    n.includes("bench") ||
    n.includes("fly") ||
    n.includes("push-up") ||
    n.includes("pushup") ||
    n.includes("dip") ||
    n.includes("incline") && n.includes("press")
  ) {
    return "Chest";
  }
  if (
    n.includes("row") ||
    n.includes("pulldown") ||
    n.includes("pull-up") ||
    n.includes("pullup") ||
    n.includes("chin-up") ||
    n.includes("lat ") ||
    n.includes("deadlift") && !n.includes("romanian") && !n.includes("rdl")
  ) {
    return "Back";
  }
  if (
    n.includes("lateral") ||
    n.includes("delt") ||
    n.includes("shoulder") ||
    n.includes("overhead") ||
    n.includes("arnold") ||
    n.includes("face pull") ||
    n.includes("pike")
  ) {
    return "Shoulders";
  }
  if (
    n.includes("squat") ||
    n.includes("lunge") ||
    n.includes("leg") ||
    n.includes("rdl") ||
    n.includes("romanian") ||
    n.includes("calf") ||
    n.includes("glute") ||
    n.includes("hip thrust") ||
    n.includes("hamstring") ||
    n.includes("quad") ||
    n.includes("split")
  ) {
    return "Legs";
  }
  if (
    n.includes("curl") ||
    n.includes("tricep") ||
    n.includes("bicep") ||
    n.includes("pushdown") ||
    n.includes("skull") ||
    n.includes("hammer")
  ) {
    return "Arms";
  }
  return "Core & Conditioning";
}

export function classifyMovementType(
  name: string,
  lastWeightKg: number
): "compound" | "isolation" | "bodyweight" {
  const n = name.toLowerCase();
  if (
    lastWeightKg <= 0 &&
    (n.includes("plank") ||
      n.includes("dead bug") ||
      n.includes("push-up") ||
      n.includes("pushup") ||
      n.includes("walk") ||
      n.includes("pike") ||
      n.includes("glute bridge") ||
      n.includes("crunch") ||
      n.includes("hold"))
  ) {
    return "bodyweight";
  }
  if (
    n.includes("press") ||
    n.includes("squat") ||
    n.includes("deadlift") ||
    n.includes("rdl") ||
    n.includes("row") ||
    n.includes("pulldown") ||
    n.includes("pull-up") ||
    n.includes("lunge") ||
    n.includes("thrust") ||
    n.includes("dip")
  ) {
    return "compound";
  }
  return "isolation";
}

export function convertWeightNumeric(
  weight: number,
  from: WeightUnit,
  to: WeightUnit
): number {
  if (!Number.isFinite(weight) || weight <= 0) return 0;
  if (from === to) return weight;
  if (from === "lbs" && to === "kg") {
    return Math.round((weight / 2.20462) * 2) / 2;
  }
  return Math.round((weight * 2.20462) / 2.5) * 2.5;
}

export function roundToGymStep(weight: number, unit: WeightUnit): number {
  if (!Number.isFinite(weight) || weight <= 0) return 0;
  if (unit === "kg") {
    return Math.round(weight * 2) / 2;
  }
  return Math.round(weight / 2.5) * 2.5;
}

export function formatWeightNumber(weight: number): string {
  if (!Number.isFinite(weight) || weight <= 0) return "0";
  const rounded = Math.round(weight * 10) / 10;
  return Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(1).replace(/\.0$/, "");
}

export interface ParsedRepTarget {
  min: number;
  max: number;
  isTime: boolean;
  suffix: string;
}

export function parseRepTarget(repsRaw: string): ParsedRepTarget {
  const s = (repsRaw || "").trim();
  const lower = s.toLowerCase();
  const isTime =
    (lower.includes("s") && !lower.includes("side")) || lower.includes("min");
  const suffix = lower.includes("/ side")
    ? " / side"
    : lower.includes("min")
    ? " min"
    : isTime
    ? " s"
    : "";

  const rangeMatch = /(\d+)\s*[–\-to]+\s*(\d+)/i.exec(s);
  if (rangeMatch) {
    const a = Number(rangeMatch[1]);
    const b = Number(rangeMatch[2]);
    return {
      min: Math.min(a, b),
      max: Math.max(a, b),
      isTime,
      suffix,
    };
  }

  const singleMatch = /(\d+)/.exec(s);
  if (singleMatch) {
    const v = Number(singleMatch[1]);
    return { min: v, max: v, isTime, suffix };
  }

  return { min: 8, max: 12, isTime: false, suffix: "" };
}

export function parseSingleRepCount(repsRaw: string): number {
  const parsed = parseRepTarget(repsRaw);
  return parsed.max;
}

export function calculateEpley1RM(weight: number, reps: number): number {
  if (!Number.isFinite(weight) || weight <= 0 || !Number.isFinite(reps) || reps <= 0) {
    return 0;
  }
  if (reps === 1) return weight;
  return weight * (1 + reps / 30);
}

export interface NormalizedWorkingSet {
  weight: number;
  reps: number;
  isTime: boolean;
}

export function extractWorkingSets(
  ex: WorkoutHistoryExercise,
  entryUnit: WeightUnit,
  targetUnit: WeightUnit
): NormalizedWorkingSet[] {
  // Ignore exercises with 0 completed working sets
  if (ex.sets_completed <= 0) return [];

  if (Array.isArray(ex.logged_sets) && ex.logged_sets.length > 0) {
    const sets: NormalizedWorkingSet[] = [];
    for (const s of ex.logged_sets) {
      const wRaw = parseFloat(String(s.weight ?? "0"));
      const parsedReps = parseRepTarget(String(s.reps ?? ""));
      const repsVal = parsedReps.min;
      if (!Number.isFinite(repsVal) || repsVal <= 0) continue;
      const wNorm = convertWeightNumeric(
        Number.isFinite(wRaw) ? wRaw : 0,
        s.unit || entryUnit,
        targetUnit
      );
      sets.push({
        weight: wNorm,
        reps: repsVal,
        isTime: parsedReps.isTime,
      });
    }
    if (sets.length > 0) return sets;
  }

  // Fallback for legacy history entries without per-set logs
  const wRaw = parseFloat(String(ex.top_weight ?? "0"));
  const wNorm = convertWeightNumeric(
    Number.isFinite(wRaw) ? wRaw : 0,
    entryUnit,
    targetUnit
  );
  const parsed = parseRepTarget(ex.reps);
  const repVal = parsed.max > 0 ? parsed.max : 10;
  const count = Math.max(1, ex.sets_completed);

  return Array.from({ length: count }, () => ({
    weight: wNorm,
    reps: repVal,
    isTime: parsed.isTime,
  }));
}

export interface ProgressiveOverloadTarget {
  exerciseName: string;
  hasHistory: boolean;
  action: "increase_weight" | "increase_reps" | "hold" | "deload" | "add_variation" | "baseline";
  targetWeight: number;
  targetWeightLabel: string;
  targetReps: string;
  targetRepsInput: string;
  badgeLabel: string;
  lastSummary: string;
  reason: string;
  lastDate?: string;
}

function wasSessionTooHard(entry: WorkoutHistoryEntry): boolean {
  if (entry.effort === "too_hard") return true;
  const r = (entry.reflection || "").toLowerCase();
  return (
    r.includes("too hard") ||
    r.includes("too heavy") ||
    r.includes("failed") ||
    r.includes("exhausted") ||
    r.includes("pain")
  );
}

export function calculateProgressiveOverloadTarget(
  exerciseName: string,
  targetRepsRaw: string,
  targetSets: number,
  workoutHistory: WorkoutHistoryEntry[],
  preferredUnit: WeightUnit,
  primaryGoal = "Hypertrophy"
): ProgressiveOverloadTarget {
  const normTarget = normalizeExerciseName(exerciseName);
  const parsedRange = parseRepTarget(targetRepsRaw);

  // Sort most recent first
  const ordered = [...workoutHistory].sort((a, b) =>
    (b.completed_at || b.date).localeCompare(a.completed_at || a.date)
  );

  let matchedEntry: WorkoutHistoryEntry | null = null;
  let matchedExercise: WorkoutHistoryExercise | null = null;
  let workingSets: NormalizedWorkingSet[] = [];

  for (const entry of ordered) {
    const found = (entry.exercises || []).find((ex) => {
      if (ex.sets_completed <= 0) return false;
      const n = normalizeExerciseName(ex.name);
      return n === normTarget || n.includes(normTarget) || normTarget.includes(n);
    });
    if (found) {
      const sets = extractWorkingSets(found, entry.unit || preferredUnit, preferredUnit);
      if (sets.length > 0) {
        matchedEntry = entry;
        matchedExercise = found;
        workingSets = sets;
        break;
      }
    }
  }

  if (!matchedEntry || !matchedExercise || workingSets.length === 0) {
    return {
      exerciseName,
      hasHistory: false,
      action: "baseline",
      targetWeight: 0,
      targetWeightLabel: "",
      targetReps: targetRepsRaw,
      targetRepsInput: targetRepsRaw,
      badgeLabel: `Baseline · Target ${targetSets} × ${targetRepsRaw}`,
      lastSummary: "No prior working sets logged",
      reason: "Establish your clean baseline weight and reps today.",
    };
  }

  const lastTopWeight = Math.max(...workingSets.map((s) => s.weight));
  const minRepsCompleted = Math.min(...workingSets.map((s) => s.reps));
  const avgRepsCompleted =
    workingSets.reduce((sum, s) => sum + s.reps, 0) / workingSets.length;
  const maxRepsCompleted = Math.max(...workingSets.map((s) => s.reps));
  const representativeReps = Math.round(avgRepsCompleted);

  const lastWeightKg =
    preferredUnit === "kg"
      ? lastTopWeight
      : convertWeightNumeric(lastTopWeight, "lbs", "kg");
  const movementType = classifyMovementType(exerciseName, lastWeightKg);
  const lastDateLabel = formatMonthDay(matchedEntry.date);
  const lastSummary =
    lastTopWeight > 0
      ? `Last: ${formatWeightNumber(lastTopWeight)} ${preferredUnit} × ${representativeReps}${parsedRange.suffix} (${lastDateLabel})`
      : `Last: ${representativeReps}${parsedRange.suffix} BW (${lastDateLabel})`;

  const tooHard = wasSessionTooHard(matchedEntry);
  const missedSets =
    matchedExercise.total_sets > 0 &&
    matchedExercise.sets_completed < Math.min(targetSets, matchedExercise.total_sets);
  const fellShortOfReps = minRepsCompleted < parsedRange.min && !parsedRange.isTime;
  const goalLower = primaryGoal.toLowerCase();
  const isStrengthGoal = goalLower.includes("strength");

  // 1. Deload or Hold if too hard or fell short
  if (tooHard || (fellShortOfReps && minRepsCompleted <= parsedRange.min - 2) || missedSets) {
    if (lastTopWeight > 0 && (tooHard || minRepsCompleted <= parsedRange.min - 2)) {
      const deloadRaw = lastTopWeight * 0.925; // ~7.5% deload
      const deloadWeight = Math.max(
        preferredUnit === "kg" ? 2.5 : 5,
        roundToGymStep(deloadRaw, preferredUnit)
      );
      const resetReps =
        parsedRange.min === parsedRange.max
          ? `${parsedRange.min}${parsedRange.suffix}`
          : `${parsedRange.min}–${parsedRange.max}${parsedRange.suffix}`;
      return {
        exerciseName,
        hasHistory: true,
        action: "deload",
        targetWeight: deloadWeight,
        targetWeightLabel: `${formatWeightNumber(deloadWeight)} ${preferredUnit}`,
        targetReps: resetReps,
        targetRepsInput: String(parsedRange.min) + (parsedRange.isTime ? parsedRange.suffix : ""),
        badgeLabel: `Target: ${formatWeightNumber(deloadWeight)} ${preferredUnit} × ${resetReps} · ${lastSummary}`,
        lastSummary,
        reason: tooHard
          ? "Last session marked Too Hard → -7.5% deload to rebuild cleanly."
          : `Fell below ${parsedRange.min} reps → -7.5% reset to restore clean form.`,
        lastDate: matchedEntry.date,
      };
    }

    const holdReps =
      parsedRange.min === parsedRange.max
        ? `${parsedRange.min}${parsedRange.suffix}`
        : `${parsedRange.min}–${parsedRange.max}${parsedRange.suffix}`;
    return {
      exerciseName,
      hasHistory: true,
      action: "hold",
      targetWeight: lastTopWeight,
      targetWeightLabel:
        lastTopWeight > 0 ? `${formatWeightNumber(lastTopWeight)} ${preferredUnit}` : "BW",
      targetReps: holdReps,
      targetRepsInput: String(parsedRange.min) + (parsedRange.isTime ? parsedRange.suffix : ""),
      badgeLabel:
        lastTopWeight > 0
          ? `Target: ${formatWeightNumber(lastTopWeight)} ${preferredUnit} × ${holdReps} · ${lastSummary}`
          : `Target: ${holdReps} · ${lastSummary}`,
      lastSummary,
      reason: "Fell slightly short of target reps → hold load until all working sets hit target.",
      lastDate: matchedEntry.date,
    };
  }

  // 2. Bodyweight or Timed movement progression
  if (movementType === "bodyweight" || lastTopWeight <= 0) {
    if (parsedRange.isTime) {
      const hitCeiling = maxRepsCompleted >= parsedRange.max;
      const nextSec = hitCeiling ? maxRepsCompleted + 5 : parsedRange.max;
      return {
        exerciseName,
        hasHistory: true,
        action: hitCeiling ? "add_variation" : "increase_reps",
        targetWeight: 0,
        targetWeightLabel: "BW",
        targetReps: `${nextSec}${parsedRange.suffix}`,
        targetRepsInput: `${nextSec}${parsedRange.suffix}`,
        badgeLabel: `Target: ${nextSec}${parsedRange.suffix} · ${lastSummary}`,
        lastSummary,
        reason: hitCeiling
          ? "Hit hold target → extend hold by +5 s or add light plate."
          : "Progress hold duration cleanly.",
        lastDate: matchedEntry.date,
      };
    }

    const hitCeiling = minRepsCompleted >= parsedRange.max;
    if (hitCeiling) {
      const addLoad = preferredUnit === "kg" ? 2.5 : 5;
      const resetLow =
        parsedRange.min === parsedRange.max
          ? `${parsedRange.min}${parsedRange.suffix}`
          : `${parsedRange.min}–${Math.round((parsedRange.min + parsedRange.max) / 2)}${parsedRange.suffix}`;
      return {
        exerciseName,
        hasHistory: true,
        action: "add_variation",
        targetWeight: addLoad,
        targetWeightLabel: `+${addLoad} ${preferredUnit}`,
        targetReps: resetLow,
        targetRepsInput: String(parsedRange.min),
        badgeLabel: `Target: +${addLoad} ${preferredUnit} (or harder tempo) × ${resetLow} · ${lastSummary}`,
        lastSummary,
        reason: `Hit ${parsedRange.max} reps across working sets → add ${addLoad} ${preferredUnit} or slow 3 s eccentric.`,
        lastDate: matchedEntry.date,
      };
    }

    const nextReps = Math.min(parsedRange.max, representativeReps + 1);
    return {
      exerciseName,
      hasHistory: true,
      action: "increase_reps",
      targetWeight: 0,
      targetWeightLabel: "BW",
      targetReps: `${nextReps}${parsedRange.suffix}`,
      targetRepsInput: `${nextReps}${parsedRange.suffix ? parsedRange.suffix : ""}`,
      badgeLabel: `Target: ${nextReps}${parsedRange.suffix} · ${lastSummary}`,
      lastSummary,
      reason: `Inside target range → add +1 rep per set toward ${parsedRange.max}.`,
      lastDate: matchedEntry.date,
    };
  }

  // 3. Weighted Movement: Check if hit/exceeded top of rep range
  const hitRepCeiling =
    minRepsCompleted >= parsedRange.max ||
    (isStrengthGoal && avgRepsCompleted >= parsedRange.max);

  if (hitRepCeiling) {
    let step: number;
    if (movementType === "compound") {
      step = preferredUnit === "kg" ? 2.5 : 5;
    } else {
      // Isolation / cable / machine step
      if (preferredUnit === "kg") {
        step = lastTopWeight < 20 ? 1 : 2.5;
      } else {
        step = lastTopWeight < 45 ? 2.5 : 5;
      }
    }

    const nextWeight = roundToGymStep(lastTopWeight + step, preferredUnit);
    const midLowRep =
      parsedRange.min === parsedRange.max
        ? Math.max(1, parsedRange.min - 1)
        : parsedRange.min;
    const targetDisplayReps =
      parsedRange.min === parsedRange.max
        ? `${midLowRep}–${parsedRange.max}${parsedRange.suffix}`
        : `${parsedRange.min}–${parsedRange.max}${parsedRange.suffix}`;

    return {
      exerciseName,
      hasHistory: true,
      action: "increase_weight",
      targetWeight: nextWeight,
      targetWeightLabel: `${formatWeightNumber(nextWeight)} ${preferredUnit}`,
      targetReps: targetDisplayReps,
      targetRepsInput: String(midLowRep),
      badgeLabel: `Target: ${formatWeightNumber(nextWeight)} ${preferredUnit} × ${targetDisplayReps} · ${lastSummary}`,
      lastSummary,
      reason: `Hit ${parsedRange.max} rep ceiling at ${formatWeightNumber(lastTopWeight)} ${preferredUnit} → +${formatWeightNumber(step)} ${preferredUnit} & reset reps to ${midLowRep}.`,
      lastDate: matchedEntry.date,
    };
  }

  // 4. Inside rep range without hitting ceiling -> keep weight, +1 rep per set
  const nextReps = Math.min(parsedRange.max, Math.max(parsedRange.min, representativeReps + 1));
  return {
    exerciseName,
    hasHistory: true,
    action: "increase_reps",
    targetWeight: lastTopWeight,
    targetWeightLabel: `${formatWeightNumber(lastTopWeight)} ${preferredUnit}`,
    targetReps: `${nextReps}${parsedRange.suffix}`,
    targetRepsInput: String(nextReps),
    badgeLabel: `Target: ${formatWeightNumber(lastTopWeight)} ${preferredUnit} × ${nextReps} · ${lastSummary}`,
    lastSummary,
    reason: `Logged ${representativeReps} reps inside ${parsedRange.min}–${parsedRange.max} → keep ${formatWeightNumber(lastTopWeight)} ${preferredUnit}, push +1 rep/set.`,
    lastDate: matchedEntry.date,
  };
}

export interface ExercisePRRecord {
  exerciseName: string;
  normalizedKey: string;
  muscleGroup: MuscleGroup;
  heaviestWeight: number;
  heaviestWeightReps: number;
  heaviestDate: string;
  bestE1RM: number;
  bestE1RMWeight: number;
  bestE1RMReps: number;
  bestE1RMDate: string;
  bestSetVolume: number;
  bestSetVolumeWeight: number;
  bestSetVolumeReps: number;
  bestSetVolumeDate: string;
  bestSessionVolume: number;
  bestSessionDate: string;
  sessionsLogged: number;
  latestDate: string;
}

export function computeExercisePRs(
  workoutHistory: WorkoutHistoryEntry[],
  preferredUnit: WeightUnit
): ExercisePRRecord[] {
  const map = new Map<string, ExercisePRRecord>();

  const chronological = [...workoutHistory].sort((a, b) =>
    (a.completed_at || a.date).localeCompare(b.completed_at || b.date)
  );

  for (const entry of chronological) {
    for (const ex of entry.exercises || []) {
      const sets = extractWorkingSets(ex, entry.unit || preferredUnit, preferredUnit);
      if (sets.length === 0) continue;

      const key = normalizeExerciseName(ex.name);
      const existing = map.get(key);
      const muscle =
        (ex.muscle_group as MuscleGroup | undefined) || inferMuscleGroup(ex.name);

      let sessionVol = 0;
      let maxW = 0;
      let maxWReps = 0;
      let maxE1RM = 0;
      let maxE1RMWeight = 0;
      let maxE1RMReps = 0;
      let maxSetVol = 0;
      let maxSetVolW = 0;
      let maxSetVolR = 0;

      for (const s of sets) {
        if (s.isTime) continue;
        const setVol = s.weight * s.reps;
        sessionVol += setVol;

        if (s.weight > maxW || (s.weight === maxW && s.reps > maxWReps)) {
          maxW = s.weight;
          maxWReps = s.reps;
        }
        const e1 = calculateEpley1RM(s.weight, s.reps);
        if (e1 > maxE1RM) {
          maxE1RM = e1;
          maxE1RMWeight = s.weight;
          maxE1RMReps = s.reps;
        }
        if (setVol > maxSetVol) {
          maxSetVol = setVol;
          maxSetVolW = s.weight;
          maxSetVolR = s.reps;
        }
      }

      if (maxW <= 0 && sessionVol <= 0) continue;

      if (!existing) {
        map.set(key, {
          exerciseName: ex.name,
          normalizedKey: key,
          muscleGroup: muscle,
          heaviestWeight: maxW,
          heaviestWeightReps: maxWReps,
          heaviestDate: entry.date,
          bestE1RM: Math.round(maxE1RM * 10) / 10,
          bestE1RMWeight: maxE1RMWeight,
          bestE1RMReps: maxE1RMReps,
          bestE1RMDate: entry.date,
          bestSetVolume: Math.round(maxSetVol),
          bestSetVolumeWeight: maxSetVolW,
          bestSetVolumeReps: maxSetVolR,
          bestSetVolumeDate: entry.date,
          bestSessionVolume: Math.round(sessionVol),
          bestSessionDate: entry.date,
          sessionsLogged: 1,
          latestDate: entry.date,
        });
      } else {
        existing.sessionsLogged += 1;
        existing.latestDate = entry.date;
        if (
          maxW > existing.heaviestWeight ||
          (maxW === existing.heaviestWeight && maxWReps > existing.heaviestWeightReps)
        ) {
          existing.heaviestWeight = maxW;
          existing.heaviestWeightReps = maxWReps;
          existing.heaviestDate = entry.date;
        }
        if (maxE1RM > existing.bestE1RM) {
          existing.bestE1RM = Math.round(maxE1RM * 10) / 10;
          existing.bestE1RMWeight = maxE1RMWeight;
          existing.bestE1RMReps = maxE1RMReps;
          existing.bestE1RMDate = entry.date;
        }
        if (maxSetVol > existing.bestSetVolume) {
          existing.bestSetVolume = Math.round(maxSetVol);
          existing.bestSetVolumeWeight = maxSetVolW;
          existing.bestSetVolumeReps = maxSetVolR;
          existing.bestSetVolumeDate = entry.date;
        }
        if (sessionVol > existing.bestSessionVolume) {
          existing.bestSessionVolume = Math.round(sessionVol);
          existing.bestSessionDate = entry.date;
        }
      }
    }
  }

  return Array.from(map.values()).sort((a, b) => b.bestE1RM - a.bestE1RM);
}

export interface LiveSetPRHit {
  type: "weight" | "e1rm" | "volume";
  label: string;
}

export function detectLiveSetPR(
  exerciseName: string,
  weightStr: string,
  repsStr: string,
  unit: WeightUnit,
  prRecords: ExercisePRRecord[]
): LiveSetPRHit | null {
  const weight = parseFloat(weightStr);
  const parsed = parseRepTarget(repsStr);
  const reps = parsed.min;
  if (!Number.isFinite(weight) || weight <= 0 || parsed.isTime || reps <= 0) {
    return null;
  }

  const key = normalizeExerciseName(exerciseName);
  const existing = prRecords.find(
    (r) => r.normalizedKey === key || r.normalizedKey.includes(key) || key.includes(r.normalizedKey)
  );
  if (!existing) return null;

  const e1rm = calculateEpley1RM(weight, reps);
  const setVol = weight * reps;

  if (weight > existing.heaviestWeight) {
    return { type: "weight", label: `Weight PR (${formatWeightNumber(weight)} ${unit})` };
  }
  if (e1rm > existing.bestE1RM + 0.2) {
    return { type: "e1rm", label: `e1RM PR (${formatWeightNumber(Math.round(e1rm))} ${unit})` };
  }
  if (setVol > existing.bestSetVolume) {
    return { type: "volume", label: `Set Vol PR` };
  }
  return null;
}

function getRangeCutoffISO(range: TimeRangeFilter, today = getTodayISO()): string | null {
  if (range === "All") return null;
  const weeks = range === "4W" ? 4 : range === "8W" ? 8 : 12;
  return shiftISODate(today, -(weeks * 7));
}

export interface ExerciseProgressPoint {
  date: string;
  label: string;
  topWeight: number;
  bestReps: number;
  e1RM: number;
  sessionVolume: number;
  totalSets: number;
  isPR: boolean;
}

export function computeExerciseTimeSeries(
  exerciseName: string,
  workoutHistory: WorkoutHistoryEntry[],
  preferredUnit: WeightUnit,
  range: TimeRangeFilter
): ExerciseProgressPoint[] {
  const targetKey = normalizeExerciseName(exerciseName);
  const cutoff = getRangeCutoffISO(range);

  const chronological = [...workoutHistory]
    .filter((w) => !cutoff || w.date >= cutoff)
    .sort((a, b) => (a.completed_at || a.date).localeCompare(b.completed_at || b.date));

  const points: ExerciseProgressPoint[] = [];
  let runningBestE1RM = 0;

  for (const entry of chronological) {
    for (const ex of entry.exercises || []) {
      const key = normalizeExerciseName(ex.name);
      if (key !== targetKey) continue;
      const sets = extractWorkingSets(ex, entry.unit || preferredUnit, preferredUnit);
      if (sets.length === 0) continue;

      let topWeight = 0;
      let bestReps = 0;
      let bestE1RM = 0;
      let sessionVol = 0;

      for (const s of sets) {
        if (s.isTime) continue;
        if (s.weight > topWeight) {
          topWeight = s.weight;
          bestReps = s.reps;
        }
        const e1 = calculateEpley1RM(s.weight, s.reps);
        if (e1 > bestE1RM) bestE1RM = e1;
        sessionVol += s.weight * s.reps;
      }

      if (topWeight <= 0 && sessionVol <= 0) continue;
      const roundedE1RM = Math.round(bestE1RM * 10) / 10;
      const isPR = runningBestE1RM > 0 && roundedE1RM > runningBestE1RM;
      if (roundedE1RM > runningBestE1RM) runningBestE1RM = roundedE1RM;

      points.push({
        date: entry.date,
        label: formatMonthDay(entry.date),
        topWeight,
        bestReps,
        e1RM: roundedE1RM,
        sessionVolume: Math.round(sessionVol),
        totalSets: sets.length,
        isPR,
      });
    }
  }

  return points;
}

function getMondayStartISO(isoDate: string): string {
  const parsed = parseISODate(isoDate);
  if (!parsed) return isoDate;
  const dt = new Date(parsed.year, parsed.monthIndex, parsed.day);
  const offsetFromMonday = (dt.getDay() + 6) % 7;
  return shiftISODate(isoDate, -offsetFromMonday);
}

export interface WeeklyVolumePoint {
  weekStartISO: string;
  label: string;
  totalSets: number;
  totalVolume: number;
  workoutCount: number;
}

export interface MuscleVolumeBreakdown {
  muscle: MuscleGroup;
  sets: number;
  volume: number;
  percentage: number;
}

export function computeWeeklyVolumeData(
  workoutHistory: WorkoutHistoryEntry[],
  preferredUnit: WeightUnit,
  range: TimeRangeFilter,
  muscleFilter: MuscleGroup | "All"
): {
  weeklySeries: WeeklyVolumePoint[];
  muscleBreakdown: MuscleVolumeBreakdown[];
  totalSets: number;
  totalVolume: number;
  totalWorkouts: number;
} {
  const cutoff = getRangeCutoffISO(range);
  const filteredHistory = workoutHistory.filter((w) => !cutoff || w.date >= cutoff);

  const weekMap = new Map<string, WeeklyVolumePoint>();
  const muscleMap = new Map<MuscleGroup, { sets: number; volume: number }>();

  for (const m of ALL_MUSCLE_GROUPS) {
    muscleMap.set(m, { sets: 0, volume: 0 });
  }

  let totalSetsAll = 0;
  let totalVolumeAll = 0;
  const countedWorkouts = new Set<string>();

  for (const entry of filteredHistory) {
    const weekISO = getMondayStartISO(entry.date);
    let weekBucket = weekMap.get(weekISO);
    if (!weekBucket) {
      weekBucket = {
        weekStartISO: weekISO,
        label: formatMonthDay(weekISO),
        totalSets: 0,
        totalVolume: 0,
        workoutCount: 0,
      };
      weekMap.set(weekISO, weekBucket);
    }

    let entryMatchedFilter = false;
    for (const ex of entry.exercises || []) {
      const sets = extractWorkingSets(ex, entry.unit || preferredUnit, preferredUnit);
      if (sets.length === 0) continue;

      const muscle =
        (ex.muscle_group as MuscleGroup | undefined) || inferMuscleGroup(ex.name);
      const exSets = sets.length;
      const exVol = sets.reduce((sum, s) => sum + (s.isTime ? 0 : s.weight * s.reps), 0);

      // Always track overall muscle distribution in range
      const mSlot = muscleMap.get(muscle)!;
      mSlot.sets += exSets;
      mSlot.volume += Math.round(exVol);

      if (muscleFilter === "All" || muscleFilter === muscle) {
        entryMatchedFilter = true;
        weekBucket.totalSets += exSets;
        weekBucket.totalVolume += Math.round(exVol);
        totalSetsAll += exSets;
        totalVolumeAll += Math.round(exVol);
      }
    }

    if (entryMatchedFilter) {
      weekBucket.workoutCount += 1;
      countedWorkouts.add(entry.id);
    }
  }

  const weeklySeries = Array.from(weekMap.values())
    .filter((w) => w.totalSets > 0 || muscleFilter === "All")
    .sort((a, b) => a.weekStartISO.localeCompare(b.weekStartISO));

  const sumMuscleSets = Array.from(muscleMap.values()).reduce((s, x) => s + x.sets, 0);
  const muscleBreakdown: MuscleVolumeBreakdown[] = ALL_MUSCLE_GROUPS.map((muscle) => {
    const stats = muscleMap.get(muscle)!;
    return {
      muscle,
      sets: stats.sets,
      volume: stats.volume,
      percentage: sumMuscleSets > 0 ? Math.round((stats.sets / sumMuscleSets) * 100) : 0,
    };
  }).sort((a, b) => b.sets - a.sets);

  return {
    weeklySeries,
    muscleBreakdown,
    totalSets: totalSetsAll,
    totalVolume: totalVolumeAll,
    totalWorkouts: countedWorkouts.size,
  };
}

export function buildOverloadSummaryForCoach(
  exerciseNames: Array<{ name: string; reps: string; sets: number }>,
  workoutHistory: WorkoutHistoryEntry[],
  preferredUnit: WeightUnit,
  primaryGoal = "Hypertrophy"
): Array<{
  exercise: string;
  target: string;
  last: string;
  reason: string;
}> {
  return exerciseNames.map((item) => {
    const rec = calculateProgressiveOverloadTarget(
      item.name,
      item.reps,
      item.sets,
      workoutHistory,
      preferredUnit,
      primaryGoal
    );
    return {
      exercise: item.name,
      target:
        rec.targetWeight > 0
          ? `${rec.targetWeightLabel} × ${rec.targetReps}`
          : `${rec.targetReps}`,
      last: rec.lastSummary,
      reason: rec.reason,
    };
  });
}
