"use client";

/**
 * Hero 3D scene — no new dependency (three.js is not in package.json).
 * A CSS-3D brand prism (cube) with orbiting channel chips on tilted
 * rings, over a canvas constellation. Mouse move tilts the whole stage
 * (parallax); `prefers-reduced-motion` freezes all animation.
 *
 * The metaphor is the product: one Brand at the centre, every channel
 * (Instagram, WhatsApp, Email…) orbiting the same workspace.
 */

import { useEffect, useRef, useState } from "react";
import { trackEvent } from "@/lib/landing/project-data";

const CHANNELS = [
  { label: "Instagram", color: "#F43F5E" },
  { label: "Facebook", color: "#3B82F6" },
  { label: "LinkedIn", color: "#38BDF8" },
  { label: "WhatsApp", color: "#10B981" },
  { label: "Email", color: "#F59E0B" },
  { label: "SMS / RCS", color: "#A78BFA" },
  { label: "SEO & GEO", color: "#34D399" },
  { label: "AI Studio", color: "#F472B6" },
];

export function OrbitScene() {
  const wrapRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [reduced] = useState(
    () => typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches,
  );

  /* Canvas constellation — slow drifting nodes linked by brand-blue lines. */
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    let raf = 0;
    let w = 0;
    let h = 0;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);

    const resize = () => {
      const r = canvas.getBoundingClientRect();
      w = r.width;
      h = r.height;
      canvas.width = Math.max(1, Math.floor(w * dpr));
      canvas.height = Math.max(1, Math.floor(h * dpr));
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    window.addEventListener("resize", resize);

    const N = 42;
    const pts = Array.from({ length: N }, () => ({
      x: Math.random(),
      y: Math.random(),
      vx: (Math.random() - 0.5) * 0.00035,
      vy: (Math.random() - 0.5) * 0.00035,
      r: Math.random() * 1.8 + 0.6,
    }));
    let t = 0;
    const draw = () => {
      t += 1;
      ctx.clearRect(0, 0, w, h);
      for (const p of pts) {
        if (!reduced) {
          p.x += p.vx;
          p.y += p.vy;
          if (p.x < 0 || p.x > 1) p.vx *= -1;
          if (p.y < 0 || p.y > 1) p.vy *= -1;
        }
      }
      for (let i = 0; i < N; i++) {
        for (let j = i + 1; j < N; j++) {
          const a = pts[i];
          const b = pts[j];
          const dx = (a.x - b.x) * w;
          const dy = (a.y - b.y) * h;
          const d = dx * dx + dy * dy;
          if (d < 150 * 150) {
            ctx.strokeStyle = `rgba(59,130,246,${(1 - Math.sqrt(d) / 150) * 0.22})`;
            ctx.lineWidth = 1;
            ctx.beginPath();
            ctx.moveTo(a.x * w, a.y * h);
            ctx.lineTo(b.x * w, b.y * h);
            ctx.stroke();
          }
        }
      }
      for (const p of pts) {
        ctx.fillStyle = "rgba(147,197,253,0.85)";
        ctx.beginPath();
        ctx.arc(p.x * w, p.y * h, p.r, 0, Math.PI * 2);
        ctx.fill();
      }
      if (!reduced) raf = requestAnimationFrame(draw);
    };
    draw();

    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("resize", resize);
    };
  }, [reduced]);

  /* Mouse parallax tilt on the 3D stage. */
  const onMove = (e: React.MouseEvent) => {
    const el = wrapRef.current;
    if (!el || reduced) return;
    const r = el.getBoundingClientRect();
    const rx = ((e.clientY - r.top) / r.height - 0.5) * -10;
    const ry = ((e.clientX - r.left) / r.width - 0.5) * 12;
    el.style.transform = `perspective(1100px) rotateX(${rx}deg) rotateY(${ry}deg)`;
  };
  const onLeave = () => {
    if (wrapRef.current) wrapRef.current.style.transform = "perspective(1100px) rotateX(0deg) rotateY(0deg)";
  };

  return (
    <div
      className="relative h-[420px] w-full select-none sm:h-[520px]"
      onMouseMove={onMove}
      onMouseLeave={onLeave}
      aria-hidden="true"
    >
      <canvas ref={canvasRef} className="absolute inset-0 h-full w-full" />
      <div
        ref={wrapRef}
        className="absolute inset-0 transition-transform duration-300 ease-out will-change-transform"
        style={{ transformStyle: "preserve-3d" }}
      >
        {/* Orbit rings */}
        <div className="orbit-ring orbit-ring-a" />
        <div className="orbit-ring orbit-ring-b" />

        {/* Channel chips travelling the rings */}
        {CHANNELS.map((c, i) => {
          const outer = i < 4;
          const angle = (i / CHANNELS.length) * 360;
          return (
            <span
              key={c.label}
              className="orbit-chip"
              style={
                {
                  "--angle": `${angle}deg`,
                  "--spin": outer ? "26s" : "38s",
                  "--radius": outer ? "188px" : "238px",
                  color: c.color,
                } as React.CSSProperties
              }
            >
              <span className="orbit-chip-inner">{c.label}</span>
            </span>
          );
        })}

        {/* Central brand prism */}
        <div className="prism-stage">
          <div className={`prism ${reduced ? "prism-static" : ""}`}>
            <div className="prism-face prism-front">Brand</div>
            <div className="prism-face prism-right">Workspace</div>
            <div className="prism-face prism-back">Organisation</div>
            <div className="prism-face prism-left">Brand</div>
            <div className="prism-face prism-top" />
            <div className="prism-face prism-bottom" />
          </div>
          <div className="prism-shadow" />
        </div>
      </div>

      <style jsx>{`
        .orbit-ring {
          position: absolute;
          left: 50%;
          top: 50%;
          border-radius: 9999px;
          border: 1px dashed rgba(147, 197, 253, 0.28);
          transform: translate(-50%, -50%) rotateX(68deg);
          pointer-events: none;
        }
        .orbit-ring-a {
          width: 376px;
          height: 376px;
        }
        .orbit-ring-b {
          width: 476px;
          height: 476px;
          border-color: rgba(244, 114, 182, 0.18);
        }
        @media (max-width: 640px) {
          .orbit-ring-a {
            width: 260px;
            height: 260px;
          }
          .orbit-ring-b {
            width: 330px;
            height: 330px;
          }
        }
        .orbit-chip {
          position: absolute;
          left: 50%;
          top: 50%;
          width: 0;
          height: 0;
          transform-style: preserve-3d;
          animation: orbit-spin var(--spin) linear infinite;
        }
        .orbit-chip-inner {
          position: absolute;
          left: 0;
          top: 0;
          /* Place on the ring, counter-tilt out of the tilted plane, then
             counter-spin against the parent orbit so labels stay readable. */
          animation: orbit-counter var(--spin) linear infinite;
          display: inline-block;
          padding: 6px 12px;
          border-radius: 9999px;
          border: 1px solid color-mix(in srgb, currentColor 45%, transparent);
          background: rgba(6, 9, 19, 0.72);
          backdrop-filter: blur(6px);
          font-family: "JetBrains Mono", ui-monospace, monospace;
          font-size: 11px;
          font-weight: 600;
          letter-spacing: 0.02em;
          white-space: nowrap;
        }
        @keyframes orbit-spin {
          from {
            transform: rotateX(68deg) rotateZ(0deg);
          }
          to {
            transform: rotateX(68deg) rotateZ(360deg);
          }
        }
        @keyframes orbit-counter {
          from {
            transform: rotateZ(var(--angle)) translateY(calc(var(--radius) * -1))
              rotateX(-68deg) rotateZ(calc(var(--angle) * -1)) rotateZ(0deg)
              translate(-50%, -50%);
          }
          to {
            transform: rotateZ(var(--angle)) translateY(calc(var(--radius) * -1))
              rotateX(-68deg) rotateZ(calc(var(--angle) * -1)) rotateZ(-360deg)
              translate(-50%, -50%);
          }
        }
        @media (prefers-reduced-motion: reduce) {
          .orbit-chip,
          .orbit-chip-inner,
          .prism {
            animation: none;
          }
          .orbit-chip-inner {
            transform: rotateZ(var(--angle)) translateY(calc(var(--radius) * -1))
              rotateX(-68deg) rotateZ(calc(var(--angle) * -1)) translate(-50%, -50%);
          }
        }
        .prism-stage {
          position: absolute;
          left: 50%;
          top: 50%;
          width: 150px;
          height: 150px;
          translate: -50% -50%;
          perspective: 900px;
        }
        .prism {
          position: absolute;
          inset: 0;
          transform-style: preserve-3d;
          animation: prism-spin 14s linear infinite;
        }
        .prism-static {
          animation: none;
          transform: rotateX(-18deg) rotateY(32deg);
        }
        @keyframes prism-spin {
          from {
            transform: rotateX(-18deg) rotateY(0deg);
          }
          to {
            transform: rotateX(-18deg) rotateY(360deg);
          }
        }
        .prism-face {
          position: absolute;
          inset: 0;
          display: flex;
          align-items: center;
          justify-content: center;
          font-size: 12px;
          font-weight: 700;
          letter-spacing: 0.08em;
          text-transform: uppercase;
          color: #dbeafe;
          border: 1px solid rgba(147, 197, 253, 0.55);
          background: linear-gradient(160deg, rgba(59, 130, 246, 0.42), rgba(15, 23, 42, 0.82));
          backdrop-filter: blur(2px);
          backface-visibility: visible;
        }
        .prism-front {
          transform: translateZ(75px);
        }
        .prism-right {
          transform: rotateY(90deg) translateZ(75px);
          background: linear-gradient(160deg, rgba(244, 63, 94, 0.38), rgba(15, 23, 42, 0.82));
        }
        .prism-back {
          transform: rotateY(180deg) translateZ(75px);
          background: linear-gradient(160deg, rgba(139, 92, 246, 0.4), rgba(15, 23, 42, 0.82));
        }
        .prism-left {
          transform: rotateY(-90deg) translateZ(75px);
        }
        .prism-top {
          transform: rotateX(90deg) translateZ(75px);
        }
        .prism-bottom {
          transform: rotateX(-90deg) translateZ(75px);
        }
        .prism-shadow {
          position: absolute;
          left: 50%;
          bottom: -64px;
          width: 170px;
          height: 34px;
          translate: -50% 0;
          border-radius: 9999px;
          background: radial-gradient(ellipse at center, rgba(59, 130, 246, 0.45), transparent 70%);
          filter: blur(4px);
        }
      `}</style>
    </div>
  );
}

export function trackOrbitView() {
  trackEvent("landing_view", { scene: "orbit" });
}
