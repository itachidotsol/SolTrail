import React from "react";

/**
 * SolTrail Option B — Architectural Solana ST. Monogram
 * Slanted platinum S + notched T stem, Solana-violet crossbar, emerald waypoint dot.
 */
export function SolTrailLogo({
  size = 24,
  className = "",
}: {
  size?: number;
  className?: string;
}) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-label="SolTrail"
    >
      {/* Slanted geometric S */}
      <polygon
        points="20,16 32,16 28.5,23 23.5,23 20.5,29 33,29 37,35.5 30,48 11,48 14.5,41.5 26,41.5 29.5,35.5 17,35.5 13,29"
        fill="#F4F5F7"
      />
      {/* Solana-violet slanted T crossbar */}
      <polygon points="34.5,16 55,16 51.5,23 31,23" fill="#7C5CFF" />
      {/* Notched platinum T stem */}
      <polygon
        points="40,23 46.5,23 42.5,30 46,35.5 39,48 32,48 39,35.5 35.5,30"
        fill="#F4F5F7"
      />
      {/* Mint-emerald waypoint dot */}
      <circle cx="47.5" cy="44.5" r="3.6" fill="#14C58E" />
    </svg>
  );
}
