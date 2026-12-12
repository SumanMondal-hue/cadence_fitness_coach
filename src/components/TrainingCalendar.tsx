import React, { useMemo, useState } from "react";
import { Icon } from "./Icon";
import { formatHeaderDate, getTodayISO } from "../storage";
import {
  buildMonthGrid,
  calculateWorkoutStreaks,
  formatMonthYearTitle,
  parseISODate,
} from "../utils/calendar";
import type {
  ActiveWorkout,
  TemporaryContextItem,
  WorkoutHistoryEntry,
} from "../types";

interface TrainingCalendarProps {
  workoutHistory: WorkoutHistoryEntry[];
  activeWorkout?: ActiveWorkout | null;
  activeTempContext?: TemporaryContextItem[];
  onOpenActiveWorkout?: () => void;
  compact?: boolean;
}

const WEEKDAY_LABELS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"] as const;

export const TrainingCalendar: React.FC<TrainingCalendarProps> = ({
  workoutHistory,
  activeWorkout = null,
  activeTempContext = [],
  onOpenActiveWorkout,
}) => {
  const todayISO = getTodayISO();
  const todayParts = parseISODate(todayISO) ?? {
    year: new Date().getFullYear(),
    monthIndex: new Date().getMonth(),
    day: new Date().getDate(),
  };

  const [viewYear, setViewYear] = useState<number>(todayParts.year);
  const [viewMonth, setViewMonth] = useState<number>(todayParts.monthIndex);
  const [selectedDate, setSelectedDate] = useState<string>(todayISO);

  const streaks = useMemo(
    () => calculateWorkoutStreaks(workoutHistory, todayISO),
    [workoutHistory, todayISO]
  );

  const workoutsByDate = useMemo(() => {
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

  const monthCells = useMemo(
    () => buildMonthGrid(viewYear, viewMonth),
    [viewYear, viewMonth]
  );

  const isViewingCurrentMonth =
    viewYear === todayParts.year && viewMonth === todayParts.monthIndex;

  const handlePrevMonth = () => {
    if (viewMonth === 0) {
      setViewYear((y) => y - 1);
      setViewMonth(11);
    } else {
      setViewMonth((m) => m - 1);
    }
  };

  const handleNextMonth = () => {
    if (viewMonth === 11) {
      setViewYear((y) => y + 1);
      setViewMonth(0);
    } else {
      setViewMonth((m) => m + 1);
    }
  };

  const handleJumpToday = () => {
    setViewYear(todayParts.year);
    setViewMonth(todayParts.monthIndex);
    setSelectedDate(todayISO);
  };

  const selectedWorkouts = workoutsByDate.get(selectedDate) ?? [];
  const selectedEvents = eventsByDate.get(selectedDate) ?? [];
  const selectedIsToday = selectedDate === todayISO;
  const selectedIsCompleted = selectedWorkouts.length > 0;

  return (
    <article
      aria-label="Training Calendar and Streak"
      className="w-full rounded-[16px] bg-surface-card border border-outline-subtle p-4 flex flex-col gap-4"
    >
      {/* Streak & Consistency Summary */}
      <header className="flex flex-col gap-3">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h3 className="font-headline text-[20px] leading-[26px] font-semibold text-on-surface text-balance">
              Training Calendar
            </h3>
            <p className="font-body text-[13px] text-on-surface-muted mt-0.5">
              {streaks.completedToday
                ? "Today is ticked off. Your streak is live."
                : streaks.currentStreak > 0
                ? "Finish today’s workout to keep your streak going."
                : "Finish a workout to tick today and start a streak."}
            </p>
          </div>

          <div className="flex items-center gap-1.5 shrink-0 pt-0.5">
            <Icon
              name="local_fire_department"
              filled={streaks.currentStreak > 0}
              className={`text-[22px] ${
                streaks.currentStreak > 0 ? "text-accent" : "text-on-surface-muted"
              }`}
            />
            <span className="font-metric text-[22px] leading-none font-bold text-on-surface tabular-nums">
              {streaks.currentStreak}
            </span>
          </div>
        </div>

        {/* Clean Unboxed Metric Row */}
        <div className="grid grid-cols-3 gap-2 pt-2.5 border-t border-outline-subtle">
          <div className="min-w-0">
            <p className="font-label text-[12px] text-on-surface-muted truncate">
              Current Streak
            </p>
            <p className="font-metric text-[15px] font-semibold text-accent tabular-nums mt-0.5">
              {streaks.currentStreak} {streaks.currentStreak === 1 ? "day" : "days"}
            </p>
          </div>
          <div className="min-w-0">
            <p className="font-label text-[12px] text-on-surface-muted truncate">
              Best Streak
            </p>
            <p className="font-metric text-[15px] font-semibold text-on-surface tabular-nums mt-0.5">
              {streaks.bestStreak} {streaks.bestStreak === 1 ? "day" : "days"}
            </p>
          </div>
          <div className="min-w-0">
            <p className="font-label text-[12px] text-on-surface-muted truncate">
              This Month
            </p>
            <p className="font-metric text-[15px] font-semibold text-on-surface tabular-nums mt-0.5">
              {streaks.thisMonthWorkouts}{" "}
              {streaks.thisMonthWorkouts === 1 ? "session" : "sessions"}
            </p>
          </div>
        </div>
      </header>

      {/* Month Controls */}
      <div className="flex items-center justify-between gap-2 pt-1 border-t border-outline-subtle">
        <button
          type="button"
          onClick={handlePrevMonth}
          aria-label="Previous month"
          className="inline-flex items-center justify-center w-11 h-11 rounded-full bg-surface-low border border-outline-subtle text-on-surface hover:bg-surface-high transition-colors"
        >
          <Icon name="chevron_left" className="text-[20px]" />
        </button>

        <div className="flex items-center gap-2 min-w-0">
          <h4 className="font-title text-[15px] font-semibold text-on-surface truncate">
            {formatMonthYearTitle(viewYear, viewMonth)}
          </h4>
          {!isViewingCurrentMonth && (
            <button
              type="button"
              onClick={handleJumpToday}
              className="min-h-[30px] px-2.5 py-0.5 rounded-full bg-surface-high border border-outline-subtle font-label text-[12px] font-medium text-accent hover:bg-surface-highest transition-colors whitespace-nowrap"
            >
              Today
            </button>
          )}
        </div>

        <button
          type="button"
          onClick={handleNextMonth}
          aria-label="Next month"
          className="inline-flex items-center justify-center w-11 h-11 rounded-full bg-surface-low border border-outline-subtle text-on-surface hover:bg-surface-high transition-colors"
        >
          <Icon name="chevron_right" className="text-[20px]" />
        </button>
      </div>

      {/* Weekday Headers + Month Grid */}
      <div className="flex flex-col gap-1">
        <div className="grid grid-cols-7 gap-1 text-center pb-1">
          {WEEKDAY_LABELS.map((wd) => (
            <span
              key={wd}
              className="font-label text-[11px] font-medium text-on-surface-muted"
            >
              {wd}
            </span>
          ))}
        </div>

        <div className="grid grid-cols-7 gap-1" role="grid" aria-label="Monthly workouts">
          {monthCells.map((cell) => {
            const dayWorkouts = workoutsByDate.get(cell.iso) ?? [];
            const dayEvents = eventsByDate.get(cell.iso) ?? [];
            const isCompleted = dayWorkouts.length > 0;
            const isToday = cell.iso === todayISO;
            const isSelected = cell.iso === selectedDate;

            return (
              <button
                key={cell.iso}
                type="button"
                onClick={() => {
                  setSelectedDate(cell.iso);
                  if (!cell.inCurrentMonth) {
                    const parsed = parseISODate(cell.iso);
                    if (parsed) {
                      setViewYear(parsed.year);
                      setViewMonth(parsed.monthIndex);
                    }
                  }
                }}
                aria-label={`${formatHeaderDate(cell.iso)}${
                  isCompleted
                    ? `, ${dayWorkouts.length} completed workout${
                        dayWorkouts.length > 1 ? "s" : ""
                      }`
                    : ""
                }${dayEvents.length > 0 ? `, ${dayEvents[0].note}` : ""}`}
                aria-pressed={isSelected}
                className={`relative min-h-[46px] rounded-[10px] border flex flex-col items-center justify-center gap-0.5 transition-colors duration-100 ${
                  isSelected
                    ? "bg-surface-highest border-accent text-on-surface"
                    : isCompleted
                    ? "bg-accent-muted/45 border-accent/50 text-on-surface hover:bg-accent-muted/70"
                    : isToday
                    ? "bg-surface-high border-accent text-on-surface"
                    : cell.inCurrentMonth
                    ? "bg-surface-low border-outline-subtle/70 text-on-surface hover:bg-surface-high"
                    : "bg-surface-lowest/50 border-transparent text-on-surface-muted/45 hover:bg-surface-low"
                }`}
              >
                <span
                  className={`font-metric text-[12px] leading-none tabular-nums ${
                    isToday
                      ? "font-bold text-accent"
                      : cell.inCurrentMonth
                      ? "font-medium"
                      : "font-normal"
                  }`}
                >
                  {cell.day}
                </span>

                {/* Tick mark when workout finished on this day, or event indicator */}
                <span className="h-4 flex items-center justify-center">
                  {isCompleted ? (
                    <span
                      className="inline-flex items-center justify-center w-4 h-4 rounded-full bg-accent text-on-accent"
                      title="Workout completed"
                    >
                      <Icon name="check" className="text-[12px] font-bold" />
                    </span>
                  ) : dayEvents.length > 0 ? (
                    <span
                      className="w-1.5 h-1.5 rounded-full bg-info"
                      title={dayEvents.map((e) => e.note).join(", ")}
                    />
                  ) : isToday ? (
                    <span className="w-1.5 h-1.5 rounded-full bg-accent/60" />
                  ) : null}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Legend */}
      <div className="flex items-center gap-4 text-[12px] font-label text-on-surface-muted">
        <span className="inline-flex items-center gap-1.5">
          <span className="inline-flex items-center justify-center w-3.5 h-3.5 rounded-full bg-accent text-on-accent">
            <Icon name="check" className="text-[10px] font-bold" />
          </span>
          <span>Workout finished</span>
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="w-2 h-2 rounded-full bg-info" />
          <span>Event</span>
        </span>
      </div>

      {/* Selected Day Detail */}
      <div className="pt-3 border-t border-outline-subtle flex flex-col gap-2.5">
        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0">
            <p className="font-title text-[14px] font-semibold text-on-surface">
              {formatHeaderDate(selectedDate)}
              {selectedIsToday ? " · Today" : ""}
            </p>
          </div>
          <span
            className={`font-label text-[12px] font-medium ${
              selectedIsCompleted ? "text-accent" : "text-on-surface-muted"
            }`}
          >
            {selectedIsCompleted
              ? `${selectedWorkouts.length} Finished ✓`
              : selectedEvents.length > 0
              ? "Scheduled Event"
              : "No workout logged"}
          </span>
        </div>

        {selectedWorkouts.length > 0 ? (
          <div className="flex flex-col gap-2">
            {selectedWorkouts.map((w) => (
              <div
                key={w.id}
                className="rounded-[12px] bg-surface-low border border-outline-subtle p-3 flex flex-col gap-1.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <Icon name="check_circle" filled className="text-[18px] text-accent shrink-0" />
                    <span className="font-title text-[14px] font-semibold text-on-surface truncate">
                      {w.title}
                    </span>
                  </div>
                  <span className="font-metric text-[12px] text-on-surface-muted tabular-nums shrink-0">
                    {w.duration_min} min
                  </span>
                </div>
                {w.exercises.length > 0 && (
                  <p className="font-metric text-[12px] text-on-surface-muted tabular-nums">
                    {w.exercises
                      .map(
                        (ex) =>
                          `${ex.name} ${ex.sets_completed}/${ex.total_sets}${
                            Number(ex.top_weight) > 0 ? ` @ ${ex.top_weight} ${w.unit}` : ""
                          }`
                      )
                      .join(" · ")}
                  </p>
                )}
                {w.reflection && (
                  <p className="font-body text-[13px] text-on-surface text-pretty">
                    “{w.reflection}”
                  </p>
                )}
              </div>
            ))}
          </div>
        ) : (
          <p className="font-body text-[13px] text-on-surface-muted">
            {selectedIsToday
              ? activeWorkout
                ? `"${activeWorkout.title}" is locked and ready — finish it to tick today and extend your streak.`
                : "Lock in a workout from Coach and finish it to tick today on your calendar."
              : "No completed workout recorded on this date."}
          </p>
        )}

        {selectedEvents.length > 0 && (
          <div className="flex flex-col gap-1.5">
            {selectedEvents.map((ev) => (
              <div
                key={ev.id}
                className="rounded-[10px] bg-info-container/40 border border-outline-subtle px-3 py-2 flex items-center gap-2"
              >
                <Icon name="event" className="text-[16px] text-info shrink-0" />
                <span className="font-body text-[13px] text-on-info-container">
                  {ev.note}
                </span>
              </div>
            ))}
          </div>
        )}

        {selectedIsToday && !selectedIsCompleted && activeWorkout && onOpenActiveWorkout && (
          <button
            type="button"
            onClick={onOpenActiveWorkout}
            className="w-full inline-flex items-center justify-center gap-2 min-h-[44px] px-4 py-2 rounded-full bg-accent text-on-accent font-label text-[13px] font-semibold hover:bg-on-accent-muted transition-colors"
          >
            <Icon name="play_arrow" filled className="text-[18px]" />
            <span>Open Today’s Workout</span>
          </button>
        )}
      </div>
    </article>
  );
};
