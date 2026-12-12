import React, { useEffect, useMemo, useState } from "react";
import {
  Area,
  AreaChart,
  CartesianGrid,
  Line,
  LineChart,
  PolarAngleAxis,
  PolarGrid,
  Radar,
  RadarChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  Award,
  Calendar,
  ChevronDown,
  ChevronUp,
  Dumbbell,
  Flame,
  TrendingUp,
} from "lucide-react";
import { formatMonthDay, getTodayISO } from "../storage";
import { calculateWorkoutStreaks, shiftISODate } from "../utils/calendar";
import {
  computeExercisePRs,
  computeExerciseTimeSeries,
  extractWorkingSets,
  formatWeightNumber,
  inferMuscleGroup,
  type TimeRangeFilter,
} from "../utils/progression";
import { ACCENT_PALETTES } from "../utils/theme";
import type { AccentColor, WeightUnit, WorkoutHistoryEntry } from "../types";

interface ProgressViewProps {
  unit: WeightUnit;
  accentColor?: AccentColor;
  workoutHistory: WorkoutHistoryEntry[];
  onOpenCalendar: () => void;
  onGoToWorkouts: () => void;
  onGoToCoach: () => void;
}

type RangeKey = "1M" | "3M" | "6M" | "ALL";
type SplitBucket = "Push" | "Pull" | "Legs" | "Shoulders" | "Core";

const RANGE_OPTIONS: RangeKey[] = ["1M", "3M", "6M", "ALL"];
const SPLIT_BUCKETS: SplitBucket[] = ["Push", "Pull", "Legs", "Shoulders", "Core"];

function mapToRangeFilter(r: RangeKey): TimeRangeFilter {
  if (r === "1M") return "4W";
  if (r === "3M") return "12W";
  return "All";
}

function getCutoffDate(range: RangeKey, today: string): string | null {
  if (range === "1M") return shiftISODate(today, -30);
  if (range === "3M") return shiftISODate(today, -90);
  if (range === "6M") return shiftISODate(today, -180);
  return null;
}

function getPreviousWindow(
  range: RangeKey,
  today: string
): { start: string; end: string } | null {
  if (range === "1M") return { start: shiftISODate(today, -60), end: shiftISODate(today, -30) };
  if (range === "3M") return { start: shiftISODate(today, -180), end: shiftISODate(today, -90) };
  if (range === "6M") return { start: shiftISODate(today, -360), end: shiftISODate(today, -180) };
  return null;
}

function mapMuscleToSplitBucket(exerciseName: string, muscleGroup?: string): SplitBucket {
  const mg = muscleGroup || inferMuscleGroup(exerciseName);
  if (mg === "Chest") return "Push";
  if (mg === "Back" || mg === "Arms") return "Pull";
  if (mg === "Legs") return "Legs";
  if (mg === "Shoulders") return "Shoulders";
  return "Core";
}

function formatKVolume(val: number, unit: WeightUnit): string {
  if (val >= 1000) {
    return `${(val / 1000).toFixed(1).replace(/\.0$/, "")}k ${unit}`;
  }
  return `${Math.round(val).toLocaleString()} ${unit}`;
}

function calcEntryVolume(entry: WorkoutHistoryEntry, targetUnit: WeightUnit): number {
  let vol = 0;
  for (const ex of entry.exercises || []) {
    const sets = extractWorkingSets(ex, entry.unit || targetUnit, targetUnit);
    for (const s of sets) {
      if (!s.isTime) vol += s.weight * s.reps;
    }
  }
  return Math.round(vol);
}

