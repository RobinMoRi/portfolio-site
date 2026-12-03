// App icons for the dock and the app grid, drawn in the rounded, softly
// shaded style of GNOME's app icons. All are original drawings.

type IconProps = { className?: string };

function Base({ className = "size-12", children }: IconProps & { children: React.ReactNode }) {
  return (
    <svg viewBox="0 0 48 48" className={className} aria-hidden="true">
      {children}
    </svg>
  );
}

export function AboutIcon({ className }: IconProps) {
  return (
    <Base className={className}>
      <rect x="9" y="5" width="30" height="39" rx="4" fill="#c0bfbc" />
      <rect x="9" y="4" width="30" height="38" rx="4" fill="#f6f5f4" />
      <rect x="9" y="4" width="30" height="9" rx="4" fill="var(--accent)" />
      <rect x="9" y="9" width="30" height="4" fill="var(--accent)" />
      <circle cx="17" cy="21" r="3.5" fill="#9a9996" />
      <rect x="23" y="19" width="11" height="2" rx="1" fill="#9a9996" />
      <rect x="23" y="23" width="8" height="2" rx="1" fill="#c0bfbc" />
      <rect x="14" y="29" width="20" height="2" rx="1" fill="#c0bfbc" />
      <rect x="14" y="33" width="17" height="2" rx="1" fill="#c0bfbc" />
      <rect x="14" y="37" width="19" height="2" rx="1" fill="#c0bfbc" />
    </Base>
  );
}

export function ProjectsIcon({ className }: IconProps) {
  return (
    <Base className={className}>
      <path d="M6 12a4 4 0 0 1 4-4h9l4 4h15a4 4 0 0 1 4 4v20a4 4 0 0 1-4 4H10a4 4 0 0 1-4-4z" fill="#1a5fb4" />
      <path d="M6 18a4 4 0 0 1 4-4h28a4 4 0 0 1 4 4v19a4 4 0 0 1-4 4H10a4 4 0 0 1-4-4z" fill="#3584e4" />
      <path d="M6 18a4 4 0 0 1 4-4h28a4 4 0 0 1 4 4v2H6z" fill="#62a0ea" />
      <path d="M18 27h12M18 31h8" stroke="#ffffff" strokeOpacity="0.85" strokeWidth="2" strokeLinecap="round" />
    </Base>
  );
}

export function ExperienceIcon({ className }: IconProps) {
  return (
    <Base className={className}>
      <rect x="7" y="9" width="34" height="32" rx="5" fill="#813d9c" />
      <rect x="7" y="8" width="34" height="31" rx="5" fill="#9141ac" />
      <path d="M19 14v-2a2 2 0 0 1 2-2h6a2 2 0 0 1 2 2v2" stroke="#f6f5f4" strokeWidth="2" fill="none" />
      <rect x="11" y="14" width="26" height="20" rx="3" fill="#f6f5f4" />
      <path d="M11 22h26" stroke="#c0bfbc" strokeWidth="2" />
      <rect x="21" y="20" width="6" height="5" rx="1" fill="#9141ac" />
    </Base>
  );
}

export function ReposIcon({ className }: IconProps) {
  return (
    <Base className={className}>
      <rect x="5" y="7" width="38" height="36" rx="9" fill="#a51d2d" />
      <rect x="5" y="6" width="38" height="35" rx="9" fill="#e66100" />
      {/* A branch: main line on the left, a feature branch curving off it. */}
      <path d="M17 14v20" stroke="#ffffff" strokeWidth="3" strokeLinecap="round" />
      <path d="M31 17c0 8-14 6-14 13" stroke="#ffffff" strokeWidth="3" strokeLinecap="round" fill="none" />
      <circle cx="17" cy="14" r="3.5" fill="#ffffff" />
      <circle cx="17" cy="34" r="3.5" fill="#ffffff" />
      <circle cx="31" cy="15" r="3.5" fill="#ffffff" />
    </Base>
  );
}

