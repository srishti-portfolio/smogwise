// Decorative inline icons. Always paired with visible text or an accessible
// name on the parent control, so each SVG is aria-hidden.

const base = {
  width: 20,
  height: 20,
  viewBox: '0 0 24 24',
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 1.8,
  strokeLinecap: 'round',
  strokeLinejoin: 'round',
  'aria-hidden': true,
  focusable: false,
};

export const EyeIcon = () => (
  <svg {...base}>
    <path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12Z" />
    <circle cx="12" cy="12" r="3" />
  </svg>
);

export const EyeOffIcon = () => (
  <svg {...base}>
    <path d="M10.6 5.1A10 10 0 0 1 12 5c6.4 0 10 7 10 7a17 17 0 0 1-3.2 4.1M6.6 6.6C3.8 8.4 2 12 2 12s3.6 7 10 7a9.6 9.6 0 0 0 5.4-1.6" />
    <path d="M9.9 9.9a3 3 0 0 0 4.2 4.2M3 3l18 18" />
  </svg>
);

export const HomeIcon = () => (
  <svg {...base}>
    <path d="M3 10.5 12 3l9 7.5V21h-6v-6H9v6H3z" />
  </svg>
);

export const ChatIcon = () => (
  <svg {...base}>
    <path d="M4 5h16v11H9l-5 4z" />
  </svg>
);

export const UserIcon = () => (
  <svg {...base}>
    <circle cx="12" cy="8" r="4" />
    <path d="M4 21c1.5-4 4.5-6 8-6s6.5 2 8 6" />
  </svg>
);

export const PlusIcon = () => (
  <svg {...base}>
    <path d="M12 5v14M5 12h14" />
  </svg>
);

export const TrashIcon = () => (
  <svg {...base} width={18} height={18}>
    <path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13" />
  </svg>
);

export const RefreshIcon = () => (
  <svg {...base} width={18} height={18}>
    <path d="M20 11a8 8 0 1 0-2.3 5.7M20 4v7h-7" />
  </svg>
);

export const PinIcon = () => (
  <svg {...base}>
    <path d="M12 21s-7-6.2-7-11.5A7 7 0 0 1 19 9.5C19 14.8 12 21 12 21Z" />
    <circle cx="12" cy="9.5" r="2.5" />
  </svg>
);

export const ChevronIcon = ({ direction = 'right' }) => (
  <svg {...base} style={{ transform: direction === 'left' ? 'rotate(180deg)' : undefined }}>
    <path d="m9 6 6 6-6 6" />
  </svg>
);

export const SendIcon = () => (
  <svg {...base}>
    <path d="M4 12 20 4l-6 16-3-7z" />
  </svg>
);

/** Brand mark: a sun half-hidden behind haze layers. */
export function Logo({ withWordmark = true }) {
  return (
    <span className="logo">
      <svg width="30" height="30" viewBox="0 0 32 32" aria-hidden="true" focusable="false">
        <rect width="32" height="32" rx="6" fill="#23301C" />
        <circle cx="16" cy="14" r="7" fill="#CC5500" />
        <rect x="5" y="15" width="22" height="2.5" rx="1.25" fill="#9CAF88" />
        <rect x="8" y="20" width="16" height="2.5" rx="1.25" fill="#A7A7A7" />
        <rect x="11" y="25" width="10" height="2.5" rx="1.25" fill="#9CAF88" />
      </svg>
      {withWordmark && <span className="logo__word">Smogwise</span>}
    </span>
  );
}
