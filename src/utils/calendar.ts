import type { WorkoutHistoryEntry } from "../types";

export interface WorkoutStreakStats {
  currentStreak: number;
  bestStreak: number;
  completedDaysCount: number;
  thisMonthWorkouts: number;
  completedToday: boolean;
}

export function formatISODateParts(year: number, monthIndex: number, day: number): string {
  const dt = new Date(year, monthIndex, day);
  const y = dt.getFullYear();
  const m = String(dt.getMonth() + 1).padStart(2, "0");
  const d = String(dt.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function parseISODate(iso: string): { year: number; monthIndex: number; day: number } | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  if (!match) return null;
  const year = Number(match[1]);
  const monthIndex = Number(match[2]) - 1;
  const day = Number(match[3]);
  if (monthIndex < 0 || monthIndex > 11 || day < 1 || day > 31) return null;
  return { year, monthIndex, day };
}

export function shiftISODate(iso: string, deltaDays: number): string {
  const parsed = parseISODate(iso);
  if (!parsed) return iso;
  return formatISODateParts(parsed.year, parsed.monthIndex, parsed.day + deltaDays);
}

export function calculateWorkoutStreaks(
  history: WorkoutHistoryEntry[],
  todayISO: string
): WorkoutStreakStats {
  const completedDates = new Set<string>();
  for (const entry of history) {
    if (entry.date && parseISODate(entry.date)) {
      completedDates.add(entry.date);
    }
  }

  const completedToday = completedDates.has(todayISO);
  const yesterdayISO = shiftISODate(todayISO, -1);

  let currentStreak = 0;
  let cursor: string | null = completedToday
    ? todayISO
    : completedDates.has(yesterdayISO)
    ? yesterdayISO
    : null;

  while (cursor && completedDates.has(cursor)) {
    currentStreak += 1;
    cursor = shiftISODate(cursor, -1);
  }

  // Compute longest consecutive-day streak across all logged dates
  const sortedDates = Array.from(completedDates).sort();
  let bestStreak = 0;
  let run = 0;
  let prevDate: string | null = null;
  for (const d of sortedDates) {
    if (prevDate && shiftISODate(prevDate, 1) === d) {
      run += 1;
    } else {
      run = 1;
    }
    if (run > bestStreak) {
      bestStreak = run;
    }
    prevDate = d;
  }

  const monthPrefix = todayISO.slice(0, 7);
  const thisMonthWorkouts = history.filter((h) => h.date?.startsWith(monthPrefix)).length;

  return {
    currentStreak,
    bestStreak,
    completedDaysCount: completedDates.size,
    thisMonthWorkouts,
    completedToday,
  };
}

export interface CalendarCell {
  iso: string;
  day: number;
  inCurrentMonth: boolean;
}

export function buildMonthGrid(year: number, monthIndex: number): CalendarCell[] {
  const firstDayOfWeek = new Date(year, monthIndex, 1).getDay(); // 0=Sun..6=Sat
  const daysInMonth = new Date(year, monthIndex + 1, 0).getDate();
  const totalCells = Math.ceil((firstDayOfWeek + daysInMonth) / 7) * 7;

  const cells: CalendarCell[] = [];
  for (let i = 0; i < totalCells; i++) {
    const dayOffset = i - firstDayOfWeek + 1;
    const dt = new Date(year, monthIndex, dayOffset);
    const iso = formatISODateParts(dt.getFullYear(), dt.getMonth(), dt.getDate());
    cells.push({
      iso,
      day: dt.getDate(),
      inCurrentMonth: dt.getMonth() === monthIndex && dt.getFullYear() === year,
    });
  }
  return cells;
}

export function formatMonthYearTitle(year: number, monthIndex: number): string {
  const dt = new Date(year, monthIndex, 1);
  return dt.toLocaleDateString("en-US", {
    month: "long",
    year: "numeric",
  });
}

const MON_TO_SUN_SHORTS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"] as const;

export function getCurrentWeekDateMap(todayISO: string): Record<string, string> {
  const parsed = parseISODate(todayISO);
  if (!parsed) return {};
  const dt = new Date(parsed.year, parsed.monthIndex, parsed.day);
  const offsetFromMonday = (dt.getDay() + 6) % 7; // Mon=0 .. Sun=6
  const mondayISO = shiftISODate(todayISO, -offsetFromMonday);

  const map: Record<string, string> = {};
  MON_TO_SUN_SHORTS.forEach((short, idx) => {
    map[short] = shiftISODate(mondayISO, idx);
  });
  return map;
}

