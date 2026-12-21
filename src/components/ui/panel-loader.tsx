import React from "react";

/** Small centered spinner shown while a lazy-loaded page section loads. */
export function PanelLoader() {
  return (
    <div className="flex items-center justify-center py-20" role="status" aria-live="polite">
      <div className="h-6 w-6 rounded-full border-2 border-[#8b5cf6] border-t-transparent animate-spin" />
      <span className="sr-only">Loading</span>
    </div>
  );
}
