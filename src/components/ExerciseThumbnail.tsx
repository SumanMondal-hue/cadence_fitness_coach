import React from "react";
import { Icon } from "./Icon";

interface ExerciseThumbnailProps {
  name: string;
  size?: "sm" | "lg";
  className?: string;
}

function getMovementCategory(name: string): "press" | "raise" | "core" | "pull" | "lower" {
  const n = name.toLowerCase();
  if (n.includes("plank") || n.includes("bug") || n.includes("core") || n.includes("crunch") || n.includes("carry")) {
    return "core";
  }
  if (n.includes("lateral") || n.includes("fly") || n.includes("raise") || n.includes("delt")) {
    return "raise";
  }
  if (n.includes("row") || n.includes("pull") || n.includes("curl") || n.includes("face")) {
    return "pull";
  }
  if (n.includes("squat") || n.includes("rdl") || n.includes("leg") || n.includes("lunge") || n.includes("deadlift")) {
    return "lower";
  }
  return "press";
}

export const ExerciseThumbnail: React.FC<ExerciseThumbnailProps> = ({
  name,
  size = "sm",
  className = "",
}) => {
  const category = getMovementCategory(name);

  return (
    <div
      className={`relative overflow-hidden bg-surface-lowest border border-outline-subtle flex items-center justify-center ${className}`}
    >
      {/* Subtle studio lighting gradient */}
      <div
        className="absolute inset-0 opacity-80"
        style={{
          background:
            category === "press"
              ? "radial-gradient(circle at 35% 30%, rgba(192,245,0,0.18), rgba(26,27,33,0.95) 70%)"
              : category === "raise"
              ? "radial-gradient(circle at 65% 25%, rgba(181,201,217,0.22), rgba(26,27,33,0.95) 70%)"
              : category === "core"
              ? "radial-gradient(circle at 50% 40%, rgba(192,245,0,0.14), rgba(18,20,25,0.98) 72%)"
              : "radial-gradient(circle at 50% 30%, rgba(181,201,217,0.18), rgba(22,24,30,0.96) 72%)",
        }}
      />

      {/* Minimal biomechanical vector illustration */}
      <svg
        viewBox="0 0 80 80"
        className={size === "lg" ? "w-28 h-28 relative z-0 opacity-80" : "w-11 h-11 relative z-0 opacity-80"}
        fill="none"
        aria-hidden="true"
      >
        {category === "press" && (
          <g stroke="#AAABB2" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
            <line x1="16" y1="58" x2="54" y2="38" stroke="#5D5E64" strokeWidth="3.5" />
            <line x1="22" y1="55" x2="22" y2="66" stroke="#5D5E64" />
            <line x1="48" y1="41" x2="48" y2="66" stroke="#5D5E64" />
            <circle cx="30" cy="36" r="4.5" stroke="#F0F0F7" />
            <path d="M32 42 L44 36 L40 22" stroke="#C0F500" />
            <rect x="33" y="16" width="14" height="5" rx="2" fill="#C0F500" stroke="none" />
          </g>
        )}
        {category === "raise" && (
          <g stroke="#AAABB2" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
            <circle cx="40" cy="20" r="5" stroke="#F0F0F7" />
            <line x1="40" y1="26" x2="40" y2="52" stroke="#F0F0F7" />
            <path d="M40 31 L20 28 M40 31 L60 28" stroke="#C0F500" />
            <circle cx="17" cy="28" r="3" fill="#C0F500" stroke="none" />
            <circle cx="63" cy="28" r="3" fill="#C0F500" stroke="none" />
            <line x1="40" y1="52" x2="34" y2="68" />
            <line x1="40" y1="52" x2="46" y2="68" />
          </g>
        )}
        {category === "core" && (
          <g stroke="#AAABB2" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
            <line x1="10" y1="58" x2="70" y2="58" stroke="#2E3036" strokeWidth="2" />
            <circle cx="20" cy="40" r="4.5" stroke="#F0F0F7" />
            <path d="M25 42 L58 47 L65 57" stroke="#C0F500" />
            <path d="M24 44 L22 57 L29 57" stroke="#F0F0F7" />
            <rect x="34" y="38" width="14" height="4.5" rx="1.5" fill="#B5C9D9" stroke="none" />
          </g>
        )}
        {category === "pull" && (
          <g stroke="#AAABB2" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
            <line x1="14" y1="18" x2="66" y2="18" stroke="#5D5E64" strokeWidth="3" />
            <circle cx="40" cy="30" r="4.5" stroke="#F0F0F7" />
            <path d="M40 35 L40 56 M40 39 L26 20 M40 39 L54 20" stroke="#C0F500" />
            <line x1="40" y1="56" x2="34" y2="69" />
            <line x1="40" y1="56" x2="46" y2="69" />
          </g>
        )}
        {category === "lower" && (
          <g stroke="#AAABB2" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
            <circle cx="40" cy="19" r="4.5" stroke="#F0F0F7" />
            <line x1="22" y1="26" x2="58" y2="26" stroke="#C0F500" strokeWidth="3" />
            <path d="M40 25 L36 45 L48 56 L44 68" stroke="#F0F0F7" />
            <path d="M36 45 L28 57 L30 68" stroke="#AAABB2" />
          </g>
        )}
      </svg>

      {/* Play scrim */}
      <span className="absolute inset-0 bg-surface-lowest/35 flex items-center justify-center">
        <span
          className={`rounded-full bg-surface-lowest/80 text-on-surface flex items-center justify-center ${
            size === "lg" ? "w-11 h-11" : "w-7 h-7"
          }`}
        >
          <Icon name="play_arrow" filled className={size === "lg" ? "text-[24px]" : "text-[18px]"} />
        </span>
      </span>
    </div>
  );
};
