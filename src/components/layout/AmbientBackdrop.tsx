import React from "react";

/**
 * Fixed 3D ambient backdrop for app pages.
 * CSS-only 3D: tilted orbit rings, perspective grid floor, floating
 * wireframe diamonds and aurora blobs. Sits behind all app content.
 */
export function AmbientBackdrop() {
  return (
    <div
      className="app-bg3d fixed inset-0 pointer-events-none overflow-hidden z-0"
      aria-hidden="true"
    >
      {/* Flat neon grid on the top surface (dark mode) */}
      <div className="lp-grid absolute inset-0 opacity-0 dark:opacity-50" />

      {/* 3D perspective floor that moves toward the viewer */}
      <div className="bg3d-floor" />

      {/* Aurora blobs */}
      <div className="lp-blob absolute -left-40 -top-40 h-[460px] w-[460px] rounded-full bg-[#8b5cf6]/15 dark:bg-[#8b5cf6]/25 blur-[120px]" />
      <div className="lp-blob lp-blob-slow absolute -right-40 top-1/3 h-[440px] w-[440px] rounded-full bg-[#ff2d95]/10 dark:bg-[#ff2d95]/20 blur-[130px]" />
      <div className="absolute bottom-0 left-1/4 h-[340px] w-[340px] rounded-full bg-[#22d3ee]/10 blur-[130px]" />

      {/* 3D orbit system — top right */}
      <div className="bg3d-orbit-wrap bg3d-orbit-1">
        <div className="bg3d-orbit">
          <div className="bg3d-ring bg3d-ring-a" />
          <div className="bg3d-ring bg3d-ring-b" />
          <div className="bg3d-ring bg3d-ring-c" />
          <div className="bg3d-core" />
          <span className="bg3d-sat bg3d-sat-a" />
          <span className="bg3d-sat bg3d-sat-b" />
        </div>
      </div>

      {/* 3D orbit system — bottom left, counter-rotating */}
      <div className="bg3d-orbit-wrap bg3d-orbit-2">
        <div className="bg3d-orbit bg3d-orbit-reverse">
          <div className="bg3d-ring bg3d-ring-a" />
          <div className="bg3d-ring bg3d-ring-b" />
          <div className="bg3d-ring bg3d-ring-c" />
        </div>
      </div>

      {/* Floating 3D diamonds */}
      <div className="bg3d-float bg3d-float-1">
        <div className="bg3d-diamond" />
      </div>
      <div className="bg3d-float bg3d-float-2">
        <div className="bg3d-diamond bg3d-diamond-sm" />
      </div>
      <div className="bg3d-float bg3d-float-3">
        <div className="bg3d-diamond bg3d-diamond-sm" />
      </div>
    </div>
  );
}
