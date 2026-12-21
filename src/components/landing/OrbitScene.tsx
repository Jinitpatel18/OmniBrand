"use client";

/**
 * Hero 3D scene — v7 "SOCIAL ORBIT" (Gen-Z 3D vision, no new dependency).
 *
 * The metaphor is the product: one glowing Brand cube at the centre,
 * social channels (Instagram, WhatsApp, Email, AI Studio, Facebook,
 * LinkedIn, SEO & GEO, Analytics) orbiting on tilted 3D rings as live
 * post cards, over a perspective grid floor and a particle network.
 * A floating 3D phone preview and a KPI pill add depth.
 *
 * Mouse move tilts the whole stage (parallax). `prefers-reduced-motion`
 * freezes all movement and lays the cards out statically.
 */

import { useEffect, useRef, useState } from "react";
import {
  BarChart3,
  Briefcase,
  Camera,
  Heart,
  Mail,
  MessageCircle,
  Search,
  Sparkles,
  ThumbsUp,
  TrendingUp,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { trackEvent } from "@/lib/landing/project-data";

interface OrbitItem {
  label: string;
  meta: string;
  color: string;
  Icon: LucideIcon;
  ring: "a" | "b";
  angle: number;
}

const ITEMS: OrbitItem[] = [
  { label: "Instagram", meta: "12.4k likes", color: "#FF2D95", Icon: Camera, ring: "a", angle: 0 },
  { label: "WhatsApp", meta: "8.1k replies", color: "#25D366", Icon: MessageCircle, ring: "a", angle: 90 },
  { label: "Email", meta: "46% opens", color: "#FFB84D", Icon: Mail, ring: "a", angle: 180 },
  { label: "AI Studio", meta: "draft ready", color: "#A78BFA", Icon: Sparkles, ring: "a", angle: 270 },
  { label: "Facebook", meta: "3.2k shares", color: "#4F7CFF", Icon: ThumbsUp, ring: "b", angle: 18 },
  { label: "LinkedIn", meta: "980 clicks", color: "#38BDF8", Icon: Briefcase, ring: "b", angle: 108 },
  { label: "SEO & GEO", meta: "rank up 14", color: "#C8FF3D", Icon: Search, ring: "b", angle: 198 },
  { label: "Analytics", meta: "ROI +214%", color: "#FF5DB1", Icon: BarChart3, ring: "b", angle: 288 },
];

const PARTICLE_COLORS = ["147, 197, 253", "196, 181, 253", "255, 93, 177", "34, 211, 238"];

export function OrbitScene() {
  const wrapRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  // Hydration-safe: start false on BOTH server and first client render,
  // then read matchMedia in an effect.
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    setReduced(window.matchMedia("(prefers-reduced-motion: reduce)").matches);
  }, []);

  /* Canvas constellation — drifting neon nodes linked by thin lines. */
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

    const N = 38;
    const pts = Array.from({ length: N }, (_, i) => ({
      x: Math.random(),
      y: Math.random(),
      vx: (Math.random() - 0.5) * 0.0004,
      vy: (Math.random() - 0.5) * 0.0004,
      r: Math.random() * 1.8 + 0.7,
      c: PARTICLE_COLORS[i % PARTICLE_COLORS.length],
    }));

    const draw = () => {
      ctx.clearRect(0, 0, w, h);
      for (const p of pts) {
        if (!reduced) {
          p.x += p.vx;
          p.y += p.vy;
          if (p.x < 0 || p.x > 1) p.vx *= -1;
          if (p.y < 0 || p.y > 1) p.vy *= -1;
        }
      }
      const link = Math.min(w, h) * 0.34;
      for (let i = 0; i < N; i++) {
        for (let j = i + 1; j < N; j++) {
          const a = pts[i];
          const b = pts[j];
          const dx = (a.x - b.x) * w;
          const dy = (a.y - b.y) * h;
          const d = Math.sqrt(dx * dx + dy * dy);
          if (d < link) {
            ctx.strokeStyle = `rgba(${a.c}, ${(1 - d / link) * 0.24})`;
            ctx.lineWidth = 1;
            ctx.beginPath();
            ctx.moveTo(a.x * w, a.y * h);
            ctx.lineTo(b.x * w, b.y * h);
            ctx.stroke();
          }
        }
      }
      for (const p of pts) {
        ctx.fillStyle = `rgba(${p.c}, 0.9)`;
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
    const rx = ((e.clientY - r.top) / r.height - 0.5) * -12;
    const ry = ((e.clientX - r.left) / r.width - 0.5) * 14;
    el.style.transform = `perspective(1100px) rotateX(${rx}deg) rotateY(${ry}deg)`;
  };
  const onLeave = () => {
    if (wrapRef.current) wrapRef.current.style.transform = "perspective(1100px) rotateX(0deg) rotateY(0deg)";
  };

  return (
    <div
      className="relative h-[430px] w-full select-none overflow-hidden sm:h-[520px] lg:h-[560px]"
      onMouseMove={onMove}
      onMouseLeave={onLeave}
      aria-hidden="true"
    >
      <canvas ref={canvasRef} className="absolute inset-0 h-full w-full" />

      {/* perspective grid floor */}
      <div className="floor" />

      <div ref={wrapRef} className="tilt absolute inset-0" style={{ transformStyle: "preserve-3d" }}>
        {/* glow halos behind the core */}
        <div className="halo halo-a" />
        <div className="halo halo-b" />

        {/* orbit rings */}
        <div className="ring ring-a" />
        <div className="ring ring-b" />
        <div className="ring ring-c" />

        {/* orbiting social post cards */}
        {ITEMS.map((item, i) => {
          const Icon = item.Icon;
          return (
            <div
              key={item.label}
              className={`orbiter ${item.ring === "a" ? "orbiter-a" : "orbiter-b"}`}
              style={
                {
                  "--angle": `${item.angle}deg`,
                  "--dur": `${item.ring === "a" ? 24 : 36}s`,
                  "--delay": `${-i * 1.4}s`,
                } as React.CSSProperties
              }
            >
              <div className="postcard">
                <span className="postcard-icon" style={{ background: item.color }}>
                  <Icon size={12} strokeWidth={2.6} />
                </span>
                <span className="postcard-copy">
                  <strong>{item.label}</strong>
                  <em>{item.meta}</em>
                </span>
              </div>
            </div>
          );
        })}

        {/* central 3D brand cube */}
        <div className="cube-stage">
          <div className={`cube ${reduced ? "cube-static" : ""}`}>
            <div className="cube-face face-front">Brand</div>
            <div className="cube-face face-right">AI</div>
            <div className="cube-face face-back">CRM</div>
            <div className="cube-face face-left">ROI</div>
            <div className="cube-face face-top" />
            <div className="cube-face face-bottom" />
          </div>
        </div>

        {/* floating 3D phone preview */}
        <div className="phone-pos">
          <div className="phone">
            <div className="phone-screen">
              <div className="phone-head">
                <span className="phone-avatar" />
                <span>yourbrand</span>
                <span className="phone-live" />
              </div>
              <div className="phone-media">
                <Sparkles size={14} />
                <span>AI made this</span>
              </div>
              <div className="phone-actions">
                <Heart size={12} />
                <MessageCircle size={12} />
                <TrendingUp size={12} />
              </div>
              <div className="phone-lines">
                <span />
                <span />
              </div>
            </div>
          </div>
        </div>

        {/* floating KPI pill */}
        <div className="kpi">
          <span className="kpi-icon">
            <TrendingUp size={12} />
          </span>
          <span className="kpi-copy">
            <em>Engagement</em>
            <strong>+214%</strong>
          </span>
        </div>
      </div>

      <style jsx>{`
        .tilt {
          transition: transform 0.35s cubic-bezier(0.16, 1, 0.3, 1);
        }

        .floor {
          position: absolute;
          left: -12%;
          right: -12%;
          bottom: -8%;
          height: 56%;
          background-image:
            linear-gradient(rgba(139, 92, 246, 0.3) 1px, transparent 1px),
            linear-gradient(90deg, rgba(139, 92, 246, 0.3) 1px, transparent 1px);
          background-size: 46px 46px;
          transform: perspective(420px) rotateX(68deg);
          transform-origin: 50% 100%;
          -webkit-mask-image: radial-gradient(ellipse at 50% 100%, #000 8%, transparent 70%);
          mask-image: radial-gradient(ellipse at 50% 100%, #000 8%, transparent 70%);
          opacity: 0.5;
          pointer-events: none;
        }

        .halo {
          position: absolute;
          left: 50%;
          top: 47%;
          border-radius: 9999px;
          transform: translate(-50%, -50%);
          pointer-events: none;
        }
        .halo-a {
          width: 230px;
          height: 230px;
          background: radial-gradient(circle, rgba(139, 92, 246, 0.55), rgba(255, 45, 149, 0.18) 45%, transparent 70%);
          filter: blur(18px);
          animation: lp-pulse 5s ease-in-out infinite;
        }
        .halo-b {
          width: 380px;
          height: 380px;
          border: 1px solid rgba(167, 139, 250, 0.25);
          box-shadow: 0 0 60px rgba(139, 92, 246, 0.25) inset;
          opacity: 0.7;
        }
        @keyframes lp-pulse {
          0%, 100% { opacity: 0.75; transform: translate(-50%, -50%) scale(1); }
          50% { opacity: 1; transform: translate(-50%, -50%) scale(1.12); }
        }

        .ring {
          position: absolute;
          left: 50%;
          top: 47%;
          border-radius: 9999px;
          transform: translate(-50%, -50%) rotateX(66deg);
          pointer-events: none;
        }
        .ring-a {
          width: 340px;
          height: 340px;
          border: 1px dashed rgba(167, 139, 250, 0.45);
          animation: lp-ring 30s linear infinite;
        }
        .ring-b {
          width: 496px;
          height: 496px;
          border: 1px dashed rgba(255, 45, 149, 0.32);
          animation: lp-ring 46s linear infinite reverse;
        }
        .ring-c {
          width: 620px;
          height: 620px;
          border: 1px solid rgba(34, 211, 238, 0.16);
          box-shadow: 0 0 80px -20px rgba(34, 211, 238, 0.35);
        }
        @keyframes lp-ring {
          from { transform: translate(-50%, -50%) rotateX(66deg) rotateZ(0deg); }
          to { transform: translate(-50%, -50%) rotateX(66deg) rotateZ(360deg); }
        }

        .orbiter {
          position: absolute;
          left: 50%;
          top: 47%;
          width: 0;
          height: 0;
          transform-style: preserve-3d;
          transform: rotateX(66deg);
          animation: lp-orbit var(--dur) linear infinite;
          animation-delay: var(--delay);
        }
        .orbiter-a { --radius: 170px; }
        .orbiter-b { --radius: 248px; }

        .postcard {
          position: absolute;
          left: 0;
          top: 0;
          display: flex;
          align-items: center;
          gap: 7px;
          padding: 6px 11px 6px 6px;
          border-radius: 13px;
          border: 1px solid rgba(255, 255, 255, 0.16);
          background: linear-gradient(150deg, rgba(24, 20, 48, 0.94), rgba(9, 8, 20, 0.88));
          box-shadow: 0 14px 34px -12px rgba(0, 0, 0, 0.85), inset 0 1px 0 rgba(255, 255, 255, 0.08);
          white-space: nowrap;
          animation: lp-orbit-counter var(--dur) linear infinite;
          animation-delay: var(--delay);
          transform: rotateZ(var(--angle)) translateY(calc(var(--radius) * -1)) rotateX(-66deg)
            rotateZ(calc(var(--angle) * -1)) translate(-50%, -50%);
        }
        @keyframes lp-orbit {
          from { transform: rotateX(66deg) rotateZ(0deg); }
          to { transform: rotateX(66deg) rotateZ(360deg); }
        }
        @keyframes lp-orbit-counter {
          from {
            transform: rotateZ(var(--angle)) translateY(calc(var(--radius) * -1)) rotateX(-66deg)
              rotateZ(calc(var(--angle) * -1)) rotateZ(0deg) translate(-50%, -50%);
          }
          to {
            transform: rotateZ(var(--angle)) translateY(calc(var(--radius) * -1)) rotateX(-66deg)
              rotateZ(calc(var(--angle) * -1)) rotateZ(-360deg) translate(-50%, -50%);
          }
        }

        .postcard-icon {
          display: inline-flex;
          align-items: center;
          justify-content: center;
          width: 22px;
          height: 22px;
          flex: none;
          border-radius: 7px;
          color: #0a0a14;
        }
        .postcard-copy {
          display: flex;
          flex-direction: column;
          gap: 2px;
          line-height: 1.1;
        }
        .postcard-copy strong {
          font-size: 11px;
          font-weight: 700;
          letter-spacing: 0.01em;
          color: #f6f3ff;
        }
        .postcard-copy em {
          font-style: normal;
          font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
          font-size: 9px;
          color: #a6a3c2;
        }

        .cube-stage {
          --cube: 128px;
          --half: 64px;
          position: absolute;
          left: 50%;
          top: 47%;
          width: var(--cube);
          height: var(--cube);
          margin-left: calc(var(--cube) / -2);
          margin-top: calc(var(--cube) / -2);
          perspective: 900px;
          z-index: 4;
        }
        .cube {
          position: absolute;
          inset: 0;
          transform-style: preserve-3d;
          animation: lp-cube 16s linear infinite;
        }
        .cube-static {
          animation: none;
          transform: rotateX(-16deg) rotateY(32deg);
        }
        @keyframes lp-cube {
          from { transform: rotateX(-16deg) rotateY(0deg); }
          to { transform: rotateX(-16deg) rotateY(360deg); }
        }
        .cube-face {
          position: absolute;
          inset: 0;
          display: flex;
          align-items: center;
          justify-content: center;
          border-radius: 10px;
          border: 1px solid rgba(255, 255, 255, 0.36);
          font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
          font-size: 12px;
          font-weight: 800;
          letter-spacing: 0.08em;
          text-transform: uppercase;
          color: #ffffff;
          background: linear-gradient(160deg, rgba(139, 92, 246, 0.85), rgba(20, 16, 40, 0.92));
          box-shadow: inset 0 0 24px rgba(255, 255, 255, 0.14), 0 0 30px -8px rgba(139, 92, 246, 0.8);
        }
        .face-front { transform: translateZ(var(--half)); }
        .face-right {
          transform: rotateY(90deg) translateZ(var(--half));
          background: linear-gradient(160deg, rgba(255, 45, 149, 0.85), rgba(24, 12, 34, 0.92));
        }
        .face-back {
          transform: rotateY(180deg) translateZ(var(--half));
          background: linear-gradient(160deg, rgba(79, 124, 255, 0.85), rgba(14, 16, 38, 0.92));
        }
        .face-left {
          transform: rotateY(-90deg) translateZ(var(--half));
          background: linear-gradient(160deg, rgba(200, 255, 61, 0.8), rgba(20, 26, 12, 0.92));
          color: #0a0a14;
          border-color: rgba(10, 10, 20, 0.4);
        }
        .face-top {
          transform: rotateX(90deg) translateZ(var(--half));
          background: linear-gradient(160deg, rgba(167, 139, 250, 0.7), rgba(20, 16, 40, 0.9));
        }
        .face-bottom {
          transform: rotateX(-90deg) translateZ(var(--half));
          background: rgba(12, 10, 24, 0.9);
        }

        .phone-pos {
          position: absolute;
          right: 5%;
          bottom: 7%;
          perspective: 700px;
          z-index: 6;
        }
        .phone {
          width: 128px;
          transform-style: preserve-3d;
          animation: lp-phone-float 7s ease-in-out infinite;
        }
        .phone-screen {
          display: flex;
          flex-direction: column;
          gap: 7px;
          padding: 10px 9px 11px;
          border-radius: 20px;
          border: 1px solid rgba(255, 255, 255, 0.16);
          background: linear-gradient(165deg, rgba(24, 20, 48, 0.96), rgba(9, 8, 20, 0.96));
          box-shadow: 0 26px 60px -22px rgba(0, 0, 0, 0.9), inset 0 1px 0 rgba(255, 255, 255, 0.12);
        }
        .phone-head {
          display: flex;
          align-items: center;
          gap: 5px;
          font-size: 8px;
          font-weight: 700;
          color: #f6f3ff;
        }
        .phone-avatar {
          width: 14px;
          height: 14px;
          flex: none;
          border-radius: 9999px;
          background: linear-gradient(135deg, #8b5cf6, #ff2d95);
        }
        .phone-live {
          margin-left: auto;
          width: 6px;
          height: 6px;
          border-radius: 9999px;
          background: #c8ff3d;
          box-shadow: 0 0 8px #c8ff3d;
        }
        .phone-media {
          height: 74px;
          display: flex;
          flex-direction: column;
          align-items: center;
          justify-content: center;
          gap: 4px;
          border-radius: 11px;
          background: linear-gradient(135deg, #8b5cf6, #ff2d95 55%, #ffb84d);
          font-size: 8px;
          font-weight: 800;
          color: rgba(255, 255, 255, 0.96);
        }
        .phone-actions {
          display: flex;
          align-items: center;
          gap: 6px;
          color: #ff5db1;
        }
        .phone-lines {
          display: flex;
          flex-direction: column;
          gap: 4px;
        }
        .phone-lines span {
          display: block;
          height: 4px;
          border-radius: 9999px;
          background: rgba(255, 255, 255, 0.18);
        }
        .phone-lines span:last-child {
          width: 60%;
          background: rgba(255, 255, 255, 0.1);
        }
        @keyframes lp-phone-float {
          0%, 100% { transform: rotateY(-18deg) rotateX(8deg) rotateZ(4deg) translateY(0); }
          50% { transform: rotateY(-12deg) rotateX(5deg) rotateZ(2deg) translateY(-10px); }
        }

        .kpi {
          position: absolute;
          left: 3%;
          top: 7%;
          z-index: 6;
          display: flex;
          align-items: center;
          gap: 8px;
          padding: 8px 12px 8px 8px;
          border-radius: 14px;
          border: 1px solid rgba(200, 255, 61, 0.35);
          background: rgba(12, 12, 26, 0.84);
          box-shadow: 0 14px 34px -14px rgba(200, 255, 61, 0.5);
          -webkit-backdrop-filter: blur(8px);
          backdrop-filter: blur(8px);
          animation: lp-kpi-float 6.5s ease-in-out infinite;
        }
        .kpi-icon {
          display: inline-flex;
          align-items: center;
          justify-content: center;
          width: 22px;
          height: 22px;
          border-radius: 7px;
          background: #c8ff3d;
          color: #0a0a14;
        }
        .kpi-copy {
          display: flex;
          flex-direction: column;
          line-height: 1.1;
        }
        .kpi-copy em {
          font-style: normal;
          font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
          font-size: 8px;
          letter-spacing: 0.08em;
          text-transform: uppercase;
          color: #a6a3c2;
        }
        .kpi-copy strong {
          font-size: 13px;
          font-weight: 800;
          color: #c8ff3d;
        }
        @keyframes lp-kpi-float {
          0%, 100% { transform: translateY(0) rotate(-3deg); }
          50% { transform: translateY(-9px) rotate(-1deg); }
        }

        @media (max-width: 640px) {
          .orbiter-a { --radius: 96px; }
          .orbiter-b { --radius: 146px; }
          .ring-a { width: 192px; height: 192px; }
          .ring-b { width: 292px; height: 292px; }
          .ring-c { display: none; }
          .cube-stage { --cube: 88px; --half: 44px; }
          .cube-face { font-size: 8px; border-radius: 8px; }
          .postcard { gap: 5px; padding: 4px 7px 4px 4px; border-radius: 9px; }
          .postcard-icon { width: 16px; height: 16px; border-radius: 5px; }
          .postcard-copy strong { font-size: 8px; }
          .postcard-copy em { display: none; }
          .phone-pos { right: 3%; bottom: 4%; }
          .phone { width: 92px; }
          .phone-media { height: 50px; }
          .kpi { left: 2%; top: 4%; padding: 6px 9px 6px 6px; }
          .halo-a { width: 160px; height: 160px; }
          .halo-b { width: 260px; height: 260px; }
          .floor { background-size: 30px 30px; }
        }

        @media (prefers-reduced-motion: reduce) {
          .orbiter,
          .postcard,
          .cube,
          .ring-a,
          .ring-b,
          .halo-a,
          .phone,
          .kpi {
            animation: none !important;
          }
        }
      `}</style>
    </div>
  );
}

export function trackOrbitView() {
  trackEvent("landing_view", { scene: "orbit" });
}
