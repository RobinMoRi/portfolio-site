// 16 px single-colour icons in the style of GNOME's symbolic icons, for the
// start of boxed-list rows. They take the text colour.

type IconProps = { className?: string };

const base = "size-4 shrink-0";

export function MailIcon({ className = "" }: IconProps) {
  return (
    <svg viewBox="0 0 16 16" className={`${base} ${className}`} aria-hidden="true">
      <rect x="1.75" y="3.25" width="12.5" height="9.5" rx="1.75" fill="none" stroke="currentColor" strokeWidth="1.5" />
      <path d="m2.5 4.5 5.5 4 5.5-4" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" />
    </svg>
  );
}

export function ChatIcon({ className = "" }: IconProps) {
  return (
    <svg viewBox="0 0 16 16" className={`${base} ${className}`} aria-hidden="true">
      <path
        d="M3.5 2.75h9a1.75 1.75 0 0 1 1.75 1.75v5.25a1.75 1.75 0 0 1-1.75 1.75H7.25L4 13.75V11.5h-.5a1.75 1.75 0 0 1-1.75-1.75V4.5A1.75 1.75 0 0 1 3.5 2.75z"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function DownloadIcon({ className = "" }: IconProps) {
  return (
    <svg viewBox="0 0 16 16" className={`${base} ${className}`} aria-hidden="true">
      <path
        d="M8 1.75v8m-3.25-3.25L8 9.75l3.25-3.25M2.25 10.5v1.75c0 .83.67 1.5 1.5 1.5h8.5c.83 0 1.5-.67 1.5-1.5V10.5"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

/** The GitHub mark (Octicons, MIT). */
export function GitHubIcon({ className = "" }: IconProps) {
  return (
    <svg viewBox="0 0 16 16" className={`${base} ${className}`} aria-hidden="true">
      <path
        fill="currentColor"
        d="M8 0c4.42 0 8 3.58 8 8a8.013 8.013 0 0 1-5.45 7.59c-.4.08-.55-.17-.55-.38 0-.27.01-1.13.01-2.2 0-.75-.25-1.23-.54-1.48 1.78-.2 3.65-.88 3.65-3.95 0-.88-.31-1.59-.82-2.15.08-.2.36-1.02-.08-2.12 0 0-.67-.22-2.2.82-.64-.18-1.32-.27-2-.27-.68 0-1.36.09-2 .27-1.53-1.03-2.2-.82-2.2-.82-.44 1.1-.16 1.92-.08 2.12-.51.56-.82 1.28-.82 2.15 0 3.06 1.86 3.75 3.64 3.95-.23.2-.44.55-.51 1.07-.46.21-1.61.55-2.33-.66-.15-.24-.6-.83-1.23-.82-.67.01-.27.38.01.53.34.19.73.9.82 1.13.16.45.68 1.31 2.69.94 0 .67.01 1.3.01 1.49 0 .21-.15.45-.55.38A7.995 7.995 0 0 1 0 8c0-4.42 3.58-8 8-8Z"
      />
    </svg>
  );
}

/** A rounded square with "in" cut out. */
export function LinkedInIcon({ className = "" }: IconProps) {
  return (
    <svg viewBox="0 0 16 16" className={`${base} ${className}`} aria-hidden="true">
      <path
        fill="currentColor"
        fillRule="evenodd"
        d="M3.5 1h9A2.5 2.5 0 0 1 15 3.5v9a2.5 2.5 0 0 1-2.5 2.5h-9A2.5 2.5 0 0 1 1 12.5v-9A2.5 2.5 0 0 1 3.5 1zm1.4 2.55a1.05 1.05 0 1 0 0 2.1 1.05 1.05 0 0 0 0-2.1zM4 6.6v5.9h1.8V6.6zm3.1 0v5.9h1.8V9.35c0-.8.45-1.3 1.15-1.3s1.05.45 1.05 1.25v3.2h1.8V8.95c0-1.7-.75-2.5-2.15-2.5-.9 0-1.55.45-1.9.95v-.8z"
      />
    </svg>
  );
}

/** A globe, for links without their own icon. */
export function WebIcon({ className = "" }: IconProps) {
  return (
    <svg viewBox="0 0 16 16" className={`${base} ${className}`} aria-hidden="true">
      <g fill="none" stroke="currentColor" strokeWidth="1.4">
        <circle cx="8" cy="8" r="6.25" />
        <ellipse cx="8" cy="8" rx="2.75" ry="6.25" />
        <path d="M1.75 8h12.5" />
      </g>
    </svg>
  );
}

/** The icon for a link, chosen by its site. */
export function LinkIcon({ url, className }: { url: string; className?: string }) {
  if (/github\.com/i.test(url)) return <GitHubIcon className={className} />;
  if (/linkedin\.com/i.test(url)) return <LinkedInIcon className={className} />;
  return <WebIcon className={className} />;
}
