import React from "react";
import { Icon } from "./Icon";
import { TrainingCalendar } from "./TrainingCalendar";
import type {
  ActiveWorkout,
  TemporaryContextItem,
  WorkoutHistoryEntry,
} from "../types";

interface CalendarModalProps {
  open: boolean;
  onClose: () => void;
  workoutHistory: WorkoutHistoryEntry[];
  activeWorkout: ActiveWorkout | null;
  activeTempContext: TemporaryContextItem[];
  onOpenActiveWorkout: () => void;
}

export const CalendarModal: React.FC<CalendarModalProps> = ({
  open,
  onClose,
  workoutHistory,
  activeWorkout,
  activeTempContext,
  onOpenActiveWorkout,
}) => {
  if (!open) return null;

  return (
    <>
      <div
        className="fixed inset-0 z-40 bg-surface-lowest/80"
        onClick={onClose}
        aria-hidden="true"
      />
      <section
        role="dialog"
        aria-modal="true"
        aria-label="Training Calendar and Streak"
        className="fixed inset-x-0 bottom-0 md:inset-0 md:m-auto md:max-w-lg md:h-fit max-h-[90vh] z-50 rounded-t-[20px] md:rounded-[20px] bg-surface-low border-t md:border border-outline-subtle flex flex-col overflow-hidden"
      >
        <div className="px-4 pt-3 pb-2 border-b border-outline-subtle flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2">
            <Icon name="calendar_month" className="text-[20px] text-accent" />
            <h2 className="font-headline text-[18px] font-semibold text-on-surface">
              Workout Calendar &amp; Streak
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close calendar"
            className="inline-flex items-center justify-center w-10 h-10 rounded-full bg-surface-card border border-outline-subtle text-on-surface hover:bg-surface-high transition-colors"
          >
            <Icon name="close" className="text-[20px]" />
          </button>
        </div>

        <div className="p-4 overflow-y-auto">
          <TrainingCalendar
            workoutHistory={workoutHistory}
            activeWorkout={activeWorkout}
            activeTempContext={activeTempContext}
            onOpenActiveWorkout={() => {
              onClose();
              onOpenActiveWorkout();
            }}
          />
        </div>
      </section>
    </>
  );
};
