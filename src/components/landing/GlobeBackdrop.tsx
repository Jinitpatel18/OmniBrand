"use client";

/**
 * Landing page background scene — "SOCIAL EARTH".
 *
 * A fixed, pointer-events-none 3D background layer that sits BEHIND the
 * landing sections. It stays hidden while the hero (with OrbitScene) is
 * on screen, then fades in once the hero scrolls out of view.
 *
 * Scene: a slow-rotating CSS 3D Earth in the centre, surrounded by glowing
 * 3D orbit tracks (with moving light trails) and REAL social brand logos
 * (Instagram, WhatsApp, Facebook, LinkedIn, X, YouTube, TikTok, Telegram)
 * orbiting on two tilted rings. Logo paths come from Simple Icons (CC0).
 * Real perspective gives depth (logos at the back look smaller).
 * `prefers-reduced-motion` stops all movement.
 */

import { useEffect, useState } from "react";
import { EARTH_MAP_PATH } from "./earth-map";

interface BrandLogo {
  label: string;
  /** Brand colour for glow + badge accents. */
  color: string;
  /** Badge background (app-icon style). */
  bg: string;
  /** Icon glyph colour. */
  fg: string;
  /** Simple Icons path (viewBox 0 0 24 24). */
  path: string;
}

const LOGOS: Record<string, BrandLogo> = {
  instagram: {
    label: "Instagram",
    color: "#E1306C",
    bg: "radial-gradient(circle at 30% 107%, #fdf497 0%, #fdf497 5%, #fd5949 45%, #d6249f 60%, #285AEB 90%)",
    fg: "#ffffff",
    path: "M7.0301.084c-1.2768.0602-2.1487.264-2.911.5634-.7888.3075-1.4575.72-2.1228 1.3877-.6652.6677-1.075 1.3368-1.3802 2.127-.2954.7638-.4956 1.6365-.552 2.914-.0564 1.2775-.0689 1.6882-.0626 4.947.0062 3.2586.0206 3.6671.0825 4.9473.061 1.2765.264 2.1482.5635 2.9107.308.7889.72 1.4573 1.388 2.1228.6679.6655 1.3365 1.0743 2.1285 1.38.7632.295 1.6361.4961 2.9134.552 1.2773.056 1.6884.069 4.9462.0627 3.2578-.0062 3.668-.0207 4.9478-.0814 1.28-.0607 2.147-.2652 2.9098-.5633.7889-.3086 1.4578-.72 2.1228-1.3881.665-.6682 1.0745-1.3378 1.3795-2.1284.2957-.7632.4966-1.636.552-2.9124.056-1.2809.0692-1.6898.063-4.948-.0063-3.2583-.021-3.6668-.0817-4.9465-.0607-1.2797-.264-2.1487-.5633-2.9117-.3084-.7889-.72-1.4568-1.3876-2.1228C21.2982 1.33 20.628.9208 19.8378.6165 19.074.321 18.2017.1197 16.9244.0645 15.6471.0093 15.236-.005 11.977.0014 8.718.0076 8.31.0215 7.0301.0839m.1402 21.6932c-1.17-.0509-1.8053-.2453-2.2287-.408-.5606-.216-.96-.4771-1.3819-.895-.422-.4178-.6811-.8186-.9-1.378-.1644-.4234-.3624-1.058-.4171-2.228-.0595-1.2645-.072-1.6442-.079-4.848-.007-3.2037.0053-3.583.0607-4.848.05-1.169.2456-1.805.408-2.2282.216-.5613.4762-.96.895-1.3816.4188-.4217.8184-.6814 1.3783-.9003.423-.1651 1.0575-.3614 2.227-.4171 1.2655-.06 1.6447-.072 4.848-.079 3.2033-.007 3.5835.005 4.8495.0608 1.169.0508 1.8053.2445 2.228.408.5608.216.96.4754 1.3816.895.4217.4194.6816.8176.9005 1.3787.1653.4217.3617 1.056.4169 2.2263.0602 1.2655.0739 1.645.0796 4.848.0058 3.203-.0055 3.5834-.061 4.848-.051 1.17-.245 1.8055-.408 2.2294-.216.5604-.4763.96-.8954 1.3814-.419.4215-.8181.6811-1.3783.9-.4224.1649-1.0577.3617-2.2262.4174-1.2656.0595-1.6448.072-4.8493.079-3.2045.007-3.5825-.006-4.848-.0608M16.953 5.5864A1.44 1.44 0 1 0 18.39 4.144a1.44 1.44 0 0 0-1.437 1.4424M5.8385 12.012c.0067 3.4032 2.7706 6.1557 6.173 6.1493 3.4026-.0065 6.157-2.7701 6.1506-6.1733-.0065-3.4032-2.771-6.1565-6.174-6.1498-3.403.0067-6.156 2.771-6.1496 6.1738M8 12.0077a4 4 0 1 1 4.008 3.9921A3.9996 3.9996 0 0 1 8 12.0077",
  },
  whatsapp: {
    label: "WhatsApp",
    color: "#25D366",
    bg: "linear-gradient(150deg, #3be289, #128C7E)",
    fg: "#ffffff",
    path: "M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413Z",
  },
  facebook: {
    label: "Facebook",
    color: "#1877F2",
    bg: "linear-gradient(150deg, #4293ff, #0b5fce)",
    fg: "#ffffff",
    path: "M9.101 23.691v-7.98H6.627v-3.667h2.474v-1.58c0-4.085 1.848-5.978 5.858-5.978.401 0 .955.042 1.468.103a8.68 8.68 0 0 1 1.141.195v3.325a8.623 8.623 0 0 0-.653-.036 26.805 26.805 0 0 0-.733-.009c-.707 0-1.259.096-1.675.309a1.686 1.686 0 0 0-.679.622c-.258.42-.374.995-.374 1.752v1.297h3.919l-.386 2.103-.287 1.564h-3.246v8.245C19.396 23.238 24 18.179 24 12.044c0-6.627-5.373-12-12-12s-12 5.373-12 12c0 5.628 3.874 10.35 9.101 11.647Z",
  },
  linkedin: {
    label: "LinkedIn",
    color: "#0A66C2",
    bg: "linear-gradient(150deg, #2f8ae0, #0a5aa8)",
    fg: "#ffffff",
    path: "M20.447 20.452h-3.554v-5.569c0-1.328-.027-3.037-1.852-3.037-1.853 0-2.136 1.445-2.136 2.939v5.667H9.351V9h3.414v1.561h.046c.477-.9 1.637-1.85 3.37-1.85 3.601 0 4.267 2.37 4.267 5.455v6.286zM5.337 7.433c-1.144 0-2.063-.926-2.063-2.065 0-1.138.92-2.063 2.063-2.063 1.14 0 2.064.925 2.064 2.063 0 1.139-.925 2.065-2.064 2.065zm1.782 13.019H3.555V9h3.564v11.452zM22.225 0H1.771C.792 0 0 .774 0 1.729v20.542C0 23.227.792 24 1.771 24h20.451C23.2 24 24 23.227 24 22.271V1.729C24 .774 23.2 0 22.222 0h.003z",
  },
  x: {
    label: "X",
    color: "#e9e6ff",
    bg: "linear-gradient(150deg, #23232e, #050508)",
    fg: "#ffffff",
    path: "M18.901 1.153h3.68l-8.04 9.19L24 22.846h-7.406l-5.8-7.584-6.638 7.584H.474l8.6-9.83L0 1.154h7.594l5.243 6.932ZM17.61 20.644h2.039L6.486 3.24H4.298Z",
  },
  youtube: {
    label: "YouTube",
    color: "#FF0000",
    bg: "linear-gradient(150deg, #ff5a5a, #d90000)",
    fg: "#ffffff",
    path: "M23.498 6.186a3.016 3.016 0 0 0-2.122-2.136C19.505 3.545 12 3.545 12 3.545s-7.505 0-9.377.505A3.017 3.017 0 0 0 .502 6.186C0 8.07 0 12 0 12s0 3.93.502 5.814a3.016 3.016 0 0 0 2.122 2.136c1.871.505 9.376.505 9.376.505s7.505 0 9.377-.505a3.015 3.015 0 0 0 2.122-2.136C24 15.93 24 12 24 12s0-3.93-.502-5.814zM9.545 15.568V8.432L15.818 12l-6.273 3.568z",
  },
  tiktok: {
    label: "TikTok",
    color: "#FE2C55",
    bg: "linear-gradient(150deg, #1c1b26, #000000)",
    fg: "#ffffff",
    path: "M12.525.02c1.31-.02 2.61-.01 3.91-.02.08 1.53.63 3.09 1.75 4.17 1.12 1.11 2.7 1.62 4.24 1.79v4.03c-1.44-.05-2.89-.35-4.2-.97-.57-.26-1.1-.59-1.62-.93-.01 2.92.01 5.84-.02 8.75-.08 1.4-.54 2.79-1.35 3.94-1.31 1.92-3.58 3.17-5.91 3.21-1.43.08-2.86-.31-4.08-1.03-2.02-1.19-3.44-3.37-3.65-5.71-.02-.5-.03-1-.01-1.49.18-1.9 1.12-3.72 2.58-4.96 1.66-1.44 3.98-2.13 6.15-1.72.02 1.48-.04 2.96-.04 4.44-.99-.32-2.15-.23-3.02.37-.63.41-1.11 1.04-1.36 1.75-.21.51-.15 1.07-.14 1.61.24 1.64 1.82 3.02 3.5 2.87 1.12-.01 2.19-.66 2.77-1.61.19-.33.4-.67.41-1.06.1-1.79.06-3.57.07-5.36.01-4.03-.01-8.05.02-12.07z",
  },
  telegram: {
    label: "Telegram",
    color: "#26A5E4",
    bg: "linear-gradient(150deg, #4fc3f7, #0f7fb8)",
    fg: "#ffffff",
    path: "M11.944 0A12 12 0 0 0 0 12a12 12 0 0 0 12 12 12 12 0 0 0 12-12A12 12 0 0 0 12 0a12 12 0 0 0-.056 0zm4.962 7.224c.1-.002.321.023.465.14a.506.506 0 0 1 .171.325c.016.093.036.306.02.472-.18 1.898-.962 6.502-1.36 8.627-.168.9-.499 1.201-.82 1.23-.696.065-1.225-.46-1.9-.902-1.056-.693-1.653-1.124-2.678-1.8-1.185-.78-.417-1.21.258-1.91.177-.184 3.247-2.977 3.307-3.23.007-.032.014-.15-.056-.212s-.174-.041-.249-.024c-.106.024-1.793 1.14-5.061 3.345-.48.33-.913.49-1.302.48-.428-.008-1.252-.241-1.865-.44-.752-.245-1.349-.374-1.297-.789.027-.216.325-.437.893-.663 3.498-1.524 5.83-2.529 6.998-3.014 3.332-1.386 4.025-1.627 4.476-1.635z",
  },
};