export function TerminalIcon({ className }: IconProps) {
  return (
    <Base className={className}>
      <rect x="5" y="8" width="38" height="34" rx="6" fill="#000000" opacity="0.35" />
      <rect x="5" y="6" width="38" height="34" rx="6" fill="#241f31" />
      <rect x="5.5" y="6.5" width="37" height="33" rx="5.5" fill="none" stroke="#ffffff" strokeOpacity="0.15" />
      <path d="M13 17l6 5-6 5" stroke="#f6f5f4" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" fill="none" />
      <path d="M22 28h11" stroke="#f6f5f4" strokeWidth="2.6" strokeLinecap="round" />
    </Base>
  );
}

export function MessagesIcon({ className }: IconProps) {
  return (
    <Base className={className}>
      <rect x="5" y="7" width="38" height="36" rx="9" fill="#26a269" />
      <rect x="5" y="6" width="38" height="35" rx="9" fill="#33d17a" />
      <path
        d="M14 15h20a4 4 0 0 1 4 4v8a4 4 0 0 1-4 4h-9l-6 5v-5h-5a4 4 0 0 1-4-4v-8a4 4 0 0 1 4-4z"
        fill="#ffffff"
      />
      <circle cx="18" cy="23" r="1.8" fill="#26a269" />
      <circle cx="24" cy="23" r="1.8" fill="#26a269" />
      <circle cx="30" cy="23" r="1.8" fill="#26a269" />
    </Base>
  );
}

export function SettingsIcon({ className }: IconProps) {
  return (
    <Base className={className}>
      <rect x="5" y="7" width="38" height="36" rx="9" fill="#5e5c64" />
      <rect x="5" y="6" width="38" height="35" rx="9" fill="#77767b" />
      <g transform="translate(24 23.5)" fill="#f6f5f4">
        {Array.from({ length: 8 }, (_, index) => (
          <rect key={index} x="-2.5" y="-12" width="5" height="6" rx="1.5" transform={`rotate(${index * 45})`} />
        ))}
        <circle r="8.5" />
      </g>
      <circle cx="24" cy="23.5" r="3.5" fill="#77767b" />
    </Base>
  );
}

export function DroneIcon({ className }: IconProps) {
  return (
    <Base className={className}>
      <rect x="5" y="6" width="38" height="35" rx="9" fill="#c01c28" />
      <path d="M12 18h24" stroke="#f6f5f4" strokeWidth="2.5" strokeLinecap="round" />
      <ellipse cx="12" cy="14" rx="6" ry="1.6" fill="#f6f5f4" />
      <ellipse cx="36" cy="14" rx="6" ry="1.6" fill="#f6f5f4" />
      <path d="M12 14v4M36 14v4" stroke="#f6f5f4" strokeWidth="2" />
      <rect x="17" y="17" width="14" height="9" rx="3" fill="#f6f5f4" />
      <path d="M20 31l-1 4M24 31v4M28 31l1 4" stroke="#99c1f1" strokeWidth="2" strokeLinecap="round" />
    </Base>
  );
}

export function CruiseIcon({ className }: IconProps) {
  return (
    <Base className={className}>
      <rect x="5" y="6" width="38" height="35" rx="9" fill="#2190a4" />
      <path d="M12 30a12 12 0 1 1 24 0" stroke="#f6f5f4" strokeWidth="3" strokeLinecap="round" fill="none" />
      <path d="M24 30l7-8" stroke="#f9f06b" strokeWidth="2.6" strokeLinecap="round" />
      <circle cx="24" cy="30" r="2.5" fill="#f6f5f4" />
    </Base>
  );
}

export function PowerIcon({ className }: IconProps) {
  return (
    <Base className={className}>
      <rect x="5" y="6" width="38" height="35" rx="9" fill="#3d3846" />
      <path d="M24 13v10" stroke="#f6f5f4" strokeWidth="3" strokeLinecap="round" />
      <path d="M17 17a10 10 0 1 0 14 0" stroke="#f6f5f4" strokeWidth="3" strokeLinecap="round" fill="none" />
    </Base>
  );
}

/** The nine-dot "Show Apps" button at the end of the dock. */
export function ShowAppsIcon({ className = "size-6" }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden="true" fill="currentColor">
      {[5, 12, 19].flatMap((y) => [5, 12, 19].map((x) => <circle key={`${x}-${y}`} cx={x} cy={y} r="2" />))}
    </svg>
  );
}
