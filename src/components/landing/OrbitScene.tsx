"use client";

import "./orbit-scene.css";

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

    </div>
  );
}

export function trackOrbitView() {
  trackEvent("landing_view", { scene: "orbit" });
}