interface GlobeItem {
  key: keyof typeof LOGOS;
  ring: "a" | "b";
  angle: number;
}

const RING_A: GlobeItem[] = [
  { key: "instagram", ring: "a", angle: 0 },
  { key: "whatsapp", ring: "a", angle: 60 },
  { key: "facebook", ring: "a", angle: 120 },
  { key: "x", ring: "a", angle: 180 },
  { key: "youtube", ring: "a", angle: 240 },
  { key: "linkedin", ring: "a", angle: 300 },
];

const RING_B: GlobeItem[] = [
  { key: "telegram", ring: "b", angle: 30 },
  { key: "tiktok", ring: "b", angle: 120 },
  { key: "instagram", ring: "b", angle: 210 },
  { key: "facebook", ring: "b", angle: 300 },
];

const ITEMS: GlobeItem[] = [...RING_A, ...RING_B];

/* Orbit definitions — track visuals and logo orbiters share the same values. */
const RING_A_RADIUS = "clamp(175px, 33vmin, 310px)";
const RING_B_RADIUS = "clamp(235px, 45vmin, 420px)";
const RING_C_RADIUS = "clamp(205px, 39vmin, 365px)";
const RING_A_TILT = "68deg";
const RING_B_TILT = "58deg";
const RING_C_TILT = "76deg";