export const ProgressView: React.FC<ProgressViewProps> = ({
  unit,
  accentColor = "lime",
  workoutHistory,
  onOpenCalendar,
  onGoToWorkouts,
  onGoToCoach,
}) => {
  const [range, setRange] = useState<RangeKey>("3M");
  const [selectedHeatmapISO, setSelectedHeatmapISO] = useState<string | null>(null);
  const [expandedLogId, setExpandedLogId] = useState<string | null>(null);
  const [chartsReady, setChartsReady] = useState(false);

  useEffect(() => {
    const rafId = window.requestAnimationFrame(() => setChartsReady(true));
    return () => window.cancelAnimationFrame(rafId);
  }, []);

  const safeHistory = useMemo(
    () => (Array.isArray(workoutHistory) ? workoutHistory.filter((w) => w && typeof w.date === "string") : []),
    [workoutHistory]
  );

  const palette = ACCENT_PALETTES[accentColor] || ACCENT_PALETTES.lime;
  const accentHex = palette.accent;

  const todayISO = getTodayISO();
  const streaks = useMemo(
    () => calculateWorkoutStreaks(safeHistory, todayISO),
    [safeHistory, todayISO]
  );

  const prRecords = useMemo(
    () => computeExercisePRs(safeHistory, unit),
    [safeHistory, unit]
  );

  const [selectedExerciseName, setSelectedExerciseName] = useState<string>(
    () => prRecords[0]?.exerciseName || ""
  );

  useEffect(() => {
    if (prRecords.length === 0) {
      setSelectedExerciseName("");
      return;
    }
    const exists = prRecords.some((r) => r.exerciseName === selectedExerciseName);
    if (!exists) {
      setSelectedExerciseName(prRecords[0].exerciseName);
    }
  }, [prRecords, selectedExerciseName]);

  const cutoff = useMemo(() => getCutoffDate(range, todayISO), [range, todayISO]);

  const filteredHistory = useMemo(
    () =>
      [...safeHistory]
        .filter((w) => !cutoff || w.date >= cutoff)
        .sort((a, b) => (b.completed_at || b.date).localeCompare(a.completed_at || a.date)),
    [safeHistory, cutoff]
  );

  const previousWindowStats = useMemo(() => {
    const win = getPreviousWindow(range, todayISO);
    if (!win) return null;
    const entries = safeHistory.filter((w) => w.date >= win.start && w.date < win.end);
    const totalVol = entries.reduce((sum, e) => sum + calcEntryVolume(e, unit), 0);
    return { count: entries.length, volume: totalVol };
  }, [safeHistory, range, todayISO, unit]);

  const totalWorkouts = filteredHistory.length;
  const totalVolume = useMemo(
    () => filteredHistory.reduce((sum, e) => sum + calcEntryVolume(e, unit), 0),
    [filteredHistory, unit]
  );

  const volumeDeltaPct = useMemo(() => {
    if (!previousWindowStats || previousWindowStats.volume <= 0) return null;
    return Math.round(((totalVolume - previousWindowStats.volume) / previousWindowStats.volume) * 100);
  }, [previousWindowStats, totalVolume]);

  const workoutDelta = useMemo(() => {
    if (!previousWindowStats) return null;
    return totalWorkouts - previousWindowStats.count;
  }, [previousWindowStats, totalWorkouts]);

  // 12-week Consistency Heatmap (84 days = 12 columns x 7 rows)
  const heatmapData = useMemo(() => {
    const byDate = new Map<string, { title: string; volume: number; sessions: number }>();
    let maxVol = 1;
    for (const entry of safeHistory) {
      if (!entry.date) continue;
      const v = calcEntryVolume(entry, unit);
      const prev = byDate.get(entry.date);
      const next = prev
        ? {
            title: `${prev.title} + ${entry.title}`,
            volume: prev.volume + v,
            sessions: prev.sessions + 1,
          }
        : { title: entry.title, volume: v, sessions: 1 };
      byDate.set(entry.date, next);
      if (next.volume > maxVol) maxVol = next.volume;
    }

    const totalDays = 84;
    const days: Array<{
      date: string;
      volume: number;
      title: string;
      intensity: number;
    }> = [];

    for (let i = totalDays - 1; i >= 0; i--) {
      const iso = shiftISODate(todayISO, -i);
      const rec = byDate.get(iso);
      if (!rec) {
        days.push({ date: iso, volume: 0, title: "", intensity: 0 });
      } else {
        const ratio = rec.volume / maxVol;
        const intensity = ratio > 0.72 ? 4 : ratio > 0.45 ? 3 : ratio > 0.2 ? 2 : 1;
        days.push({ date: iso, volume: rec.volume, title: rec.title, intensity });
      }
    }

    // Group into 12 columns of 7 days
    const weeks: Array<typeof days> = [];
    for (let w = 0; w < 12; w++) {
      weeks.push(days.slice(w * 7, w * 7 + 7));
    }

    return { weeks, days };
  }, [safeHistory, todayISO, unit]);

  const selectedHeatmapDay = useMemo(() => {
    if (!selectedHeatmapISO) return null;
    return heatmapData.days.find((d) => d.date === selectedHeatmapISO) || null;
  }, [heatmapData.days, selectedHeatmapISO]);

  // Weekly Volume Trend for Recharts AreaChart
  const weeklyVolumeChartData = useMemo(() => {
    const map = new Map<string, { weekISO: string; label: string; volume: number; sets: number }>();
    for (const entry of filteredHistory) {
      const dt = new Date(`${entry.date}T12:00:00`);
      const offset = (dt.getDay() + 6) % 7;
      const mondayISO = shiftISODate(entry.date, -offset);
      const bucket = map.get(mondayISO) || {
        weekISO: mondayISO,
        label: formatMonthDay(mondayISO),
        volume: 0,
        sets: 0,
      };
      for (const ex of entry.exercises || []) {
        const sets = extractWorkingSets(ex, entry.unit || unit, unit);
        bucket.sets += sets.length;
        for (const s of sets) {
          if (!s.isTime) bucket.volume += Math.round(s.weight * s.reps);
        }
      }
      map.set(mondayISO, bucket);
    }
    return Array.from(map.values()).sort((a, b) => a.weekISO.localeCompare(b.weekISO));
  }, [filteredHistory, unit]);

  // Strength Progression (Est. 1RM LineChart)
  const strengthSeries = useMemo(() => {
    if (!selectedExerciseName) return [];
    const base = computeExerciseTimeSeries(
      selectedExerciseName,
      safeHistory,
      unit,
      mapToRangeFilter(range)
    );
    const max1RM = base.reduce((m, p) => Math.max(m, p.e1RM), 0);
    return base.map((p) => ({
      ...p,
      isPeak: max1RM > 0 && p.e1RM === max1RM,
    }));
  }, [selectedExerciseName, safeHistory, unit, range]);

  const selectedPR = useMemo(
    () => prRecords.find((r) => r.exerciseName === selectedExerciseName) || null,
    [prRecords, selectedExerciseName]
  );

  // Muscle Group Split (RadarChart across Push, Pull, Legs, Shoulders, Core)
  const muscleSplitData = useMemo(() => {
    const counts: Record<SplitBucket, number> = {
      Push: 0,
      Pull: 0,
      Legs: 0,
      Shoulders: 0,
      Core: 0,
    };
    let total = 0;
    for (const entry of filteredHistory) {
      for (const ex of entry.exercises || []) {
        const sets = extractWorkingSets(ex, entry.unit || unit, unit);
        const bucket = mapMuscleToSplitBucket(ex.name, ex.muscle_group);
        counts[bucket] += sets.length;
        total += sets.length;
      }
    }
    return SPLIT_BUCKETS.map((bucket) => ({
      bucket,
      sets: counts[bucket],
      pct: total > 0 ? Math.round((counts[bucket] / total) * 100) : 0,
    }));
  }, [filteredHistory, unit]);

  const hasAnyLogs = safeHistory.length > 0;
  const totalSplitSets = useMemo(
    () => muscleSplitData.reduce((sum, item) => sum + item.sets, 0),
    [muscleSplitData]
  );

  return (
    <div className="flex flex-col min-h-screen bg-surface">
      {/* Sticky Header */}
      <header className="sticky top-0 z-30 bg-surface-low border-b border-outline-subtle">
        <div className="max-w-4xl mx-auto px-4 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <h1 className="font-headline text-[20px] sm:text-[22px] leading-[26px] font-semibold text-on-surface">
              Progress
            </h1>
            <p className="font-label text-[12px] text-on-surface-muted mt-0.5">
              Consistency, strength &amp; volume ({unit})
            </p>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {/* Segmented Time-Range Filter: 1M | 3M | 6M | ALL */}
            <div
              role="group"
              aria-label="Timeframe filter"
              className="inline-flex items-center rounded-xl bg-surface-card border border-outline-subtle p-0.5"
            >
              {RANGE_OPTIONS.map((r) => (
                <button
                  key={r}
                  type="button"
                  onClick={() => setRange(r)}
                  className={`min-h-[34px] px-2.5 rounded-[9px] font-metric text-[12px] font-semibold transition-colors cursor-pointer ${
                    range === r
                      ? "bg-accent text-on-accent"
                      : "text-on-surface-muted hover:text-on-surface"
                  }`}
                >
                  {r}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={onOpenCalendar}
              aria-label="Open training calendar"
              className="pixel-btn inline-flex items-center justify-center w-10 h-10 text-on-surface cursor-pointer shrink-0"
            >
              <Calendar className="w-4 h-4 text-accent" />
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-4xl mx-auto w-full px-4 pt-4 pb-28 flex flex-col gap-4">
        {!hasAnyLogs ? (
          <section className="rounded-2xl bg-surface-card border border-outline-subtle p-6 flex flex-col items-center text-center gap-3">
            <span className="inline-flex items-center justify-center w-12 h-12 rounded-2xl bg-accent-muted text-on-accent-muted">
              <TrendingUp className="w-6 h-6" />
            </span>
            <div className="max-w-sm">
              <h2 className="font-headline text-[18px] font-semibold text-on-surface">
                Your analytics start with Session #1
              </h2>
              <p className="font-body text-[14px] text-on-surface-muted mt-1.5">
                Log a workout with checked sets to light up your consistency heatmap, weekly volume curve, 1RM trend, and muscle split radar.
              </p>
            </div>
            <div className="flex flex-wrap items-center justify-center gap-2.5 mt-1">
              <button
                type="button"
                onClick={onGoToWorkouts}
                className="min-h-[44px] px-5 py-2 rounded-full bg-accent text-on-accent font-label text-[13px] font-semibold cursor-pointer"
              >
                Open Workouts
              </button>
              <button
                type="button"
                onClick={onGoToCoach}
                className="min-h-[44px] px-5 py-2 rounded-full bg-surface-low border border-outline-subtle text-on-surface font-label text-[13px] font-semibold cursor-pointer"
              >
                Go to Coach
              </button>
            </div>
          </section>
        ) : (
          <>
            {/* 1. KPI Bento Strip (2x2 Grid) */}
            <section aria-label="Key metrics" className="grid grid-cols-2 gap-3">
              <div className="rounded-2xl bg-surface-card border border-outline-subtle p-4 flex flex-col justify-between gap-2">
                <div className="flex items-center justify-between">
                  <span className="font-label text-[12px] text-on-surface-muted">Current Streak</span>
                  <Flame className="w-4 h-4 text-accent" />
                </div>
                <div className="flex items-baseline justify-between gap-2 flex-wrap">
                  <span className="font-metric text-[24px] font-bold text-on-surface tabular-nums">
                    {streaks.currentStreak}
                    <span className="text-[13px] font-medium text-on-surface-muted ml-1">days</span>
                  </span>
                  <span className="font-metric text-[11px] font-semibold text-on-accent-muted bg-accent-muted px-2 py-0.5 rounded-full tabular-nums">
                    Best {streaks.bestStreak}d
                  </span>
                </div>
              </div>

              <div className="rounded-2xl bg-surface-card border border-outline-subtle p-4 flex flex-col justify-between gap-2">
                <div className="flex items-center justify-between">
                  <span className="font-label text-[12px] text-on-surface-muted">Workouts</span>
                  <Dumbbell className="w-4 h-4 text-accent" />
                </div>
                <div className="flex items-baseline justify-between gap-2 flex-wrap">
                  <span className="font-metric text-[24px] font-bold text-on-surface tabular-nums">
                    {totalWorkouts}
                  </span>
                  {workoutDelta !== null && (
                    <span
                      className={`font-metric text-[11px] font-semibold px-2 py-0.5 rounded-full tabular-nums ${
                        workoutDelta >= 0
                          ? "text-on-accent-muted bg-accent-muted"
                          : "text-on-surface-muted bg-surface-high"
                      }`}
                    >
                      {workoutDelta >= 0 ? `+${workoutDelta}` : workoutDelta} vs prev
                    </span>
                  )}
                </div>
              </div>

              <div className="rounded-2xl bg-surface-card border border-outline-subtle p-4 flex flex-col justify-between gap-2">
                <div className="flex items-center justify-between">
                  <span className="font-label text-[12px] text-on-surface-muted">Total Volume</span>
                  <TrendingUp className="w-4 h-4 text-accent" />
                </div>
                <div className="flex items-baseline justify-between gap-2 flex-wrap">
                  <span className="font-metric text-[22px] sm:text-[24px] font-bold text-accent tabular-nums">
                    {formatKVolume(totalVolume, unit)}
                  </span>
                  {volumeDeltaPct !== null && (
                    <span
                      className={`font-metric text-[11px] font-semibold px-2 py-0.5 rounded-full tabular-nums ${
                        volumeDeltaPct >= 0
                          ? "text-on-accent-muted bg-accent-muted"
                          : "text-on-surface-muted bg-surface-high"
                      }`}
                    >
                      {volumeDeltaPct >= 0 ? `+${volumeDeltaPct}%` : `${volumeDeltaPct}%`}
                    </span>
                  )}
                </div>
              </div>

              <div className="rounded-2xl bg-surface-card border border-outline-subtle p-4 flex flex-col justify-between gap-2">
                <div className="flex items-center justify-between">
                  <span className="font-label text-[12px] text-on-surface-muted">Personal Records</span>
                  <Award className="w-4 h-4 text-accent" />
                </div>
                <div className="flex items-baseline justify-between gap-2 flex-wrap">
                  <span className="font-metric text-[24px] font-bold text-on-surface tabular-nums">
                    {prRecords.length}
                  </span>
                  <span className="font-metric text-[11px] font-semibold text-on-accent-muted bg-accent-muted px-2 py-0.5 rounded-full">
                    tracked lifts
                  </span>
                </div>
              </div>
            </section>

            {/* 2. Workout Consistency Heatmap (12 Weeks) */}
            <section className="rounded-2xl bg-surface-card border border-outline-subtle p-4 flex flex-col gap-3">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h2 className="font-headline text-[16px] font-semibold text-on-surface">
                    Consistency Heatmap
                  </h2>
                  <p className="font-label text-[12px] text-on-surface-muted">
                    Past 12 weeks · Tap any tile for details
                  </p>
                </div>
                <div className="flex items-center gap-1 text-[11px] font-label text-on-surface-muted">
                  <span>Less</span>
                  {[0, 1, 2, 3, 4].map((lvl) => (
                    <span
                      key={lvl}
                      className="w-3 h-3 rounded-[3px] border border-outline-subtle/60"
                      style={{
                        backgroundColor: lvl === 0 ? "var(--color-surface-high)" : accentHex,
                        opacity: lvl === 0 ? 0.65 : lvl === 1 ? 0.3 : lvl === 2 ? 0.55 : lvl === 3 ? 0.78 : 1,
                      }}
                    />
                  ))}
                  <span>More</span>
                </div>
              </div>

              <div className="overflow-x-auto no-scrollbar pb-1">
                <div className="inline-grid grid-cols-12 gap-1.5 min-w-[300px] w-full">
                  {heatmapData.weeks.map((week, wIdx) => (
                    <div key={week[0]?.date ?? `week-${wIdx}`} className="grid grid-rows-7 gap-1.5">
                      {week.map((day) => {
                        const isSelected = selectedHeatmapISO === day.date;
                        return (
                          <button
                            key={day.date}
                            type="button"
                            onClick={() => setSelectedHeatmapISO(day.date)}
                            aria-label={`${day.date}: ${day.volume > 0 ? `${day.title}, ${formatKVolume(day.volume, unit)}` : "Rest day"}`}
                            className={`w-full aspect-square rounded-[4px] transition-transform cursor-pointer ${
                              isSelected ? "ring-2 ring-on-surface scale-110" : "hover:scale-105"
                            }`}
                            style={{
                              backgroundColor:
                                day.intensity === 0 ? "var(--color-surface-high)" : accentHex,
                              opacity:
                                day.intensity === 0
                                  ? 0.45
                                  : day.intensity === 1
                                  ? 0.35
                                  : day.intensity === 2
                                  ? 0.58
                                  : day.intensity === 3
                                  ? 0.8
                                  : 1,
                            }}
                          />
                        );
                      })}
                    </div>
                  ))}
                </div>
              </div>

              {selectedHeatmapDay && (
                <div className="rounded-xl bg-surface-low border border-outline-subtle px-3 py-2 flex items-center justify-between gap-2 text-[12px]">
                  <span className="font-metric font-semibold text-on-surface tabular-nums">
                    {formatMonthDay(selectedHeatmapDay.date)}
                  </span>
                  <span className="font-body text-on-surface-muted truncate">
                    {selectedHeatmapDay.volume > 0
                      ? `${selectedHeatmapDay.title} · ${formatKVolume(selectedHeatmapDay.volume, unit)}`
                      : "Rest & recovery day"}
                  </span>
                </div>
              )}
            </section>

            {/* 3. Weekly Volume Trend (Recharts Gradient AreaChart) */}
            <section className="rounded-2xl bg-surface-card border border-outline-subtle p-4 flex flex-col gap-3">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h2 className="font-headline text-[16px] font-semibold text-on-surface">
                    Weekly Volume Trend
                  </h2>
                  <p className="font-label text-[12px] text-on-surface-muted tabular-nums">
                    Tonnage lifted per week ({unit})
                  </p>
                </div>
                <span className="font-metric text-[12px] font-semibold text-accent tabular-nums">
                  {weeklyVolumeChartData.length}w tracked
                </span>
              </div>

              {weeklyVolumeChartData.length === 0 ? (
                <p className="text-[13px] text-on-surface-muted py-10 text-center">
                  No workouts logged in this timeframe yet.
                </p>
              ) : (
                <div className="w-full h-[220px] min-w-0">
                  {chartsReady && (
                    <ResponsiveContainer width="100%" height={220} minWidth={0}>
                      <AreaChart
                        data={weeklyVolumeChartData}
                        margin={{ top: 10, right: 8, left: -14, bottom: 0 }}
                      >
                        <defs>
                          <linearGradient id="volumeAreaGrad" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="0%" stopColor={accentHex} stopOpacity={0.35} />
                            <stop offset="100%" stopColor={accentHex} stopOpacity={0.0} />
                          </linearGradient>
                        </defs>
                        <CartesianGrid
                          vertical={false}
                          stroke="#27272a"
                          strokeDasharray="4 4"
                        />
                        <XAxis
                          dataKey="label"
                          axisLine={false}
                          tickLine={false}
                          tick={{ fill: "#AAABB2", fontSize: 11, fontFamily: "Red Hat Mono, monospace" }}
                        />
                        <YAxis
                          axisLine={false}
                          tickLine={false}
                          tickFormatter={(v) => {
                            const n = Number(v) || 0;
                            return n >= 1000 ? `${(n / 1000).toFixed(0)}k` : String(n);
                          }}
                          tick={{ fill: "#AAABB2", fontSize: 11, fontFamily: "Red Hat Mono, monospace" }}
                        />
                        <Tooltip
                          contentStyle={{
                            backgroundColor: "rgba(9, 9, 11, 0.9)",
                            backdropFilter: "blur(12px)",
                            border: "1px solid rgba(63, 63, 70, 0.6)",
                            borderRadius: "12px",
                            color: "#F0F0F7",
                            fontFamily: "Red Hat Mono, monospace",
                            fontSize: "12px",
                          }}
                          formatter={(val: unknown) => [
                            `${(Number(val) || 0).toLocaleString()} ${unit}`,
                            "Volume",
                          ]}
                        />
                        <Area
                          type="monotone"
                          dataKey="volume"
                          stroke={accentHex}
                          strokeWidth={2.5}
                          fill="url(#volumeAreaGrad)"
                          dot={{ r: 3.5, fill: accentHex, strokeWidth: 0 }}
                          activeDot={{ r: 6, fill: accentHex, stroke: "#111318", strokeWidth: 2 }}
                        />
                      </AreaChart>
                    </ResponsiveContainer>
                  )}
                </div>
              )}
            </section>

            {/* 4. Strength Progression — Estimated 1RM (Smooth LineChart) */}
            <section className="rounded-2xl bg-surface-card border border-outline-subtle p-4 flex flex-col gap-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="font-headline text-[16px] font-semibold text-on-surface">
                    Estimated 1RM Progression
                  </h2>
                  <p className="font-label text-[12px] text-on-surface-muted">
                    Epley formula: weight × (1 + reps ÷ 30)
                  </p>
                </div>
                {selectedPR && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-accent-muted px-2.5 py-1 font-metric text-[12px] font-semibold text-on-accent-muted tabular-nums">
                    <Award className="w-3.5 h-3.5" />
                    PR {formatWeightNumber(selectedPR.bestE1RM)} {unit}
                  </span>
                )}
              </div>

              <select
                aria-label="Select exercise for estimated 1RM chart"
                value={selectedExerciseName}
                onChange={(e) => setSelectedExerciseName(e.target.value)}
                className="w-full min-h-[42px] rounded-xl bg-surface-low border border-outline-subtle px-3 text-[14px] font-title font-medium text-on-surface focus:outline-none focus:border-accent"
              >
                {prRecords.map((rec) => (
                  <option
                    key={rec.normalizedKey}
                    value={rec.exerciseName}
                    className="bg-surface-card text-on-surface"
                  >
                    {rec.exerciseName} ({rec.sessionsLogged} sessions)
                  </option>
                ))}
              </select>

              {strengthSeries.length === 0 ? (
                <p className="text-[13px] text-on-surface-muted py-6 text-center">
                  No logged sets for {selectedExerciseName} in this range.
                </p>
              ) : (
                <div className="w-full h-[220px] min-w-0">
                  {chartsReady && (
                    <ResponsiveContainer width="100%" height={220} minWidth={0}>
                      <LineChart
                        data={strengthSeries}
                        margin={{ top: 12, right: 12, left: -14, bottom: 0 }}
                      >
                        <CartesianGrid
                          vertical={false}
                          stroke="#27272a"
                          strokeDasharray="4 4"
                        />
                        <XAxis
                          dataKey="label"
                          axisLine={false}
                          tickLine={false}
                          tick={{ fill: "#AAABB2", fontSize: 11, fontFamily: "Red Hat Mono, monospace" }}
                        />
                        <YAxis
                          axisLine={false}
                          tickLine={false}
                          domain={[
                            (dataMin: number) =>
                              Math.max(0, Math.floor((Number.isFinite(dataMin) ? dataMin : 0) - 5)),
                            (dataMax: number) =>
                              Math.ceil((Number.isFinite(dataMax) ? dataMax : 10) + 5),
                          ]}
                          tick={{ fill: "#AAABB2", fontSize: 11, fontFamily: "Red Hat Mono, monospace" }}
                        />
                        <Tooltip
                          contentStyle={{
                            backgroundColor: "rgba(9, 9, 11, 0.9)",
                            backdropFilter: "blur(12px)",
                            border: "1px solid rgba(63, 63, 70, 0.6)",
                            borderRadius: "12px",
                            color: "#F0F0F7",
                            fontFamily: "Red Hat Mono, monospace",
                            fontSize: "12px",
                          }}
                          formatter={(val: unknown) => [
                            `${formatWeightNumber(Number(val) || 0)} ${unit}`,
                            "Est. 1RM",
                          ]}
                        />
                        <Line
                          type="monotone"
                          dataKey="e1RM"
                          stroke={accentHex}
                          strokeWidth={2.5}
                          dot={(props: { cx?: number; cy?: number; payload?: { isPeak?: boolean }; index?: number }) => {
                            if (props.cx == null || props.cy == null) return <g key={props.index ?? 0} />;
                            const isPeak = Boolean(props.payload?.isPeak);
                            return (
                              <circle
                                key={props.index ?? 0}
                                cx={props.cx}
                                cy={props.cy}
                                r={isPeak ? 6 : 3.5}
                                fill={isPeak ? accentHex : "#1E2025"}
                                stroke={accentHex}
                                strokeWidth={2}
                              />
                            );
                          }}
                          activeDot={{ r: 7, fill: accentHex, stroke: "#111318", strokeWidth: 2 }}
                        />
                      </LineChart>
                    </ResponsiveContainer>
                  )}
                </div>
              )}
            </section>

            {/* 5. Muscle Group Split (RadarChart + Distribution Pills) */}
            <section className="rounded-2xl bg-surface-card border border-outline-subtle p-4 flex flex-col gap-3">
              <div>
                <h2 className="font-headline text-[16px] font-semibold text-on-surface">
                  Muscle Group Split
                </h2>
                <p className="font-label text-[12px] text-on-surface-muted">
                  Working sets across Push, Pull, Legs, Shoulders &amp; Core
                </p>
              </div>

              {totalSplitSets === 0 ? (
                <p className="text-[13px] text-on-surface-muted py-10 text-center">
                  Log working sets in this timeframe to see your muscle group balance.
                </p>
              ) : (
                <div className="w-full h-[240px] min-w-0">
                  {chartsReady && (
                    <ResponsiveContainer width="100%" height={240} minWidth={0}>
                      <RadarChart data={muscleSplitData} outerRadius="74%">
                        <PolarGrid stroke="#27272a" />
                        <PolarAngleAxis
                          dataKey="bucket"
                          tick={{ fill: "#AAABB2", fontSize: 12, fontFamily: "Instrument Sans, sans-serif" }}
                        />
                        <Tooltip
                          contentStyle={{
                            backgroundColor: "rgba(9, 9, 11, 0.9)",
                            backdropFilter: "blur(12px)",
                            border: "1px solid rgba(63, 63, 70, 0.6)",
                            borderRadius: "12px",
                            color: "#F0F0F7",
                            fontFamily: "Red Hat Mono, monospace",
                            fontSize: "12px",
                          }}
                          formatter={(val: unknown) => [`${Number(val) || 0} sets`, "Volume"]}
                        />
                        <Radar
                          name="Sets"
                          dataKey="sets"
                          stroke={accentHex}
                          strokeWidth={2}
                          fill={accentHex}
                          fillOpacity={0.28}
                        />
                      </RadarChart>
                    </ResponsiveContainer>
                  )}
                </div>
              )}

              <div className="flex flex-wrap gap-2">
                {muscleSplitData.map((item) => (
                  <span
                    key={item.bucket}
                    className="inline-flex items-center gap-1.5 rounded-full bg-surface-low border border-outline-subtle px-3 py-1 font-metric text-[12px] tabular-nums"
                  >
                    <span className="text-on-surface font-medium">{item.bucket}</span>
                    <span className="text-accent font-semibold">{item.sets}</span>
                    <span className="text-on-surface-muted">({item.pct}%)</span>
                  </span>
                ))}
              </div>
            </section>

            {/* 6. Recent Workout Log Accordion */}
            <section className="flex flex-col gap-2.5">
              <div className="flex items-center justify-between">
                <h2 className="font-headline text-[16px] font-semibold text-on-surface">
                  Recent Workout Log
                </h2>
                <span className="font-metric text-[12px] text-on-surface-muted tabular-nums">
                  {filteredHistory.length} sessions
                </span>
              </div>

              <div className="flex flex-col gap-2.5">
                {filteredHistory.slice(0, 12).map((entry) => {
                  const isOpen = expandedLogId === entry.id;
                  const entryVol = calcEntryVolume(entry, unit);
                  return (
                    <article
                      key={entry.id}
                      className="rounded-2xl bg-surface-card border border-outline-subtle overflow-hidden"
                    >
                      <button
                        type="button"
                        onClick={() => setExpandedLogId(isOpen ? null : entry.id)}
                        className="w-full p-4 flex items-center justify-between gap-3 text-left hover:bg-surface-high/40 transition-colors cursor-pointer"
                      >
                        <div className="min-w-0">
                          <h3 className="font-title text-[15px] font-semibold text-on-surface truncate">
                            {entry.title}
                          </h3>
                          <p className="font-metric text-[12px] text-on-surface-muted tabular-nums mt-0.5">
                            {formatMonthDay(entry.date)} · {entry.duration_min}m ·{" "}
                            {formatKVolume(entryVol, unit)}
                          </p>
                        </div>
                        {isOpen ? (
                          <ChevronUp className="w-4 h-4 text-on-surface-muted shrink-0" />
                        ) : (
                          <ChevronDown className="w-4 h-4 text-on-surface-muted shrink-0" />
                        )}
                      </button>

                      {isOpen && (
                        <div className="px-4 pb-4 pt-1 border-t border-outline-subtle flex flex-col gap-2.5">
                          {entry.reflection && (
                            <p className="font-body text-[13px] text-on-surface-muted italic">
                              “{entry.reflection}”
                            </p>
                          )}
                          <div className="divide-y divide-outline-subtle/70">
                            {(entry.exercises || []).map((ex, i) => (
                              <div
                                key={`${ex.name}-${i}`}
                                className="py-2 flex items-center justify-between gap-2 text-[13px]"
                              >
                                <span className="font-body text-on-surface">{ex.name}</span>
                                <span className="font-metric text-[12px] text-accent tabular-nums shrink-0">
                                  {ex.sets_completed} × {ex.reps}
                                  {Number(ex.top_weight) > 0
                                    ? ` @ ${ex.top_weight} ${entry.unit}`
                                    : ""}
                                </span>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}
                    </article>
                  );
                })}
              </div>
            </section>
          </>
        )}
      </main>
    </div>
  );
};
