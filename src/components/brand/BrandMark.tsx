"use client";

/**
 * OmniBrand OS brand mark — a glowing orbit ring with three social dots
 * circling a small Earth. Matches the animated favicon and the landing
 * "SOCIAL EARTH" background. Works in light and dark themes.
 */

import { useId } from "react";

export function BrandMark({ className = "h-10 w-10" }: { className?: string }) {
  const raw = useId().replace(/[^a-zA-Z0-9_-]/g, "");
  const bg = `bm-bg-${raw}`;
  const glow = `bm-glow-${raw}`;
  const ring = `bm-ring-${raw}`;
  const orb = `bm-orb-${raw}`;

  return (
    <span className={`bm-mark relative inline-flex flex-shrink-0 ${className}`}>
      <svg viewBox="0 0 64 64" className="h-full w-full" aria-hidden="true">
        <defs>
          <linearGradient id={bg} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="#0b1033" />
            <stop offset="0.55" stopColor="#1e1b4b" />
            <stop offset="1" stopColor="#3b1d8f" />
          </linearGradient>
          <radialGradient id={glow} cx="0.5" cy="0.5" r="0.5">
            <stop offset="0" stopColor="#8b5cf6" stopOpacity="0.6" />
            <stop offset="1" stopColor="#8b5cf6" stopOpacity="0" />
          </radialGradient>
          <linearGradient id={ring} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="#22d3ee" />
            <stop offset="0.5" stopColor="#a78bfa" />
            <stop offset="1" stopColor="#f472b6" />
          </linearGradient>
          <radialGradient id={orb} cx="0.35" cy="0.3" r="0.85">
            <stop offset="0" stopColor="#93c5fd" />
            <stop offset="0.5" stopColor="#2563eb" />
            <stop offset="1" stopColor="#0f766e" />
          </radialGradient>
        </defs>

        <rect width="64" height="64" rx="15" fill={`url(#${bg})`} />
        <circle cx="32" cy="32" r="30" fill={`url(#${glow})`} />

        {/* faint full track */}
        <circle cx="32" cy="32" r="14" fill="none" stroke="#ffffff" strokeOpacity="0.14" strokeWidth="2" />

        {/* bright orbit arc */}
        <g className="bm-ring">
          <circle
            cx="32"
            cy="32"
            r="14"
            fill="none"
            stroke={`url(#${ring})`}
            strokeWidth="3.6"
            strokeLinecap="round"
            strokeDasharray="66 22"
          />
        </g>

        {/* orbiting dots */}
        <g className="bm-dot bm-dot-a">
          <circle cx="32" cy="11" r="3" fill="#22d3ee" />
        </g>
        <g className="bm-dot bm-dot-b">
          <circle cx="50.2" cy="42.5" r="2.6" fill="#f472b6" />
        </g>
        <g className="bm-dot bm-dot-c">
          <circle cx="13.8" cy="42.5" r="2.6" fill="#a78bfa" />
        </g>

        {/* centre Earth */}
        <circle cx="32" cy="32" r="6.6" fill={`url(#${orb})`} stroke="#ffffff" strokeOpacity="0.45" strokeWidth="1" />
        <ellipse cx="29.8" cy="29.5" rx="2.1" ry="1.3" fill="#ffffff" opacity="0.5" transform="rotate(-30 29.8 29.5)" />
      </svg>

      <style jsx>{`
        .bm-mark :global(svg) {
          filter: drop-shadow(0 10px 22px rgba(255, 45, 149, 0.35));
        }
        .bm-mark :global(.bm-ring) {
          transform-box: view-box;
          transform-origin: 32px 32px;
          animation: bm-spin 10s linear infinite;
        }
        .bm-mark :global(.bm-dot) {
          transform-box: view-box;
          transform-origin: 32px 32px;
        }
        .bm-mark :global(.bm-dot-a) {
          animation: bm-spin 6s linear infinite;
        }
        .bm-mark :global(.bm-dot-b) {
          animation: bm-spin 9s linear infinite;
        }
        .bm-mark :global(.bm-dot-c) {
          animation: bm-spin 12s linear infinite reverse;
        }
        @keyframes bm-spin {
          from { transform: rotate(0deg); }
          to { transform: rotate(360deg); }
        }
        @media (prefers-reduced-motion: reduce) {
          .bm-mark :global(.bm-ring),
          .bm-mark :global(.bm-dot) {
            animation: none !important;
          }
        }
      `}</style>
    </span>
  );
}

export default BrandMark;