const TRACKS = [
  { key: "a", radius: RING_A_RADIUS, tilt: RING_A_TILT, arc: "7s", reverse: false },
  { key: "b", radius: RING_B_RADIUS, tilt: RING_B_TILT, arc: "10s", reverse: true },
  { key: "c", radius: RING_C_RADIUS, tilt: RING_C_TILT, arc: "14s", reverse: false },
];

/* Real world map texture (equirectangular) — tiled horizontally for spin. */
const EARTH_TEXTURE =
  "data:image/svg+xml;utf8," +
  encodeURIComponent(
    `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 360 180' preserveAspectRatio='none'>
      <defs>
        <linearGradient id='land' x1='0' y1='0' x2='0' y2='1'>
          <stop offset='0' stop-color='#6ee7b7'/>
          <stop offset='0.35' stop-color='#34d399'/>
          <stop offset='0.7' stop-color='#10a774'/>
          <stop offset='1' stop-color='#0b7d5c'/>
        </linearGradient>
        <path id='m' d='${EARTH_MAP_PATH}'/>
      </defs>
      <g fill='url(#land)' stroke='#bbf7d0' stroke-width='0.22' stroke-opacity='0.4' stroke-linejoin='round'>
        <use href='#m' x='-360'/>
        <use href='#m'/>
        <use href='#m' x='360'/>
      </g>
    </svg>`,
  );

