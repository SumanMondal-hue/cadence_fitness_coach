import React, { useRef, useState } from "react";
import {
  Bell,
  Download,
  Dumbbell,
  Palette,
  Plus,
  RotateCcw,
  Sparkles,
  Trash2,
  Upload,
  Video,
  X,
} from "lucide-react";
import { formatMonthDay, getTodayISO } from "../storage";
import { ACCENT_PALETTES } from "../utils/theme";
import { playRestCompleteAlert } from "../utils/restAlert";
import type {
  AccentColor,
  CoachTone,
  DistanceUnit,
  PermanentProfile,
  Settings,
  TemporaryContextItem,
  ThemeMode,
  TrainingGoal,
  WeightUnit,
  WorkoutHistoryEntry,
} from "../types";

interface SettingsViewProps {
  settings: Settings;
  onUpdateSettings: (patch: Partial<Settings>) => void;
  onSetWeightUnit: (unit: WeightUnit) => void;
  permanentProfile: PermanentProfile;
  onUpdatePermanentProfile: (next: PermanentProfile) => void;
  activeTempContext: TemporaryContextItem[];
  onUpdateTempExpiry: (id: string, expiresAt: string) => void;
  onDeleteTempContext: (id: string) => void;
  workoutHistory: WorkoutHistoryEntry[];
  onExportJson: () => void;
  onImportJson: (raw: string) => { ok: boolean; message: string };
  onExportCsv: () => void;
  onResetSampleData: () => void;
  onClearAllData: () => void;
}

const REST_OPTIONS = [30, 60, 90, 120, 180] as const;
const DURATION_OPTIONS = [30, 45, 60, 75] as const;
const TONE_OPTIONS: CoachTone[] = ["Supportive", "Direct", "Analytical"];
const GOAL_OPTIONS: TrainingGoal[] = [
  "Hypertrophy",
  "Strength",
  "Athletic",
  "General Fitness",
];
const ACCENT_ORDER: AccentColor[] = ["lime", "coral", "cyan", "violet"];

interface ToggleRowProps {
  label: string;
  description?: string;
  checked: boolean;
  onChange: (next: boolean) => void;
}

