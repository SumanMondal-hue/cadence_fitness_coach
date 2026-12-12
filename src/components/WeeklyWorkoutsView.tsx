import React, { useMemo } from "react";
import { Icon } from "./Icon";
import { ExerciseThumbnail } from "./ExerciseThumbnail";
import { formatHeaderDate, formatMonthDay, getTodayISO } from "../storage";
import { calculateWorkoutStreaks, getCurrentWeekDateMap } from "../utils/calendar";
import type {
  ActiveWorkout,
  CoachAttachedContext,
  TemporaryContextItem,
  WeeklyPreview,
  WeeklyScheduleDay,
  WeightUnit,
  WorkoutHistoryEntry,
} from "../types";

interface WeeklyWorkoutsViewProps {
  weekly: WeeklyPreview;
  unit: WeightUnit;
  workoutHistory: WorkoutHistoryEntry[];
  activeWorkout: ActiveWorkout | null;
  activeTempContext: TemporaryContextItem[];
  selectedDayShort: string | null;
  onSelectDay: (dayShort: string | null) => void;
  onStartDayWorkout: (day: WeeklyScheduleDay, dayDateISO: string) => void;
  onResumeActiveWorkout: () => void;
  onOpenCalendar: () => void;
  onGoToCoach: () => void;
  onModifyWithCoach: (context: CoachAttachedContext) => void;
}