/* Soft cloud layer — tiled horizontally, drifts slower than the land. */
const CLOUD_TEXTURE =
  "data:image/svg+xml;utf8," +
  encodeURIComponent(
    `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 360 180' preserveAspectRatio='none'>
      <defs>
        <filter id='b' x='-20%' y='-20%' width='140%' height='140%'>
          <feGaussianBlur stdDeviation='2.6'/>
        </filter>
      </defs>
      <g fill='#ffffff' filter='url(#b)' opacity='0.8'>
        <g id='c'>
          <ellipse cx='52' cy='46' rx='44' ry='12'/>
          <ellipse cx='88' cy='38' rx='26' ry='8'/>
          <ellipse cx='140' cy='72' rx='38' ry='10'/>
          <ellipse cx='176' cy='66' rx='22' ry='7'/>
          <ellipse cx='34' cy='112' rx='30' ry='9'/>
          <ellipse cx='104' cy='128' rx='46' ry='11'/>
          <ellipse cx='214' cy='40' rx='34' ry='9'/>
          <ellipse cx='262' cy='88' rx='42' ry='11'/>
          <ellipse cx='300' cy='140' rx='36' ry='10'/>
          <ellipse cx='226' cy='156' rx='30' ry='8'/>
          <ellipse cx='150' cy='22' rx='30' ry='7'/>
          <ellipse cx='330' cy='30' rx='26' ry='8'/>
        </g>
        <use href='#c' x='360'/>
        <use href='#c' x='-360'/>
      </g>
    </svg>`,
  );

/* Night-side city lights — warm dots placed on real city locations (equirectangular). */
const NIGHT_TEXTURE =
  "data:image/svg+xml;utf8," +
  encodeURIComponent(
    `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 360 180' preserveAspectRatio='none'>
      <defs>
        <filter id='g' x='-200%' y='-200%' width='500%' height='500%'>
          <feGaussianBlur stdDeviation='0.8'/>
        </filter>
        <g id='l'>
          ${[
            [-0.1, 51.5], [2.3, 48.8], [31.2, 30], [3.4, 6.5], [28, -26],
            [37.6, 55.7], [29, 41], [72.8, 19], [77.2, 28.6], [77.6, 13],
            [103.8, 1.3], [100.5, 13.7], [106.8, -6.2], [116.4, 39.9],
            [121.5, 31.2], [114.2, 22.3], [139.7, 35.7], [127, 37.5],
            [151.2, -33.9], [144.9, -37.8], [-46.6, -23.5], [-43.2, -22.9],
            [-58.4, -34.6], [-77, -12], [-74.1, 4.7], [-99.1, 19.4],
            [-87.6, 41.9], [-74, 40.7], [-79.4, 43.7], [-118.2, 34],
            [-95.4, 29.8], [-80.2, 25.8], [-3.7, 40.4], [13.4, 52.5],
            [30.5, 50.5], [44.4, 33.3], [51.4, 35.7], [67, 24.9],
            [80.3, 13], [88.4, 22.6], [96.2, 16.8], [105.8, 21],
            [113.3, 23.1], [118.1, 24.5], [123.5, 41.8], [129, 35.2],
            [135.5, 34.7], [140.9, 38.3], [145.8, -16.9], [153, -27.5],
            [-38.5, -12.9], [-47.9, -15.8], [-65.2, -10.8], [-70.7, -33.4],
            [-100, 25.7], [-104, 39.7], [-112, 33.4], [-122.3, 47.6],
            [-73.6, 45.5], [-97.7, 30.3], [-84.4, 33.7], [-81.7, 41.5],
          ]
            .map(([lon, lat]) => {
              const x = (lon + 180).toFixed(1);
              const y = (90 - lat).toFixed(1);
              return `<circle cx='${x}' cy='${y}' r='0.9' opacity='0.9'/><circle cx='${x}' cy='${y}' r='2.1' opacity='0.3'/>`;
            })
            .join("")}
        </g>
      </defs>
      <g fill='#ffd27a' filter='url(#g)'>
        <use href='#l'/>
        <use href='#l' x='360'/>
        <use href='#l' x='-360'/>
      </g>
    </svg>`,
  );

