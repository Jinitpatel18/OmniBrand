"use client";

/**
 * Animated favicon: draws the OmniBrand "orbit" mark on a small canvas and
 * swaps the tab icon every ~70ms. Browsers do not animate SVG favicons
 * everywhere, so this JS frame loop makes the icon spin in Chrome/Edge/Firefox.
 * Falls back silently to the static SVG when JS or canvas is not available.
 */

import { useEffect } from "react";

const SIZE = 64;
const FRAME_MS = 70;

function roundRectPath(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function drawFrame(ctx: CanvasRenderingContext2D, t: number) {
  ctx.clearRect(0, 0, SIZE, SIZE);

  // background tile
  const bg = ctx.createLinearGradient(0, 0, SIZE, SIZE);
  bg.addColorStop(0, "#0b1033");
  bg.addColorStop(0.55, "#1e1b4b");
  bg.addColorStop(1, "#3b1d8f");
  roundRectPath(ctx, 0, 0, SIZE, SIZE, 15);
  ctx.fillStyle = bg;
  ctx.fill();

  // center glow
  const glow = ctx.createRadialGradient(32, 32, 0, 32, 32, 30);
  glow.addColorStop(0, "rgba(139,92,246,0.55)");
  glow.addColorStop(1, "rgba(139,92,246,0)");
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(32, 32, 30, 0, Math.PI * 2);
  ctx.fill();

  // orbit ring: bright arc that turns slowly
  const ring = ctx.createLinearGradient(18, 18, 46, 46);
  ring.addColorStop(0, "#22d3ee");
  ring.addColorStop(0.5, "#a78bfa");
  ring.addColorStop(1, "#f472b6");
  const ringRot = t * 0.9;
  ctx.strokeStyle = ring;
  ctx.lineWidth = 3.6;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.arc(32, 32, 14, ringRot, ringRot + Math.PI * 1.5);
  ctx.stroke();

  // orbiting social dots
  const dots: Array<[number, number, string]> = [
    [0, 3.0, "#22d3ee"],
    [(Math.PI * 2) / 3, 2.6, "#f472b6"],
    [(Math.PI * 4) / 3, 2.6, "#a78bfa"],
  ];
  const speeds = [1.9, -1.25, 1.05];
  dots.forEach(([offset, r, color], i) => {
    const a = offset + t * speeds[i];
    const x = 32 + Math.cos(a) * 21;
    const y = 32 + Math.sin(a) * 21;
    ctx.save();
    ctx.shadowColor = color;
    ctx.shadowBlur = 6;
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  });

  // centre earth orb
  const orb = ctx.createRadialGradient(30, 29.5, 0.5, 32, 32, 7.2);
  orb.addColorStop(0, "#93c5fd");
  orb.addColorStop(0.5, "#2563eb");
  orb.addColorStop(1, "#0f766e");
  ctx.fillStyle = orb;
  ctx.beginPath();
  ctx.arc(32, 32, 6.6, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = "rgba(255,255,255,0.45)";
  ctx.lineWidth = 1;
  ctx.stroke();

  // highlight
  ctx.fillStyle = "rgba(255,255,255,0.5)";
  ctx.beginPath();
  ctx.ellipse(29.8, 29.5, 2.1, 1.3, -0.5, 0, Math.PI * 2);
  ctx.fill();
}

export function AnimatedFavicon() {
  useEffect(() => {
    if (typeof window === "undefined") return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    const canvas = document.createElement("canvas");
    canvas.width = SIZE;
    canvas.height = SIZE;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    // Create our own dedicated animated icon link without removing React-managed
    // <link rel="icon"> nodes (removing React-owned head nodes causes removeChild(null) on navigation).
    const link = document.createElement("link");
    link.rel = "icon";
    link.type = "image/png";
    link.setAttribute("data-animated-favicon", "true");
    document.head.appendChild(link);

    let raf = 0;
    let lastDraw = 0;
    const start = performance.now();

    const tick = (now: number) => {
      raf = requestAnimationFrame(tick);
      if (document.hidden) return;
      if (now - lastDraw < FRAME_MS) return;
      lastDraw = now;
      drawFrame(ctx, (now - start) / 1000);
      link.href = canvas.toDataURL("image/png");
    };
    raf = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(raf);
      link.parentNode?.removeChild(link);
    };
  }, []);

  return null;
}