const ToggleRow: React.FC<ToggleRowProps> = ({
  label,
  description,
  checked,
  onChange,
}) => (
  <div className="flex items-center justify-between gap-3 py-3">
    <div className="min-w-0">
      <p className="font-title text-[14px] font-medium text-on-surface">{label}</p>
      {description && (
        <p className="font-body text-[12px] text-on-surface-muted mt-0.5">{description}</p>
      )}
    </div>
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={() => onChange(!checked)}
      className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full border transition-colors cursor-pointer ${
        checked
          ? "bg-accent border-accent"
          : "bg-surface-high border-outline-subtle"
      }`}
    >
      <span
        className={`inline-block h-5 w-5 rounded-full bg-surface-lowest shadow transition-transform ${
          checked ? "translate-x-6" : "translate-x-0.5"
        }`}
      />
    </button>
  </div>
);

export const SettingsView: React.FC<SettingsViewProps> = ({
  settings,
  onUpdateSettings,
  onSetWeightUnit,
  permanentProfile,
  onUpdatePermanentProfile,
  activeTempContext,
  onUpdateTempExpiry,
  onDeleteTempContext,
  workoutHistory,
  onExportJson,
  onImportJson,
  onExportCsv,
  onResetSampleData,
  onClearAllData,
}) => {
  const fileRef = useRef<HTMLInputElement>(null);
  const [newGoal, setNewGoal] = useState("");
  const [newInjury, setNewInjury] = useState("");
  const [newEquip, setNewEquip] = useState("");
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [confirmAction, setConfirmAction] = useState<"reset" | "clear" | null>(null);

  const showToast = (msg: string) => {
    setStatusMessage(msg);
    window.setTimeout(() => setStatusMessage(null), 3200);
  };

  const addChip = (
    field: keyof PermanentProfile,
    value: string,
    clear: () => void
  ) => {
    const trimmed = value.trim();
    if (!trimmed) return;
    onUpdatePermanentProfile({
      ...permanentProfile,
      [field]: [...permanentProfile[field], trimmed],
    });
    clear();
  };

  const removeChip = (field: keyof PermanentProfile, idx: number) => {
    onUpdatePermanentProfile({
      ...permanentProfile,
      [field]: permanentProfile[field].filter((_, i) => i !== idx),
    });
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    try {
      const text = await file.text();
      const result = onImportJson(text);
      showToast(result.message);
    } catch {
      showToast("Could not read the selected backup file.");
    }
  };

  const activeAccent = settings.accent_color || "lime";
  const activeTheme: ThemeMode = settings.theme || "dark";

  return (
    <div className="flex flex-col min-h-screen bg-surface">
      <header className="sticky top-0 z-30 bg-surface-low border-b border-outline-subtle">
        <div className="max-w-3xl mx-auto px-4 py-3 flex items-center justify-between gap-2">
          <div>
            <h1 className="font-headline text-[20px] sm:text-[22px] leading-[26px] font-semibold text-on-surface">
              Settings
            </h1>
            <p className="font-label text-[12px] text-on-surface-muted mt-0.5">
              Workout, coach, appearance &amp; data
            </p>
          </div>
          {statusMessage && (
            <span className="font-label text-[12px] font-semibold text-on-accent-muted bg-accent-muted px-3 py-1 rounded-full">
              {statusMessage}
            </span>
          )}
        </div>
      </header>

      <main className="flex-1 max-w-3xl mx-auto w-full px-4 pt-4 pb-28 flex flex-col gap-5">
        {/* 1. Workout & Gym Experience */}
        <section className="flex flex-col gap-2">
          <h2 className="font-label text-[12px] font-semibold text-on-surface-muted uppercase tracking-wider flex items-center gap-1.5 px-1">
            <Dumbbell className="w-3.5 h-3.5 text-accent" />
            Workout &amp; Gym Experience
          </h2>
          <div className="rounded-2xl bg-surface-card border border-outline-subtle px-4 divide-y divide-outline-subtle">
            {/* Weight Unit */}
            <div className="py-3 flex items-center justify-between gap-3">
              <span className="font-title text-[14px] font-medium text-on-surface">
                Weight Unit
              </span>
              <div className="inline-flex rounded-xl bg-surface-low border border-outline-subtle p-0.5">
                {(["lbs", "kg"] as WeightUnit[]).map((u) => (
                  <button
                    key={u}
                    type="button"
                    onClick={() => onSetWeightUnit(u)}
                    className={`min-h-[34px] px-3.5 rounded-[9px] font-metric text-[12px] font-semibold cursor-pointer ${
                      settings.unit === u
                        ? "bg-accent text-on-accent"
                        : "text-on-surface-muted hover:text-on-surface"
                    }`}
                  >
                    {u}
                  </button>
                ))}
              </div>
            </div>

            {/* Distance Unit */}
            <div className="py-3 flex items-center justify-between gap-3">
              <span className="font-title text-[14px] font-medium text-on-surface">
                Distance Unit
              </span>
              <div className="inline-flex rounded-xl bg-surface-low border border-outline-subtle p-0.5">
                {(["mi", "km"] as DistanceUnit[]).map((d) => (
                  <button
                    key={d}
                    type="button"
                    onClick={() => onUpdateSettings({ distance_unit: d })}
                    className={`min-h-[34px] px-3.5 rounded-[9px] font-metric text-[12px] font-semibold cursor-pointer ${
                      (settings.distance_unit || "mi") === d
                        ? "bg-accent text-on-accent"
                        : "text-on-surface-muted hover:text-on-surface"
                    }`}
                  >
                    {d}
                  </button>
                ))}
              </div>
            </div>

            {/* Default Rest Timer */}
            <div className="py-3 flex flex-col gap-2">
              <div className="flex items-center justify-between">
                <span className="font-title text-[14px] font-medium text-on-surface">
                  Default Rest Timer
                </span>
                <span className="font-metric text-[12px] text-accent font-semibold tabular-nums">
                  {settings.rest_duration_sec ?? 90}s
                </span>
              </div>
              <div className="grid grid-cols-5 gap-1.5">
                {REST_OPTIONS.map((sec) => (
                  <button
                    key={sec}
                    type="button"
                    onClick={() => onUpdateSettings({ rest_duration_sec: sec })}
                    className={`min-h-[36px] rounded-xl font-metric text-[12px] font-semibold border cursor-pointer ${
                      (settings.rest_duration_sec ?? 90) === sec
                        ? "bg-accent-muted border-accent text-on-accent-muted"
                        : "bg-surface-low border-outline-subtle text-on-surface-muted hover:text-on-surface"
                    }`}
                  >
                    {sec}s
                  </button>
                ))}
              </div>
            </div>

            <ToggleRow
              label="Auto-Start Rest Timer"
              description="Begins countdown when a set is checked off"
              checked={settings.auto_start_rest ?? true}
              onChange={(v) => onUpdateSettings({ auto_start_rest: v })}
            />

            <div className="py-3 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="font-title text-[14px] font-medium text-on-surface">
                  Timer Chime Sound
                </p>
                <p className="font-body text-[12px] text-on-surface-muted mt-0.5">
                  Soft chime when rest finishes
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    playRestCompleteAlert({ sound: true, vibrate: false });
                    showToast("Played chime");
                  }}
                  className="inline-flex items-center gap-1 min-h-[32px] px-2.5 rounded-full bg-surface-high border border-outline-subtle font-label text-[11px] font-semibold text-on-surface hover:bg-surface-highest cursor-pointer"
                >
                  <Bell className="w-3.5 h-3.5 text-accent" />
                  Test
                </button>
                <button
                  type="button"
                  role="switch"
                  aria-checked={settings.rest_sound_enabled ?? true}
                  aria-label="Timer Chime Sound"
                  onClick={() =>
                    onUpdateSettings({ rest_sound_enabled: !(settings.rest_sound_enabled ?? true) })
                  }
                  className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full border transition-colors cursor-pointer ${
                    settings.rest_sound_enabled ?? true
                      ? "bg-accent border-accent"
                      : "bg-surface-high border-outline-subtle"
                  }`}
                >
                  <span
                    className={`inline-block h-5 w-5 rounded-full bg-surface-lowest shadow transition-transform ${
                      settings.rest_sound_enabled ?? true ? "translate-x-6" : "translate-x-0.5"
                    }`}
                  />
                </button>
              </div>
            </div>

            <ToggleRow
              label="Keep Screen Awake"
              description="Prevents dimming during active workouts"
              checked={settings.keep_screen_awake ?? true}
              onChange={(v) => onUpdateSettings({ keep_screen_awake: v })}
            />

            <ToggleRow
              label="Show RPE Column"
              description="Adds a 1–10 effort column to set rows"
              checked={settings.show_rpe_column ?? false}
              onChange={(v) => onUpdateSettings({ show_rpe_column: v })}
            />

            <ToggleRow
              label="Auto-Fill Previous Weights"
              description="Pre-populates starting weights from history"
              checked={settings.auto_fill_previous_weights ?? true}
              onChange={(v) => onUpdateSettings({ auto_fill_previous_weights: v })}
            />
          </div>
        </section>

        {/* 2. Coach & Memory */}
        <section className="flex flex-col gap-2">
          <h2 className="font-label text-[12px] font-semibold text-on-surface-muted uppercase tracking-wider flex items-center gap-1.5 px-1">
            <Sparkles className="w-3.5 h-3.5 text-accent" />
            Coach &amp; Memory
          </h2>
          <div className="rounded-2xl bg-surface-card border border-outline-subtle px-4 divide-y divide-outline-subtle">
            {/* Tone */}
            <div className="py-3 flex flex-col gap-2">
              <span className="font-title text-[14px] font-medium text-on-surface">
                Coach Tone
              </span>
              <div className="grid grid-cols-3 gap-1.5">
                {TONE_OPTIONS.map((tone) => (
                  <button
                    key={tone}
                    type="button"
                    onClick={() => onUpdateSettings({ coach_tone: tone })}
                    className={`min-h-[36px] rounded-xl font-label text-[12px] font-semibold border cursor-pointer ${
                      (settings.coach_tone || "Direct") === tone
                        ? "bg-accent-muted border-accent text-on-accent-muted"
                        : "bg-surface-low border-outline-subtle text-on-surface-muted hover:text-on-surface"
                    }`}
                  >
                    {tone}
                  </button>
                ))}
              </div>
            </div>

            {/* Primary Goal */}
            <div className="py-3 flex flex-col gap-2">
              <span className="font-title text-[14px] font-medium text-on-surface">
                Primary Training Goal
              </span>
              <div className="grid grid-cols-2 gap-1.5">
                {GOAL_OPTIONS.map((goal) => (
                  <button
                    key={goal}
                    type="button"
                    onClick={() => onUpdateSettings({ training_goal: goal })}
                    className={`min-h-[36px] rounded-xl font-label text-[12px] font-semibold border cursor-pointer ${
                      (settings.training_goal || "Hypertrophy") === goal
                        ? "bg-accent-muted border-accent text-on-accent-muted"
                        : "bg-surface-low border-outline-subtle text-on-surface-muted hover:text-on-surface"
                    }`}
                  >
                    {goal}
                  </button>
                ))}
              </div>
            </div>

            {/* Default Workout Duration */}
            <div className="py-3 flex flex-col gap-2">
              <div className="flex items-center justify-between">
                <span className="font-title text-[14px] font-medium text-on-surface">
                  Default Workout Duration
                </span>
                <span className="font-metric text-[12px] text-accent font-semibold tabular-nums">
                  {settings.default_duration_min ?? 45} min
                </span>
              </div>
              <div className="grid grid-cols-4 gap-1.5">
                {DURATION_OPTIONS.map((min) => (
                  <button
                    key={min}
                    type="button"
                    onClick={() => onUpdateSettings({ default_duration_min: min })}
                    className={`min-h-[36px] rounded-xl font-metric text-[12px] font-semibold border cursor-pointer ${
                      (settings.default_duration_min ?? 45) === min
                        ? "bg-accent-muted border-accent text-on-accent-muted"
                        : "bg-surface-low border-outline-subtle text-on-surface-muted hover:text-on-surface"
                    }`}
                  >
                    {min}m
                  </button>
                ))}
              </div>
            </div>

            {/* Default Context Expiry Slider */}
            <div className="py-3 flex flex-col gap-2">
              <div className="flex items-center justify-between">
                <span className="font-title text-[14px] font-medium text-on-surface">
                  Default Context Expiry
                </span>
                <span className="font-metric text-[12px] text-accent font-semibold tabular-nums">
                  {settings.default_context_expiry_days ?? 2} days
                </span>
              </div>
              <input
                type="range"
                min={1}
                max={7}
                step={1}
                value={settings.default_context_expiry_days ?? 2}
                onChange={(e) =>
                  onUpdateSettings({ default_context_expiry_days: Number(e.target.value) })
                }
                aria-label="Default context expiry in days"
                className="w-full accent-[var(--color-accent)]"
              />
            </div>

            {/* Permanent Profile Inline Editors */}
            <div className="py-3 flex flex-col gap-3">
              <span className="font-title text-[14px] font-medium text-on-surface">
                Permanent Profile
              </span>

              {(
                [
                  ["goals", "Goals", newGoal, setNewGoal, "Add goal..."],
                  ["injuries_or_limits", "Injuries & Limits", newInjury, setNewInjury, "Add guardrail..."],
                  ["equipment", "Equipment", newEquip, setNewEquip, "Add equipment..."],
                ] as const
              ).map(([field, label, val, setVal, ph]) => (
                <div key={field} className="flex flex-col gap-1.5">
                  <span className="font-label text-[11px] text-on-surface-muted">{label}</span>
                  <div className="flex flex-wrap gap-1.5">
                    {permanentProfile[field].map((item, idx) => (
                      <span
                        key={`${field}-${idx}`}
                        className="inline-flex items-center gap-1 rounded-full bg-surface-low border border-outline-subtle pl-2.5 pr-1 py-0.5 text-[12px] text-on-surface"
                      >
                        <span>{item}</span>
                        <button
                          type="button"
                          onClick={() => removeChip(field, idx)}
                          aria-label={`Remove ${item}`}
                          className="w-5 h-5 inline-flex items-center justify-center rounded-full text-on-surface-muted hover:text-on-surface cursor-pointer"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </span>
                    ))}
                  </div>
                  <div className="flex items-center gap-1.5">
                    <input
                      type="text"
                      value={val}
                      onChange={(e) => setVal(e.target.value)}
                      placeholder={ph}
                      className="flex-1 min-h-[36px] rounded-xl bg-surface-low border border-outline-subtle px-3 text-[13px] text-on-surface placeholder:text-on-surface-muted focus:outline-none focus:border-accent"
                    />
                    <button
                      type="button"
                      onClick={() => addChip(field, val, () => setVal(""))}
                      aria-label={`Add ${label}`}
                      className="inline-flex items-center justify-center w-9 h-9 rounded-xl bg-surface-high border border-outline-subtle text-accent hover:bg-surface-highest cursor-pointer"
                    >
                      <Plus className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>

            {/* Active Temporary Context */}
            <div className="py-3 flex flex-col gap-2">
              <div className="flex items-center justify-between">
                <span className="font-title text-[14px] font-medium text-on-surface">
                  Active Temporary Context
                </span>
                <span className="font-metric text-[11px] text-on-surface-muted tabular-nums">
                  {activeTempContext.length} active
                </span>
              </div>
              {activeTempContext.length === 0 ? (
                <p className="font-body text-[12px] text-on-surface-muted">
                  No active temporary notes.
                </p>
              ) : (
                <div className="flex flex-col gap-2">
                  {activeTempContext.map((item) => (
                    <div
                      key={item.id}
                      className="rounded-xl bg-surface-low border border-outline-subtle px-3 py-2 flex items-center justify-between gap-2"
                    >
                      <div className="min-w-0">
                        <p className="font-body text-[13px] text-on-surface truncate">
                          {item.note}
                        </p>
                        <p className="font-metric text-[11px] text-on-surface-muted">
                          Expires {formatMonthDay(item.expires_at)}
                        </p>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <input
                          type="date"
                          value={item.expires_at}
                          min={getTodayISO()}
                          onChange={(e) => {
                            if (e.target.value) onUpdateTempExpiry(item.id, e.target.value);
                          }}
                          aria-label={`Expiry date for ${item.note}`}
                          className="min-h-[32px] rounded-lg bg-surface-card border border-outline-subtle px-1.5 font-metric text-[11px] text-on-surface"
                        />
                        <button
                          type="button"
                          onClick={() => onDeleteTempContext(item.id)}
                          aria-label={`Delete ${item.note}`}
                          className="inline-flex items-center justify-center w-8 h-8 rounded-lg text-on-surface-muted hover:text-danger cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </section>

        {/* 3. Video & Form Check */}
        <section className="flex flex-col gap-2">
          <h2 className="font-label text-[12px] font-semibold text-on-surface-muted uppercase tracking-wider flex items-center gap-1.5 px-1">
            <Video className="w-3.5 h-3.5 text-accent" />
            Video &amp; Form Check
          </h2>
          <div className="rounded-2xl bg-surface-card border border-outline-subtle px-4 divide-y divide-outline-subtle">
            <ToggleRow
              label="Auto-Loop Demos"
              description="Continuously replays exercise clips"
              checked={settings.demo_auto_loop ?? true}
              onChange={(v) => onUpdateSettings({ demo_auto_loop: v })}
            />
            <ToggleRow
              label="Mute Demos by Default"
              description="Start video clips silently"
              checked={settings.demo_mute_by_default ?? true}
              onChange={(v) => onUpdateSettings({ demo_mute_by_default: v })}
            />
            <div className="py-3 flex items-center justify-between gap-3">
              <span className="font-title text-[14px] font-medium text-on-surface">
                Default Playback Speed
              </span>
              <div className="inline-flex rounded-xl bg-surface-low border border-outline-subtle p-0.5">
                {([0.5, 1] as const).map((spd) => (
                  <button
                    key={spd}
                    type="button"
                    onClick={() => onUpdateSettings({ demo_default_speed: spd })}
                    className={`min-h-[34px] px-3.5 rounded-[9px] font-metric text-[12px] font-semibold cursor-pointer ${
                      (settings.demo_default_speed ?? 1) === spd
                        ? "bg-accent text-on-accent"
                        : "text-on-surface-muted hover:text-on-surface"
                    }`}
                  >
                    {spd}x
                  </button>
                ))}
              </div>
            </div>
          </div>
        </section>

        {/* 4. Appearance */}
        <section className="flex flex-col gap-2">
          <h2 className="font-label text-[12px] font-semibold text-on-surface-muted uppercase tracking-wider flex items-center gap-1.5 px-1">
            <Palette className="w-3.5 h-3.5 text-accent" />
            Appearance
          </h2>
          <div className="rounded-2xl bg-surface-card border border-outline-subtle px-4 divide-y divide-outline-subtle">
            <div className="py-3 flex items-center justify-between gap-3">
              <span className="font-title text-[14px] font-medium text-on-surface">
                Theme
              </span>
              <div className="inline-flex rounded-xl bg-surface-low border border-outline-subtle p-0.5">
                {(["dark", "light"] as ThemeMode[]).map((t) => (
                  <button
                    key={t}
                    type="button"
                    onClick={() => onUpdateSettings({ theme: t })}
                    className={`min-h-[34px] px-4 rounded-[9px] font-label text-[12px] font-semibold capitalize cursor-pointer ${
                      activeTheme === t
                        ? "bg-accent text-on-accent"
                        : "text-on-surface-muted hover:text-on-surface"
                    }`}
                  >
                    {t}
                  </button>
                ))}
              </div>
            </div>

            <div className="py-3.5 flex flex-col gap-2.5">
              <span className="font-title text-[14px] font-medium text-on-surface">
                Accent Color
              </span>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {ACCENT_ORDER.map((key) => {
                  const pal = ACCENT_PALETTES[key];
                  const selected = activeAccent === key;
                  return (
                    <button
                      key={key}
                      type="button"
                      onClick={() => onUpdateSettings({ accent_color: key })}
                      className={`flex items-center gap-2.5 min-h-[44px] px-3 rounded-xl border transition-colors cursor-pointer ${
                        selected
                          ? "bg-surface-high border-accent"
                          : "bg-surface-low border-outline-subtle hover:border-outline"
                      }`}
                    >
                      <span
                        className="w-5 h-5 rounded-full shrink-0 border border-black/20"
                        style={{ backgroundColor: pal.accent }}
                      />
                      <span className="font-label text-[12px] font-medium text-on-surface truncate">
                        {pal.label.split(" ")[1]}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </section>

        {/* 5. Data & Backup */}
        <section className="flex flex-col gap-2">
          <h2 className="font-label text-[12px] font-semibold text-on-surface-muted uppercase tracking-wider flex items-center gap-1.5 px-1">
            <Download className="w-3.5 h-3.5 text-accent" />
            Data &amp; Backup
          </h2>
          <div className="rounded-2xl bg-surface-card border border-outline-subtle p-4 flex flex-col gap-2.5">
            <input
              ref={fileRef}
              type="file"
              accept=".json,application/json"
              className="hidden"
              onChange={handleImportFile}
            />

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <button
                type="button"
                onClick={() => {
                  onExportJson();
                  showToast("Exported JSON backup");
                }}
                className="inline-flex items-center justify-center gap-1.5 min-h-[42px] px-3 rounded-xl bg-surface-low border border-outline-subtle text-on-surface font-label text-[12px] font-semibold hover:bg-surface-high cursor-pointer"
              >
                <Download className="w-4 h-4 text-accent" />
                Export JSON
              </button>

              <button
                type="button"
                onClick={() => fileRef.current?.click()}
                className="inline-flex items-center justify-center gap-1.5 min-h-[42px] px-3 rounded-xl bg-surface-low border border-outline-subtle text-on-surface font-label text-[12px] font-semibold hover:bg-surface-high cursor-pointer"
              >
                <Upload className="w-4 h-4 text-accent" />
                Import JSON
              </button>

              <button
                type="button"
                disabled={workoutHistory.length === 0}
                onClick={() => {
                  onExportCsv();
                  showToast("Exported CSV history");
                }}
                className="inline-flex items-center justify-center gap-1.5 min-h-[42px] px-3 rounded-xl bg-surface-low border border-outline-subtle text-on-surface font-label text-[12px] font-semibold hover:bg-surface-high disabled:opacity-40 cursor-pointer"
              >
                <Download className="w-4 h-4 text-accent" />
                Export CSV
              </button>
            </div>

            {confirmAction ? (
              <div className="rounded-xl bg-surface-low border border-danger/40 p-3 flex items-center justify-between gap-2">
                <span className="font-body text-[13px] text-on-surface">
                  {confirmAction === "reset"
                    ? "Re-seed 8 weeks of realistic demo workouts (current schema)?"
                    : "Permanently clear all local logs and context?"}
                </span>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => setConfirmAction(null)}
                    className="min-h-[34px] px-3 rounded-lg bg-surface-high text-on-surface font-label text-[12px] cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      if (confirmAction === "reset") {
                        onResetSampleData();
                        showToast("Demo data reset");
                      } else {
                        onClearAllData();
                        showToast("All local data cleared");
                      }
                      setConfirmAction(null);
                    }}
                    className="min-h-[34px] px-3 rounded-lg bg-danger-container text-on-danger-container font-label text-[12px] font-semibold cursor-pointer"
                  >
                    Confirm
                  </button>
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setConfirmAction("reset")}
                  className="inline-flex items-center justify-center gap-1.5 min-h-[42px] px-3 rounded-xl bg-surface-low border border-outline-subtle text-on-surface font-label text-[12px] font-semibold hover:bg-surface-high cursor-pointer"
                >
                  <RotateCcw className="w-4 h-4 text-on-surface-muted" />
                  Reset Demo Data
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmAction("clear")}
                  className="inline-flex items-center justify-center gap-1.5 min-h-[42px] px-3 rounded-xl bg-surface-low border border-danger/35 text-danger font-label text-[12px] font-semibold hover:bg-danger-container/25 cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" />
                  Clear All Data
                </button>
              </div>
            )}
          </div>
        </section>
      </main>
    </div>
  );
};