export function GlobeBackdrop() {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const hero = document.querySelector("[data-lp-hero]");
    if (!hero || typeof IntersectionObserver === "undefined") return;
    const io = new IntersectionObserver(
      ([entry]) => setVisible(!entry.isIntersecting),
      { threshold: 0.01 },
    );
    io.observe(hero);
    return () => io.disconnect();
  }, []);

  return (
    <div
      className={`gd-backdrop pointer-events-none fixed inset-0 z-0 overflow-hidden transition-opacity duration-700 ${
        visible ? "gd-on opacity-100" : "gd-off opacity-0"
      }`}
      aria-hidden="true"
    >
      {/* deep space dust + soft nebula */}
      <div className="gd-stars" />
      <div className="gd-nebula gd-nebula-a" />
      <div className="gd-nebula gd-nebula-b" />

      <div className="gd-scene">
        {/* atmosphere glow */}
        <div className="gd-halo" />

        {/* rotating Earth */}
        <div className="gd-atmo" />
        <div className="gd-earth">
          <div className="gd-map" />
          <div className="gd-clouds" />
          <div className="gd-grid" />
          <div className="gd-night">
            <div className="gd-night-dots" />
          </div>
          <div className="gd-shade" />
          <div className="gd-spec" />
        </div>

        {/* glowing 3D orbit tracks with moving light trails */}
        {TRACKS.map((t) => (
          <div
            key={t.key}
            className={`gd-track gd-track-${t.key}`}
            style={
              {
                "--radius": t.radius,
                "--tilt": t.tilt,
                "--arc-dur": t.arc,
                "--arc-dir": t.reverse ? "reverse" : "normal",
              } as React.CSSProperties
            }
          >
            <div className="gd-track-arc" />
            <div className="gd-track-spark" />
          </div>
        ))}

        {/* orbiting social brand logos */}
        {ITEMS.map((item, i) => {
          const logo = LOGOS[item.key];
          return (
            <div
              key={`${item.key}-${item.ring}`}
              className={`gd-orbiter gd-orbiter-${item.ring}`}
              style={
                {
                  "--angle": `${item.angle}deg`,
                  "--dur": `${item.ring === "a" ? 30 : 44}s`,
                  "--delay": `${-i * 2.2}s`,
                  "--radius": item.ring === "a" ? RING_A_RADIUS : RING_B_RADIUS,
                  "--tilt": item.ring === "a" ? RING_A_TILT : RING_B_TILT,
                  "--dir": item.ring === "a" ? "normal" : "reverse",
                } as React.CSSProperties
              }
            >
              <div
                className="gd-logo"
                style={
                  {
                    "--glow": logo.color,
                    "--badge-bg": logo.bg,
                    "--badge-fg": logo.fg,
                  } as React.CSSProperties
                }
              >
                <span className="gd-logo-badge">
                  <span className="gd-logo-halo" />
                  <svg
                    className="gd-logo-svg"
                    viewBox="0 0 24 24"
                    fill="currentColor"
                    aria-hidden="true"
                  >
                    <path d={logo.path} />
                  </svg>
                </span>
              </div>
            </div>
          );
        })}
      </div>

      <style jsx>{`
        .gd-backdrop {
          --earth: clamp(160px, 30vmin, 285px);
          background:
            radial-gradient(circle at 50% 50%, rgba(56, 189, 248, 0.1), transparent 46%),
            radial-gradient(circle at 50% 50%, rgba(139, 92, 246, 0.1), transparent 68%);
          perspective: 1300px;
          perspective-origin: 50% 50%;
        }
        .gd-off :global(*) {
          animation-play-state: paused !important;
        }

        /* ---------- deep space ---------- */
        .gd-stars {
          position: absolute;
          inset: 0;
          background-image:
            radial-gradient(1px 1px at 12% 18%, rgba(255, 255, 255, 0.85), transparent),
            radial-gradient(1.5px 1.5px at 78% 12%, rgba(191, 219, 254, 0.8), transparent),
            radial-gradient(1px 1px at 34% 76%, rgba(255, 255, 255, 0.6), transparent),
            radial-gradient(2px 2px at 88% 68%, rgba(196, 181, 253, 0.7), transparent),
            radial-gradient(1px 1px at 58% 88%, rgba(255, 255, 255, 0.5), transparent),
            radial-gradient(1.5px 1.5px at 6% 54%, rgba(125, 211, 252, 0.7), transparent),
            radial-gradient(1px 1px at 46% 8%, rgba(255, 255, 255, 0.55), transparent),
            radial-gradient(1px 1px at 94% 38%, rgba(255, 255, 255, 0.6), transparent),
            radial-gradient(1.5px 1.5px at 22% 36%, rgba(255, 255, 255, 0.45), transparent),
            radial-gradient(1px 1px at 68% 52%, rgba(255, 255, 255, 0.5), transparent),
            radial-gradient(1px 1px at 4% 90%, rgba(255, 255, 255, 0.45), transparent),
            radial-gradient(1px 1px at 72% 30%, rgba(255, 255, 255, 0.4), transparent);
          background-repeat: repeat;
          background-size: 560px 560px;
          opacity: 0.85;
          animation: gd-twinkle 6s ease-in-out infinite;
        }
        @keyframes gd-twinkle {
          0%, 100% { opacity: 0.55; }
          50% { opacity: 0.95; }
        }
        .gd-nebula {
          position: absolute;
          border-radius: 9999px;
          filter: blur(70px);
          opacity: 0.5;
          mix-blend-mode: screen;
        }
        .gd-nebula-a {
          left: -8%;
          top: 18%;
          width: 34vw;
          height: 34vw;
          background: radial-gradient(circle, rgba(37, 99, 235, 0.34), rgba(99, 102, 241, 0.12) 45%, transparent 70%);
          animation: gd-nebula-drift 26s ease-in-out infinite;
        }
        .gd-nebula-b {
          right: -10%;
          bottom: 6%;
          width: 30vw;
          height: 30vw;
          background: radial-gradient(circle, rgba(192, 38, 211, 0.26), rgba(139, 92, 246, 0.1) 46%, transparent 70%);
          animation: gd-nebula-drift 32s ease-in-out infinite reverse;
        }
        @keyframes gd-nebula-drift {
          0%, 100% { transform: translate3d(0, 0, 0) scale(1); }
          50% { transform: translate3d(4%, -5%, 0) scale(1.08); }
        }

        .gd-scene {
          position: absolute;
          left: 50%;
          top: 50%;
          width: 0;
          height: 0;
          transform-style: preserve-3d;
          animation: gd-drift 16s ease-in-out infinite;
        }
        @keyframes gd-drift {
          0%, 100% { transform: translateY(-6px); }
          50% { transform: translateY(6px); }
        }

        .gd-halo {
          position: absolute;
          left: 0;
          top: 0;
          width: calc(var(--earth) * 3.4);
          height: calc(var(--earth) * 3.4);
          transform: translate(-50%, -50%);
          border-radius: 9999px;
          background: radial-gradient(
            circle,
            rgba(56, 189, 248, 0.3),
            rgba(59, 130, 246, 0.14) 34%,
            rgba(139, 92, 246, 0.14) 46%,
            transparent 70%
          );
          filter: blur(10px);
        }

        /* soft blue rim that wraps the globe */
        .gd-atmo {
          position: absolute;
          left: 0;
          top: 0;
          width: calc(var(--earth) * 1.22);
          height: calc(var(--earth) * 1.22);
          transform: translate(-50%, -50%) rotateZ(-8deg) rotateX(16deg);
          border-radius: 9999px;
          background: radial-gradient(
            circle,
            transparent 60%,
            rgba(56, 189, 248, 0.34) 69%,
            rgba(147, 197, 253, 0.5) 72%,
            rgba(99, 102, 241, 0.22) 76%,
            transparent 82%
          );
          filter: blur(2px);
        }

        .gd-earth {
          position: absolute;
          left: 0;
          top: 0;
          width: var(--earth);
          height: var(--earth);
          transform: translate(-50%, -50%) rotateZ(-8deg) rotateX(16deg);
          border-radius: 9999px;
          overflow: hidden;
          background:
            radial-gradient(circle at 30% 24%, #7dd3fc 0%, #3b82f6 20%, #1d4ed8 42%, #172554 72%, #050817 100%);
          box-shadow:
            0 0 36px -2px rgba(125, 211, 252, 0.55),
            0 0 90px 4px rgba(59, 130, 246, 0.42),
            0 0 140px 18px rgba(139, 92, 246, 0.26),
            inset -28px -32px 74px rgba(0, 4, 22, 0.9),
            inset 14px 16px 46px rgba(125, 211, 252, 0.32);
        }

        .gd-map,
        .gd-clouds {
          position: absolute;
          left: 0;
          top: 0;
          width: 200%;
          height: 100%;
          background-size: 50% 100%;
          background-repeat: repeat-x;
        }
        .gd-map {
          background-image: url("${EARTH_TEXTURE}");
          filter: drop-shadow(0 0 1px rgba(2, 44, 34, 0.55));
          animation: gd-map-spin 34s linear infinite;
        }
        .gd-clouds {
          background-image: url("${CLOUD_TEXTURE}");
          opacity: 0.34;
          mix-blend-mode: screen;
          animation: gd-map-spin 52s linear infinite;
        }
        @keyframes gd-map-spin {
          from { transform: translateX(0); }
          to { transform: translateX(-50%); }
        }

        .gd-night {
          position: absolute;
          inset: 0;
          overflow: hidden;
          mix-blend-mode: screen;
          -webkit-mask-image: radial-gradient(circle at 74% 76%, #000 0%, rgba(0, 0, 0, 0.85) 22%, transparent 54%);
          mask-image: radial-gradient(circle at 74% 76%, #000 0%, rgba(0, 0, 0, 0.85) 22%, transparent 54%);
        }
        .gd-night-dots {
          position: absolute;
          left: 0;
          top: 0;
          width: 200%;
          height: 100%;
          background-image: url("${NIGHT_TEXTURE}");
          background-size: 50% 100%;
          background-repeat: repeat-x;
          animation: gd-map-spin 34s linear infinite;
        }

        .gd-grid {
          position: absolute;
          inset: 0;
          border-radius: 9999px;
          background-image:
            repeating-linear-gradient(0deg, rgba(147, 197, 253, 0.14) 0 1px, transparent 1px 26px),
            repeating-linear-gradient(90deg, rgba(147, 197, 253, 0.1) 0 1px, transparent 1px 30px);
          mix-blend-mode: screen;
        }

        .gd-shade {
          position: absolute;
          inset: 0;
          border-radius: 9999px;
          background:
            radial-gradient(circle at 74% 76%, rgba(2, 4, 16, 0.92) 0%, rgba(2, 4, 16, 0.62) 28%, rgba(2, 4, 16, 0) 56%),
            linear-gradient(118deg, transparent 42%, rgba(2, 4, 16, 0.5) 76%, rgba(2, 4, 16, 0.78) 100%);
        }

        /* glossy daylight highlight */
        .gd-spec {
          position: absolute;
          inset: 0;
          border-radius: 9999px;
          background:
            radial-gradient(ellipse at 30% 22%, rgba(255, 255, 255, 0.5) 0%, rgba(255, 255, 255, 0.14) 18%, transparent 38%),
            radial-gradient(circle at 50% 50%, transparent 84%, rgba(125, 211, 252, 0.18) 96%, transparent 100%);
          pointer-events: none;
        }

        /* ---------- 3D orbit tracks ---------- */
        .gd-track {
          position: absolute;
          left: 0;
          top: 0;
          width: calc(var(--radius) * 2);
          height: calc(var(--radius) * 2);
          margin-left: calc(var(--radius) * -1);
          margin-top: calc(var(--radius) * -1);
          border-radius: 9999px;
          transform: rotateX(var(--tilt));
          transform-style: preserve-3d;
          border: 1px solid rgba(196, 181, 253, 0.3);
          box-shadow:
            0 0 26px -2px rgba(139, 92, 246, 0.35),
            inset 0 0 26px -2px rgba(139, 92, 246, 0.22);
          pointer-events: none;
        }
        .gd-track::before {
          content: "";
          position: absolute;
          inset: 9px;
          border-radius: 9999px;
          border: 1px dashed rgba(255, 255, 255, 0.14);
        }
        .gd-track-a {
          border-color: rgba(196, 181, 253, 0.36);
        }
        .gd-track-b {
          border-color: rgba(255, 93, 177, 0.32);
          box-shadow:
            0 0 26px -2px rgba(255, 45, 149, 0.32),
            inset 0 0 26px -2px rgba(255, 45, 149, 0.2);
        }
        .gd-track-c {
          border-color: rgba(34, 211, 238, 0.34);
          box-shadow:
            0 0 26px -2px rgba(34, 211, 238, 0.32),
            inset 0 0 26px -2px rgba(34, 211, 238, 0.2);
          background: radial-gradient(circle, transparent 62%, rgba(34, 211, 238, 0.05) 88%, transparent 100%);
        }

        /* Bright arc that travels along the track */
        .gd-track-arc {
          position: absolute;
          inset: -1px;
          border-radius: 9999px;
          background: conic-gradient(
            from 0deg,
            transparent 0deg 220deg,
            rgba(196, 181, 253, 0) 250deg,
            rgba(196, 181, 253, 0.85) 330deg,
            rgba(255, 255, 255, 0.95) 354deg,
            transparent 360deg
          );
          -webkit-mask-image: radial-gradient(farthest-side, transparent calc(100% - 3px), #000 calc(100% - 2px));
          mask-image: radial-gradient(farthest-side, transparent calc(100% - 3px), #000 calc(100% - 2px));
          filter: drop-shadow(0 0 6px rgba(196, 181, 253, 0.9));
          animation: gd-arc-spin var(--arc-dur) linear infinite var(--arc-dir);
        }
        .gd-track-b .gd-track-arc {
          background: conic-gradient(
            from 0deg,
            transparent 0deg 200deg,
            rgba(255, 93, 177, 0) 240deg,
            rgba(255, 93, 177, 0.85) 325deg,
            rgba(255, 255, 255, 0.95) 354deg,
            transparent 360deg
          );
          filter: drop-shadow(0 0 6px rgba(255, 45, 149, 0.9));
        }
        .gd-track-c .gd-track-arc {
          background: conic-gradient(
            from 0deg,
            transparent 0deg 240deg,
            rgba(34, 211, 238, 0) 270deg,
            rgba(34, 211, 238, 0.75) 330deg,
            rgba(230, 253, 255, 0.9) 354deg,
            transparent 360deg
          );
          filter: drop-shadow(0 0 6px rgba(34, 211, 238, 0.9));
        }
        @keyframes gd-arc-spin {
          from { transform: rotate(0deg); }
          to { transform: rotate(360deg); }
        }

        /* Small glowing head that leads each trail */
        .gd-track-spark {
          position: absolute;
          left: 50%;
          top: 50%;
          width: 7px;
          height: 7px;
          margin: -3.5px 0 0 -3.5px;
          border-radius: 9999px;
          background: #ffffff;
          box-shadow:
            0 0 10px 2px rgba(255, 255, 255, 0.9),
            0 0 20px 6px rgba(196, 181, 253, 0.6);
          animation: gd-spark-orbit var(--arc-dur) linear infinite var(--arc-dir);
        }
        @keyframes gd-spark-orbit {
          from { transform: rotate(0deg) translateY(calc(var(--radius) * -1)); }
          to { transform: rotate(360deg) translateY(calc(var(--radius) * -1)); }
        }
        .gd-track-b .gd-track-spark {
          box-shadow:
            0 0 10px 2px rgba(255, 255, 255, 0.9),
            0 0 20px 6px rgba(255, 45, 149, 0.6);
        }
        .gd-track-c .gd-track-spark {
          box-shadow:
            0 0 10px 2px rgba(255, 255, 255, 0.9),
            0 0 20px 6px rgba(34, 211, 238, 0.6);
        }

        /* ---------- Orbiting logos ---------- */
        .gd-orbiter {
          position: absolute;
          left: 0;
          top: 0;
          width: 0;
          height: 0;
          transform-style: preserve-3d;
          transform: rotateX(var(--tilt));
          animation: gd-orbit var(--dur) linear infinite var(--dir);
          animation-delay: var(--delay);
        }

        @keyframes gd-orbit {
          from { transform: rotateX(var(--tilt)) rotateZ(0deg); }
          to { transform: rotateX(var(--tilt)) rotateZ(360deg); }
        }

        .gd-logo {
          position: absolute;
          left: 0;
          top: 0;
          transform: rotateZ(var(--angle)) translateY(calc(var(--radius) * -1))
            rotateX(calc(var(--tilt) * -1)) rotateZ(calc(var(--angle) * -1)) translate(-50%, -50%);
          animation: gd-logo-counter var(--dur) linear infinite var(--dir);
          animation-delay: var(--delay);
        }
        @keyframes gd-logo-counter {
          from {
            transform: rotateZ(var(--angle)) translateY(calc(var(--radius) * -1))
              rotateX(calc(var(--tilt) * -1)) rotateZ(calc(var(--angle) * -1)) rotateZ(0deg)
              translate(-50%, -50%);
          }
          to {
            transform: rotateZ(var(--angle)) translateY(calc(var(--radius) * -1))
              rotateX(calc(var(--tilt) * -1)) rotateZ(calc(var(--angle) * -1)) rotateZ(-360deg)
              translate(-50%, -50%);
          }
        }

        .gd-logo-badge {
          position: relative;
          display: flex;
          align-items: center;
          justify-content: center;
          width: clamp(42px, 5vmin, 56px);
          height: clamp(42px, 5vmin, 56px);
          border-radius: clamp(12px, 1.6vmin, 18px);
          border: 1.5px solid rgba(255, 255, 255, 0.42);
          background: var(--badge-bg);
          color: var(--badge-fg);
          box-shadow:
            0 0 20px -2px var(--glow),
            0 0 42px -10px var(--glow),
            0 14px 30px -12px rgba(0, 0, 0, 0.9),
            inset 0 1px 0 rgba(255, 255, 255, 0.5),
            inset 0 -8px 18px rgba(0, 0, 0, 0.3);
          filter: drop-shadow(0 0 5px var(--glow));
        }
        .gd-logo-svg {
          position: relative;
          width: 56%;
          height: 56%;
          filter: drop-shadow(0 1px 1px rgba(0, 0, 0, 0.35));
        }
        .gd-logo-halo {
          position: absolute;
          inset: -9px;
          border-radius: inherit;
          border: 1px solid var(--glow);
          opacity: 0.32;
          animation: gd-logo-pulse 3.6s ease-in-out infinite;
        }
        @keyframes gd-logo-pulse {
          0%, 100% { transform: scale(0.92); opacity: 0.16; }
          50% { transform: scale(1.14); opacity: 0.42; }
        }

        @media (prefers-reduced-motion: reduce) {
          .gd-scene,
          .gd-stars,
          .gd-nebula,
          .gd-map,
          .gd-clouds,
          .gd-night-dots,
          .gd-track-arc,
          .gd-track-spark,
          .gd-orbiter,
          .gd-logo,
          .gd-logo-halo {
            animation: none !important;
          }
        }
      `}</style>
    </div>
  );
}