export const WeeklyWorkoutsView: React.FC<WeeklyWorkoutsViewProps> = ({
  weekly,
  unit,
  workoutHistory,
  activeWorkout,
  activeTempContext,
  selectedDayShort,
  onSelectDay,
  onStartDayWorkout,
  onResumeActiveWorkout,
  onOpenCalendar,
  onGoToCoach,
  onModifyWithCoach,
}) => {
  const todayISO = getTodayISO();
  const weekDateMap = useMemo(() => getCurrentWeekDateMap(todayISO), [todayISO]);
  const streaks = useMemo(
    () => calculateWorkoutStreaks(workoutHistory, todayISO),
    [workoutHistory, todayISO]
  );

  const completedDates = useMemo(() => {
    const map = new Map<string, WorkoutHistoryEntry[]>();
    for (const entry of workoutHistory) {
      if (!entry.date) continue;
      const list = map.get(entry.date) ?? [];
      list.push(entry);
      map.set(entry.date, list);
    }
    return map;
  }, [workoutHistory]);

  const eventsByDate = useMemo(() => {
    const map = new Map<string, TemporaryContextItem[]>();
    for (const item of activeTempContext) {
      if (!item.event_date) continue;
      const list = map.get(item.event_date) ?? [];
      list.push(item);
      map.set(item.event_date, list);
    }
    return map;
  }, [activeTempContext]);

  const selectedDay = useMemo(
    () =>
      selectedDayShort
        ? weekly.days.find((d) => d.day_short === selectedDayShort) ?? null
        : null,
    [weekly.days, selectedDayShort]
  );

  // Sub-view 2: Individual Workout Preview with Back button to full week
  if (selectedDay) {
    const dayDateISO = weekDateMap[selectedDay.day_short] || todayISO;
    const isToday = dayDateISO === todayISO || selectedDay.is_today;
    const hasExercises = !selectedDay.is_rest && selectedDay.exercises.length > 0;
    const dayCompletedLogs = completedDates.get(dayDateISO) ?? [];
    const dayEvents = eventsByDate.get(dayDateISO) ?? [];
    const totalDaySets = selectedDay.exercises.reduce((acc, ex) => acc + ex.sets, 0);

    const isCurrentlyActive = Boolean(
      activeWorkout &&
        activeWorkout.title === selectedDay.session_title &&
        activeWorkout.date === dayDateISO
    );

    return (
      <div className="flex flex-col min-h-screen bg-surface">
        {/* Sticky Preview Header with Back Button */}
        <header className="sticky top-0 z-30 bg-surface-low border-b border-outline-subtle">
          <div className="max-w-3xl mx-auto px-4 py-3 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5 min-w-0">
              <button
                type="button"
                onClick={() => onSelectDay(null)}
                aria-label="Back to full week"
                className="inline-flex items-center gap-1 min-h-[40px] pl-2.5 pr-3.5 py-1.5 rounded-full bg-surface-card border border-outline-subtle text-on-surface font-label text-[13px] font-semibold hover:bg-surface-high focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent transition-colors shrink-0"
              >
                <Icon name="arrow_back" className="text-[18px]" />
                <span>Week</span>
              </button>

              <div className="min-w-0">
                <h1 className="font-headline text-[18px] sm:text-[20px] leading-[24px] font-semibold text-on-surface truncate">
                  {selectedDay.session_title}
                </h1>
                <p className="font-label text-[12px] text-on-surface-muted truncate">
                  {selectedDay.day_name}, {formatMonthDay(dayDateISO)}
                  {isToday ? " · Today" : ""}
                  {hasExercises ? ` · ${selectedDay.duration_min} min` : " · Recovery"}
                </p>
              </div>
            </div>

            {dayCompletedLogs.length > 0 && (
              <span className="inline-flex items-center gap-1 text-accent font-label text-[12px] font-semibold whitespace-nowrap shrink-0">
                <Icon name="check_circle" filled className="text-[16px]" />
                <span>Done</span>
              </span>
            )}
          </div>
        </header>

        {/* Workout Preview Body */}
        <main className="flex-1 max-w-3xl mx-auto w-full px-4 pt-4 pb-36 flex flex-col gap-4">
          {/* Focus & Volume Summary */}
          <section className="rounded-[16px] bg-surface-card border border-outline-subtle p-4 flex flex-col gap-3">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="font-label text-[12px] text-on-surface-muted">
                  Session Focus
                </p>
                <h2 className="font-title text-[16px] font-semibold text-on-surface mt-0.5 text-pretty">
                  {selectedDay.focus}
                </h2>
              </div>
              {hasExercises && (
                <div className="text-right shrink-0">
                  <p className="font-metric text-[13px] font-semibold text-accent tabular-nums">
                    {selectedDay.exercises.length} exercises
                  </p>
                  <p className="font-metric text-[12px] text-on-surface-muted tabular-nums">
                    {totalDaySets} sets · {selectedDay.duration_min}m
                  </p>
                </div>
              )}
            </div>

            {dayEvents.length > 0 && (
              <div className="pt-2.5 border-t border-outline-subtle flex items-center gap-2 text-[13px] text-on-info-container">
                <Icon name="event" className="text-[16px] text-info shrink-0" />
                <span className="font-body">
                  Scheduled: {dayEvents.map((e) => e.note).join(" · ")}
                </span>
              </div>
            )}

            {dayCompletedLogs.length > 0 && (
              <div className="pt-2.5 border-t border-outline-subtle flex items-center gap-2 text-[13px] text-accent">
                <Icon name="check_circle" filled className="text-[16px] shrink-0" />
                <span className="font-body">
                  Completed on {formatHeaderDate(dayDateISO)} ({dayCompletedLogs[0].title})
                </span>
              </div>
            )}
          </section>

          {hasExercises ? (
            <>
              {/* Exercise Breakdown */}
              <section
                aria-label="Workout exercises preview"
                className="rounded-[16px] bg-surface-card border border-outline-subtle divide-y divide-outline-subtle overflow-hidden"
              >
                {selectedDay.exercises.map((ex, idx) => (
                  <div key={`${ex.name}-${idx}`} className="p-4 flex items-start gap-3">
                    <ExerciseThumbnail
                      name={ex.name}
                      className="w-12 h-12 rounded-[10px] shrink-0"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-start justify-between gap-2">
                        <h3 className="font-title text-[15px] font-semibold text-on-surface">
                          {ex.name}
                        </h3>
                        <span className="font-metric text-[12px] font-medium text-accent tabular-nums shrink-0">
                          {ex.sets} × {ex.reps}
                          {ex.suggested_weight > 0 ? ` · ${ex.suggested_weight} ${unit}` : ""}
                        </span>
                      </div>
                      <p className="font-body text-[13px] leading-[18px] text-on-surface-muted mt-0.5 text-pretty">
                        {ex.cue}
                      </p>
                      {ex.key_cues && ex.key_cues.length > 0 && (
                        <ul className="mt-2 flex flex-col gap-1">
                          {ex.key_cues.slice(0, 2).map((kc, kIdx) => (
                            <li
                              key={kIdx}
                              className="font-body text-[12px] text-on-surface-muted/90 text-pretty"
                            >
                              • {kc}
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                  </div>
                ))}
              </section>

              {/* Launch / Resume Workout CTA */}
              <div className="flex flex-col gap-2.5 pt-1">
                {isCurrentlyActive ? (
                  <button
                    type="button"
                    onClick={onResumeActiveWorkout}
                    className="w-full inline-flex items-center justify-center gap-2 min-h-[48px] px-6 py-3 rounded-full bg-accent text-on-accent font-label text-[14px] font-semibold hover:bg-on-accent-muted active:scale-[0.98] transition-all duration-100"
                  >
                    <Icon name="play_arrow" filled className="text-[20px]" />
                    <span>Resume Active Workout</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => onStartDayWorkout(selectedDay, dayDateISO)}
                    className="w-full inline-flex items-center justify-center gap-2 min-h-[48px] px-6 py-3 rounded-full bg-accent text-on-accent font-label text-[14px] font-semibold hover:bg-on-accent-muted active:scale-[0.98] transition-all duration-100"
                  >
                    <Icon name="play_arrow" filled className="text-[20px]" />
                    <span>Start {selectedDay.day_short}’s Workout</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => onSelectDay(null)}
                  className="w-full inline-flex items-center justify-center gap-1.5 min-h-[44px] px-4 py-2 rounded-full bg-surface-card border border-outline-subtle text-on-surface-muted hover:text-on-surface hover:bg-surface-high font-label text-[13px] font-medium transition-colors"
                >
                  <Icon name="arrow_back" className="text-[16px]" />
                  <span>Back to Full Week</span>
                </button>
              </div>
            </>
          ) : (
            <section className="rounded-[16px] bg-surface-card border border-outline-subtle p-5 flex flex-col gap-3">
              <div className="flex items-center gap-2.5">
                <Icon name="self_improvement" className="text-[22px] text-info" />
                <h3 className="font-title text-[16px] font-semibold text-on-surface">
                  Recovery &amp; Mobility Focus
                </h3>
              </div>
              <p className="font-body text-[14px] leading-[20px] text-on-surface-muted text-pretty">
                {selectedDay.focus}. Keep steps light, stay hydrated, and protect sleep so your next training session hits full strength.
              </p>
              <div className="flex items-center gap-2 pt-1 flex-wrap">
                <button
                  type="button"
                  onClick={() => onSelectDay(null)}
                  className="flex-1 inline-flex items-center justify-center gap-1.5 min-h-[44px] px-4 py-2 rounded-full bg-surface-high border border-outline-subtle text-on-surface font-label text-[13px] font-semibold hover:bg-surface-highest transition-colors"
                >
                  <Icon name="arrow_back" className="text-[16px]" />
                  <span>Back to Week</span>
                </button>
                <button
                  type="button"
                  onClick={onGoToCoach}
                  className="flex-1 inline-flex items-center justify-center gap-1.5 min-h-[44px] px-4 py-2 rounded-full bg-accent-muted border border-accent text-on-accent-muted font-label text-[13px] font-semibold hover:bg-accent/20 transition-colors"
                >
                  <Icon name="forum" className="text-[16px]" />
                  <span>Plan with Coach</span>
                </button>
              </div>
            </section>
          )}
        </main>

        {/* Floating Modify with Coach Bar (Individual Session Context) */}
        <div className="fixed bottom-[72px] inset-x-0 z-20 pointer-events-none px-4">
          <div className="max-w-3xl mx-auto flex justify-center sm:justify-end">
            <button
              type="button"
              onClick={() =>
                onModifyWithCoach({
                  id: `ctx-day-${selectedDay.day_short}-${Date.now()}`,
                  kind: "session",
                  label: `${selectedDay.day_name} • ${selectedDay.session_title}`,
                  dayShort: selectedDay.day_short,
                  dayName: selectedDay.day_name,
                  dayDateISO,
                  sessionTitle: selectedDay.session_title,
                  focus: selectedDay.focus,
                  durationMin: selectedDay.duration_min,
                  exercises: selectedDay.exercises.map((e) => ({
                    name: e.name,
                    sets: e.sets,
                    reps: e.reps,
                  })),
                })
              }
              aria-label={`Modify ${selectedDay.day_name} ${selectedDay.session_title} with Coach`}
              className="pointer-events-auto inline-flex items-center gap-2 min-h-[44px] pl-2 pr-4 py-1.5 rounded-full bg-surface-high/95 backdrop-blur-md border border-accent/55 text-on-surface shadow-[0_8px_24px_rgba(0,0,0,0.5)] hover:bg-surface-highest hover:border-accent active:scale-[0.98] transition-all duration-100"
            >
              <span className="inline-flex items-center justify-center w-7 h-7 rounded-full bg-accent text-on-accent shrink-0">
                <Icon name="tune" className="text-[16px]" />
              </span>
              <span className="font-label text-[13px] font-semibold text-on-surface whitespace-nowrap">
                Modify with Coach
              </span>
              <span className="font-label text-[11px] text-on-surface-muted truncate max-w-[140px]">
                · {selectedDay.day_short}
              </span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  // Sub-view 1: Current Week's Set of Workouts
  const activeDoneSets = activeWorkout
    ? activeWorkout.exercises.reduce(
        (sum, ex) => sum + ex.completed_sets.filter((s) => s.done).length,
        0
      )
    : 0;
  const activeTotalSets = activeWorkout
    ? activeWorkout.exercises.reduce((sum, ex) => sum + ex.completed_sets.length, 0)
    : 0;

  return (
    <div className="flex flex-col min-h-screen bg-surface">
      {/* Sticky Week Header */}
      <header className="sticky top-0 z-30 bg-surface-low border-b border-outline-subtle">
        <div className="max-w-3xl mx-auto px-4 py-3 flex items-center justify-between gap-2">
          <div className="min-w-0">
            <h1 className="font-headline text-[20px] leading-[26px] font-semibold text-on-surface truncate">
              This Week’s Workouts
            </h1>
            <p className="font-metric text-[12px] text-on-surface-muted tabular-nums truncate">
              {weekly.title} · {weekly.total_workouts} sessions · {weekly.estimated_volume_label}
            </p>
          </div>

          <button
            type="button"
            onClick={onOpenCalendar}
            aria-label={`Open workout calendar, ${streaks.currentStreak} day streak`}
            className="pixel-btn-accent inline-flex items-center gap-1.5 min-h-[36px] px-3 py-1 text-on-surface font-metric text-[12px] font-semibold whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Icon name="calendar_month" className="text-[15px] text-accent shrink-0" />
            <span>
              {streaks.currentStreak > 0 ? `${streaks.currentStreak}d streak` : "Calendar"}
            </span>
          </button>
        </div>
      </header>

      {/* Main Weekly List */}
      <main className="flex-1 max-w-3xl mx-auto w-full px-4 pt-4 pb-36 flex flex-col gap-4">
        {/* Active In-Progress Session Resume Strip */}
        {activeWorkout && (
          <section
            aria-label="Workout in progress"
            className="rounded-[16px] bg-accent-muted/60 border border-accent p-4 flex items-center justify-between gap-3"
          >
            <div className="min-w-0">
              <p className="font-label text-[12px] font-semibold text-on-accent-muted">
                Workout In Progress · {formatHeaderDate(activeWorkout.date)}
              </p>
              <h2 className="font-title text-[16px] font-semibold text-on-surface truncate mt-0.5">
                {activeWorkout.title}
              </h2>
              <p className="font-metric text-[12px] text-on-surface-muted tabular-nums mt-0.5">
                {activeDoneSets} / {activeTotalSets} sets completed
              </p>
            </div>
            <button
              type="button"
              onClick={onResumeActiveWorkout}
              className="inline-flex items-center gap-1.5 min-h-[44px] px-4 py-2 rounded-full bg-accent text-on-accent font-label text-[13px] font-semibold hover:bg-on-accent-muted transition-colors whitespace-nowrap shrink-0"
            >
              <Icon name="play_arrow" filled className="text-[18px]" />
              <span>Resume</span>
            </button>
          </section>
        )}

        {/* Current Week Workouts List */}
        <section
          aria-label="Current week workout schedule"
          className="rounded-[16px] bg-surface-card border border-outline-subtle divide-y divide-outline-subtle overflow-hidden"
        >
          {weekly.days.map((day) => {
            const dayDateISO = weekDateMap[day.day_short] || "";
            const isToday = dayDateISO === todayISO || day.is_today;
            const isCompleted = Boolean(
              dayDateISO && (completedDates.get(dayDateISO)?.length ?? 0) > 0
            );
            const dayEvents = dayDateISO ? eventsByDate.get(dayDateISO) ?? [] : [];
            const hasExercises = !day.is_rest && day.exercises.length > 0;
            const isActiveForDay = Boolean(
              activeWorkout &&
                activeWorkout.title === day.session_title &&
                activeWorkout.date === dayDateISO
            );

            return (
              <button
                key={day.day_short}
                type="button"
                onClick={() => onSelectDay(day.day_short)}
                className={`w-full min-h-[72px] px-4 py-3 flex items-center justify-between gap-3 text-left transition-colors duration-100 hover:bg-surface-high/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-accent ${
                  isToday ? "bg-surface-high/40" : ""
                }`}
              >
                {/* Left Day & Date Block */}
                <div className="w-12 shrink-0 flex flex-col">
                  <span
                    className={`font-metric text-[13px] font-semibold ${
                      isToday ? "text-accent" : "text-on-surface"
                    }`}
                  >
                    {day.day_short}
                  </span>
                  {dayDateISO && (
                    <span className="font-metric text-[11px] text-on-surface-muted tabular-nums">
                      {formatMonthDay(dayDateISO)}
                    </span>
                  )}
                </div>

                {/* Middle Workout Info */}
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <span
                      className={`font-title text-[15px] font-semibold truncate ${
                        day.is_rest ? "text-on-surface-muted" : "text-on-surface"
                      }`}
                    >
                      {day.session_title}
                    </span>
                    {isToday && (
                      <span className="font-label text-[11px] font-semibold text-accent shrink-0">
                        · Today
                      </span>
                    )}
                    {isActiveForDay && !isCompleted && (
                      <span className="font-label text-[11px] font-semibold text-on-accent-muted shrink-0">
                        · In progress
                      </span>
                    )}
                  </div>
                  <p className="font-body text-[13px] text-on-surface-muted truncate mt-0.5">
                    {hasExercises
                      ? `${day.duration_min} min · ${day.exercises.length} exercises · ${day.focus}`
                      : dayEvents.length > 0
                      ? `${day.focus} · ${dayEvents[0].note}`
                      : day.focus}
                  </p>
                </div>

                {/* Right Status / Completion Tick + Chevron */}
                <div className="flex items-center gap-2 shrink-0">
                  {isCompleted ? (
                    <span
                      className="inline-flex items-center justify-center w-6 h-6 rounded-full bg-accent text-on-accent"
                      title="Workout completed"
                    >
                      <Icon name="check" className="text-[15px] font-bold" />
                    </span>
                  ) : dayEvents.length > 0 ? (
                    <span className="w-2 h-2 rounded-full bg-info" title={dayEvents[0].note} />
                  ) : null}
                  <Icon name="chevron_right" className="text-[20px] text-on-surface-muted" />
                </div>
              </button>
            );
          })}
        </section>

        {/* Quiet Coach Periodization Note */}
        {weekly.periodization_insight && (
          <section className="rounded-[16px] bg-surface-low border border-outline-subtle p-4 flex items-start gap-2.5">
            <Icon name="insights" className="text-[18px] text-accent mt-0.5 shrink-0" />
            <div className="min-w-0">
              <p className="font-label text-[12px] font-semibold text-on-surface">
                Coach Plan Note
              </p>
              <p className="font-body text-[13px] leading-[18px] text-on-surface-muted mt-0.5 text-pretty">
                {weekly.periodization_insight}
              </p>
            </div>
          </section>
        )}
      </main>

      {/* Floating Modify with Coach Bar (Weekly Schedule Context) */}
      <div className="fixed bottom-[72px] inset-x-0 z-20 pointer-events-none px-4">
        <div className="max-w-3xl mx-auto flex justify-center sm:justify-end">
          <button
            type="button"
            onClick={() =>
              onModifyWithCoach({
                id: `ctx-week-${weekly.id}-${Date.now()}`,
                kind: "weekly",
                label: weekly.title || "Weekly Training Schedule",
                weeklySummary: {
                  title: weekly.title,
                  totalWorkouts: weekly.total_workouts,
                  days: weekly.days.map((d) => ({
                    day_short: d.day_short,
                    day_name: d.day_name,
                    is_rest: d.is_rest,
                    session_title: d.session_title,
                    focus: d.focus,
                    duration_min: d.duration_min,
                  })),
                },
              })
            }
            aria-label={`Modify ${weekly.title} with Coach`}
            className="pointer-events-auto inline-flex items-center gap-2 min-h-[44px] pl-2 pr-4 py-1.5 rounded-full bg-surface-high/95 backdrop-blur-md border border-accent/55 text-on-surface shadow-[0_8px_24px_rgba(0,0,0,0.5)] hover:bg-surface-highest hover:border-accent active:scale-[0.98] transition-all duration-100"
          >
            <span className="inline-flex items-center justify-center w-7 h-7 rounded-full bg-accent text-on-accent shrink-0">
              <Icon name="tune" className="text-[16px]" />
            </span>
            <span className="font-label text-[13px] font-semibold text-on-surface whitespace-nowrap">
              Modify with Coach
            </span>
            <span className="font-label text-[11px] text-on-surface-muted truncate max-w-[140px]">
              · Week Plan
            </span>
          </button>
        </div>
      </div>
    </div>
  );
};
