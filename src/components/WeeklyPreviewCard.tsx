import React, { useState } from "react";
import { Icon } from "./Icon";
import { dayToProposal } from "../storage";
import type { WeeklyPreview, WeeklyScheduleDay, WorkoutProposal } from "../types";

interface WeeklyPreviewCardProps {
  weekly: WeeklyPreview;
  onLockProposal: (proposal: WorkoutProposal) => void;
  onViewDayAsToday: (day: WeeklyScheduleDay) => void;
}

const DIST_COLORS = [
  "bg-accent",
  "bg-info",
  "bg-on-accent-muted",
  "bg-on-surface-muted",
];

export const WeeklyPreviewCard: React.FC<WeeklyPreviewCardProps> = ({
  weekly,
  onLockProposal,
  onViewDayAsToday,
}) => {
  const defaultExpanded =
    weekly.days.find((d) => d.is_today && !d.is_rest)?.day_short ||
    weekly.days.find((d) => d.day_short === "Mon" && !d.is_rest)?.day_short ||
    weekly.days[0]?.day_short ||
    "Mon";

  const [expandedDay, setExpandedDay] = useState<string | null>(defaultExpanded);

  const primaryLaunchDay =
    weekly.days.find((d) => d.is_today && !d.is_rest && d.exercises.length > 0) ||
    weekly.days.find((d) => !d.is_rest && d.exercises.length > 0) ||
    weekly.days[0];

  const handleToggleDay = (dayShort: string) => {
    setExpandedDay((prev) => (prev === dayShort ? null : dayShort));
  };

  return (
    <article className="w-full rounded-[16px] bg-surface-card border border-outline-subtle p-4 flex flex-col gap-4">
      {/* Header */}
      <header className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <h3 className="font-headline text-[20px] leading-[26px] font-semibold text-on-surface text-balance">
            {weekly.title}
          </h3>
          <p className="font-metric text-[12px] text-on-surface-muted mt-1 tabular-nums">
            {weekly.total_workouts} workouts · {weekly.estimated_volume_label}
          </p>
        </div>
        <span className="inline-flex items-center px-2.5 py-1 rounded-full bg-info-container text-on-info-container font-label text-[12px] font-medium whitespace-nowrap shrink-0">
          Weekly Preview
        </span>
      </header>

      {/* Muscle Group Distribution */}
      {weekly.muscle_distribution.length > 0 && (
        <div className="flex flex-col gap-2">
          <div className="flex items-center justify-between">
            <span className="font-label text-[12px] font-medium text-on-surface-muted">
              Muscle Group Distribution
            </span>
            <span className="font-metric text-[12px] text-on-surface-muted tabular-nums">
              {weekly.estimated_weekly_sets} sets total
            </span>
          </div>

          {/* Segmented proportional bar */}
          <div className="h-2 w-full rounded-full bg-surface-low overflow-hidden flex gap-0.5">
            {weekly.muscle_distribution.map((item, idx) => (
              <div
                key={item.group}
                className={`h-full ${DIST_COLORS[idx % DIST_COLORS.length]} first:rounded-l-full last:rounded-r-full`}
                style={{ width: `${Math.max(4, item.percentage)}%` }}
                title={`${item.group}: ${item.sets} sets (${item.percentage}%)`}
              />
            ))}
          </div>

          <div className="grid grid-cols-2 gap-x-3 gap-y-1.5 pt-0.5">
            {weekly.muscle_distribution.map((item, idx) => (
              <div key={item.group} className="flex items-center justify-between gap-1.5 min-w-0">
                <div className="flex items-center gap-1.5 min-w-0">
                  <span
                    className={`w-2 h-2 rounded-full shrink-0 ${DIST_COLORS[idx % DIST_COLORS.length]}`}
                  />
                  <span className="font-body text-[12px] text-on-surface truncate">
                    {item.group}
                  </span>
                </div>
                <span className="font-metric text-[12px] text-on-surface-muted tabular-nums shrink-0">
                  {item.sets}s · {item.percentage}%
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Coach Periodization Insight */}
      <div className="rounded-[12px] bg-surface-low border border-outline-subtle p-3 flex items-start gap-2.5">
        <Icon name="insights" className="text-[18px] text-accent mt-0.5 shrink-0" />
        <div className="min-w-0">
          <p className="font-label text-[12px] font-semibold text-on-surface">
            Coach Periodization Insight
          </p>
          <p className="font-body text-[13px] leading-[18px] text-on-surface-muted mt-0.5 text-pretty">
            {weekly.periodization_insight}
          </p>
        </div>
      </div>

      {/* Interactive 7-Day Schedule */}
      <div className="flex flex-col gap-2">
        <div className="flex items-center justify-between">
          <span className="font-label text-[12px] font-medium text-on-surface-muted">
            7-Day Schedule
          </span>
          <span className="font-label text-[11px] text-on-surface-muted">
            Tap a day for movement breakdown
          </span>
        </div>

        {/* Compact 7-day quick strip */}
        <div className="grid grid-cols-7 gap-1">
          {weekly.days.map((day) => {
            const isSelected = expandedDay === day.day_short;
            return (
              <button
                key={day.day_short}
                type="button"
                onClick={() => handleToggleDay(day.day_short)}
                className={`min-h-[44px] py-1.5 px-1 rounded-[10px] border flex flex-col items-center justify-center gap-0.5 transition-colors duration-100 ${
                  isSelected
                    ? "bg-accent-muted border-accent text-on-accent-muted"
                    : day.is_today
                    ? "bg-surface-high border-outline text-on-surface"
                    : "bg-surface-low border-outline-subtle text-on-surface-muted hover:text-on-surface"
                }`}
              >
                <span className="font-metric text-[11px] font-semibold">
                  {day.day_short}
                </span>
                <span
                  className={`w-1.5 h-1.5 rounded-full ${
                    day.is_rest
                      ? "bg-outline"
                      : isSelected || day.is_today
                      ? "bg-accent"
                      : "bg-info"
                  }`}
                />
              </button>
            );
          })}
        </div>

        {/* Expandable 7-Day List */}
        <div className="divide-y divide-outline-subtle border-y border-outline-subtle">
          {weekly.days.map((day) => {
            const isExpanded = expandedDay === day.day_short;
            const hasExercises = !day.is_rest && day.exercises.length > 0;
            const isMondayOrToday = day.day_short === "Mon" || day.is_today;

            return (
              <div key={day.day_short} className="py-2">
                <button
                  type="button"
                  onClick={() => handleToggleDay(day.day_short)}
                  aria-expanded={isExpanded}
                  className="w-full flex items-center justify-between gap-2 text-left py-1 rounded-[8px] hover:bg-surface-high/40 px-1 transition-colors"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span
                      className={`w-9 font-metric text-[12px] font-semibold shrink-0 ${
                        day.is_today ? "text-accent" : "text-on-surface-muted"
                      }`}
                    >
                      {day.day_short}
                    </span>
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="font-title text-[14px] font-semibold text-on-surface truncate">
                          {day.session_title}
                        </span>
                        {day.is_today && (
                          <span className="px-1.5 py-0.5 rounded-full bg-accent-muted text-on-accent-muted font-label text-[10px] font-semibold">
                            Today
                          </span>
                        )}
                      </div>
                      <p className="font-body text-[12px] text-on-surface-muted truncate">
                        {day.focus}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <span className="font-metric text-[12px] text-on-surface-muted tabular-nums">
                      {day.duration_min > 0 ? `${day.duration_min}m` : "Rest"}
                    </span>
                    <Icon
                      name={isExpanded ? "expand_less" : "expand_more"}
                      className="text-[18px] text-on-surface-muted"
                    />
                  </div>
                </button>

                {isExpanded && (
                  <div className="mt-2 ml-1 mr-1 rounded-[12px] bg-surface-low border border-outline-subtle p-3 flex flex-col gap-2.5">
                    {hasExercises ? (
                      <>
                        <ul className="divide-y divide-outline-subtle">
                          {day.exercises.map((ex, i) => (
                            <li
                              key={`${ex.name}-${i}`}
                              className="py-1.5 first:pt-0 last:pb-0 flex items-start justify-between gap-2"
                            >
                              <div className="min-w-0">
                                <p className="font-body text-[13px] font-medium text-on-surface">
                                  {ex.name}
                                </p>
                                <p className="font-body text-[12px] text-on-surface-muted">
                                  {ex.cue}
                                </p>
                              </div>
                              <span className="font-metric text-[12px] text-on-surface-muted tabular-nums shrink-0">
                                {ex.sets} × {ex.reps}
                              </span>
                            </li>
                          ))}
                        </ul>

                        <div className="flex items-center gap-2 pt-1 flex-wrap">
                          {isMondayOrToday && (
                            <button
                              type="button"
                              onClick={() => onViewDayAsToday(day)}
                              className="flex-1 inline-flex items-center justify-center gap-1.5 min-h-[38px] px-3 py-1.5 rounded-full bg-surface-high border border-outline text-on-surface font-label text-[12px] font-semibold hover:bg-surface-highest transition-colors"
                            >
                              <Icon name="visibility" className="text-[15px] text-accent" />
                              <span>View Today’s Breakdown</span>
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => onLockProposal(dayToProposal(day))}
                            className="flex-1 inline-flex items-center justify-center gap-1.5 min-h-[38px] px-3 py-1.5 rounded-full bg-accent-muted border border-accent text-on-accent-muted font-label text-[12px] font-semibold hover:bg-accent/20 transition-colors"
                          >
                            <Icon name="lock" className="text-[15px]" />
                            <span>Lock {day.day_short}</span>
                          </button>
                        </div>
                      </>
                    ) : (
                      <p className="font-body text-[13px] text-on-surface-muted">
                        Recovery focus: {day.focus}. Keep steps easy and prioritize sleep.
                      </p>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Primary Launch CTA */}
      {primaryLaunchDay && primaryLaunchDay.exercises.length > 0 && (
        <footer>
          <button
            type="button"
            onClick={() => onLockProposal(dayToProposal(primaryLaunchDay))}
            className="w-full inline-flex items-center justify-center gap-2 min-h-[48px] px-6 py-3 rounded-full bg-accent text-on-accent font-label text-[14px] font-semibold hover:bg-on-accent-muted active:scale-[0.98] transition-all duration-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
          >
            <Icon name="play_arrow" filled className="text-[20px]" />
            <span>Launch {primaryLaunchDay.day_short}’s Workout</span>
          </button>
        </footer>
      )}
    </article>
  );
};
