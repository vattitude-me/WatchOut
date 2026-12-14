// Inline SVG icons (no external assets).
const svg = (body: string, vb = '0 0 24 24') =>
  `<svg viewBox="${vb}" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round">${body}</svg>`;

export const ICONS = {
  coin: `<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="10" fill="#F0B400" stroke="#B07D00" stroke-width="2"/><path d="M12 6.5 13.6 10l3.9.4-2.9 2.6.8 3.8L12 15l-3.4 1.8.8-3.8-2.9-2.6 3.9-.4Z" fill="#FFF3C4"/></svg>`,
  star: `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2.5 14.9 8.6l6.6.8-4.9 4.6 1.3 6.6L12 17.3l-5.9 3.3 1.3-6.6-4.9-4.6 6.6-.8Z" fill="currentColor" stroke="#00000033" stroke-width="1"/></svg>`,
  pause: svg('<rect x="6" y="5" width="4" height="14" rx="1" fill="currentColor"/><rect x="14" y="5" width="4" height="14" rx="1" fill="currentColor"/>'),
  play: svg('<path d="M7 4.5v15l12-7.5Z" fill="currentColor"/>'),
  restart: svg('<path d="M4 12a8 8 0 1 0 2.5-5.8"/><path d="M4 4v5h5"/>'),
  next: svg('<path d="M5 4.5v15l10-7.5Z" fill="currentColor"/><path d="M19 5v14"/>'),
  back: svg('<path d="M15 5 8 12l7 7"/>'),
  close: svg('<path d="M6 6l12 12M18 6 6 18"/>'),
  bulb: svg('<path d="M9 18h6M10 21h4"/><path d="M12 3a6 6 0 0 0-3.6 10.8c.7.6 1.1 1.4 1.1 2.2h5c0-.8.4-1.6 1.1-2.2A6 6 0 0 0 12 3Z" fill="currentColor" fill-opacity=".25"/>'),
  lock: svg('<rect x="5" y="11" width="14" height="10" rx="2" fill="currentColor" fill-opacity=".25"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>'),
  cart: svg('<path d="M3 4h2l2.4 11h10.2L20 8H6.2"/><circle cx="9" cy="19.5" r="1.5" fill="currentColor"/><circle cx="17" cy="19.5" r="1.5" fill="currentColor"/>'),
  gear: svg('<circle cx="12" cy="12" r="3.2"/><path d="M12 2.5v3M12 18.5v3M2.5 12h3M18.5 12h3M5.3 5.3l2.1 2.1M16.6 16.6l2.1 2.1M5.3 18.7l2.1-2.1M16.6 7.4l2.1-2.1"/>'),
  trophy: svg('<path d="M8 4h8v5a4 4 0 0 1-8 0Z" fill="currentColor" fill-opacity=".25"/><path d="M8 6H4.5a3 3 0 0 0 3.5 4M16 6h3.5a3 3 0 0 1-3.5 4M12 13v4M8 21h8M9 17h6"/>'),
  calendar: svg('<rect x="3.5" y="5" width="17" height="15.5" rx="2"/><path d="M3.5 10h17M8 3v4M16 3v4"/>'),
  infinity: svg('<path d="M7 8.5a3.5 3.5 0 1 0 0 7c3 0 7-7 10-7a3.5 3.5 0 1 1 0 7c-3 0-7-7-10-7Z"/>'),
  map: svg('<path d="m9 4-6 2.5v14L9 18l6 2.5 6-2.5V4l-6 2.5Z"/><path d="M9 4v14M15 6.5v14"/>'),
  eye: svg('<path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12Z"/><circle cx="12" cy="12" r="3" fill="currentColor"/>'),
  feet: svg('<ellipse cx="8" cy="8" rx="2.6" ry="4" fill="currentColor"/><ellipse cx="16" cy="15" rx="2.6" ry="4" fill="currentColor"/>'),
  ghost: svg('<path d="M5 20V11a7 7 0 0 1 14 0v9l-2.5-2-2.3 2-2.2-2-2.2 2-2.3-2Z" fill="currentColor" fill-opacity=".25"/><circle cx="9.5" cy="11" r="1.2" fill="currentColor"/><circle cx="14.5" cy="11" r="1.2" fill="currentColor"/>'),
  shield: svg('<path d="M12 3 4.5 6v6c0 4.5 3.2 7.8 7.5 9 4.3-1.2 7.5-4.5 7.5-9V6Z" fill="currentColor" fill-opacity=".25"/>'),
  slowmo: svg('<circle cx="12" cy="13" r="8"/><path d="M12 9v4l2.5 2.5M9.5 2.5h5"/>'),
  key: svg('<circle cx="7.5" cy="12" r="4" fill="currentColor" fill-opacity=".25"/><path d="M11.5 12H21M17.5 12v3.5M20.5 12v2.5"/>'),
  heart: `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 20.5S3.5 15 3.5 9A4.5 4.5 0 0 1 12 6.6 4.5 4.5 0 0 1 20.5 9c0 6-8.5 11.5-8.5 11.5Z" fill="#FF4F79" stroke="#8A1030" stroke-width="1.6"/></svg>`,
  diamond: `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2.5 19.5 12 12 21.5 4.5 12Z" fill="#5EE6FF" stroke="#0E6C8C" stroke-width="1.6"/><path d="M12 2.5v19M4.5 12h15" stroke="#0E6C8C" stroke-width="1" opacity=".5"/></svg>`,
  check: svg('<path d="m5 12.5 4.5 4.5L19 7.5"/>'),
  music: svg('<path d="M9 18V5l11-2v13"/><circle cx="6.5" cy="18" r="2.5" fill="currentColor"/><circle cx="17.5" cy="16" r="2.5" fill="currentColor"/>'),
  arrowUp: svg('<path d="M12 19V5M6 11l6-6 6 6"/>'),
  arrowDown: svg('<path d="M12 5v14M6 13l6 6 6-6"/>'),
  arrowLeft: svg('<path d="M19 12H5M11 6l-6 6 6 6"/>'),
  arrowRight: svg('<path d="M5 12h14M13 6l6 6-6 6"/>'),
  hand: svg('<path d="M9 11V5.5a1.5 1.5 0 0 1 3 0V10m0-1.5a1.5 1.5 0 0 1 3 0V11m0-1a1.5 1.5 0 0 1 3 0v4.5c0 3.6-2.6 6.5-6.2 6.5-2.3 0-3.9-1-5-2.8L4 13.6a1.5 1.5 0 0 1 2.5-1.7L9 14"/>'),
};

/** Small illustrations shown when a new mechanic is introduced. */
export const MECHANIC_ART: Record<string, string> = {
  barriers: `<svg viewBox="0 0 120 70"><rect width="120" height="70" rx="10" fill="#4B505C"/><g fill="#FF7A1A"><path d="M20 55 30 20 40 55Z"/><path d="M50 55 60 20 70 55Z"/></g><g fill="#fff"><rect x="25" y="34" width="10" height="5"/><rect x="55" y="34" width="10" height="5"/></g><path d="M85 60c0-20 20-15 20-35" stroke="#7CF5FF" stroke-width="4" stroke-dasharray="6 6" fill="none"/></svg>`,
  fences: `<svg viewBox="0 0 120 70"><rect width="120" height="70" rx="10" fill="#CFC6B8"/><g stroke="#6C7A89" stroke-width="5"><path d="M5 35h45M75 35h40"/><path d="M10 22v26M25 22v26M40 22v26M80 22v26M95 22v26M110 22v26"/></g><path d="M62 62V10" stroke="#7CF5FF" stroke-width="4" stroke-dasharray="6 6"/></svg>`,
  buttons: `<svg viewBox="0 0 120 70"><rect width="120" height="70" rx="10" fill="#4B505C"/><circle cx="30" cy="38" r="16" fill="#3D4A5C"/><circle cx="30" cy="35" r="11" fill="#D55E00"/><g fill="#2ECC71"><rect x="60" y="20" width="50" height="6" rx="3"/><rect x="60" y="44" width="50" height="6" rx="3"/></g></svg>`,
  keys: `<svg viewBox="0 0 120 70"><rect width="120" height="70" rx="10" fill="#CFC6B8"/><circle cx="28" cy="35" r="10" fill="none" stroke="#F4C430" stroke-width="6"/><path d="M38 35h22M52 35v9M58 35v7" stroke="#F4C430" stroke-width="6"/><rect x="78" y="18" width="30" height="36" rx="4" fill="none" stroke="#D4AF37" stroke-width="5"/><rect x="86" y="30" width="14" height="12" rx="2" fill="#F4C430"/></svg>`,
  weave: `<svg viewBox="0 0 120 70"><rect width="120" height="70" rx="10" fill="#41404F"/><path d="M10 35h100" stroke="#FFF3E0" stroke-width="3" stroke-dasharray="10 8"/><rect x="20" y="42" width="30" height="16" rx="4" fill="#D7263D"/><path d="M55 50c15 0 15-28 35-28" stroke="#FFB000" stroke-width="4" fill="none" stroke-dasharray="5 5"/><circle cx="52" cy="44" r="4" fill="#FFB000"/></svg>`,
  hazards: `<svg viewBox="0 0 120 70"><rect width="120" height="70" rx="10" fill="#C2AE9C"/><ellipse cx="60" cy="55" rx="26" ry="8" fill="#3A3A3A"/><g fill="#fff"><circle cx="55" cy="38" r="9"/><circle cx="66" cy="26" r="11"/><circle cx="58" cy="12" r="8"/></g></svg>`,
  oneway: `<svg viewBox="0 0 120 70"><rect width="120" height="70" rx="10" fill="#C2AE9C"/><g fill="#0072B2"><rect x="12" y="20" width="28" height="28" rx="3"/><rect x="46" y="20" width="28" height="28" rx="3"/><rect x="80" y="20" width="28" height="28" rx="3"/></g><g fill="#fff"><path d="M18 34h10v-6l8 6-8 6v-6"/><path d="M52 34h10v-6l8 6-8 6v-6"/><path d="M86 34h10v-6l8 6-8 6v-6"/></g></svg>`,
  lights: `<svg viewBox="0 0 120 70"><rect width="120" height="70" rx="10" fill="#22252E"/><rect x="48" y="6" width="24" height="58" rx="6" fill="#111"/><circle cx="60" cy="20" r="8" fill="#FF3B30"/><circle cx="60" cy="40" r="8" fill="#333"/><circle cx="60" cy="54" r="5" fill="#333"/></svg>`,
  platforms: `<svg viewBox="0 0 120 70"><rect width="120" height="70" rx="10" fill="#3A8FD6"/><rect x="14" y="40" width="40" height="14" rx="3" fill="#8B5A2B"/><rect x="66" y="16" width="40" height="14" rx="3" fill="#8B5A2B"/><path d="M58 47h10M30 26h-10" stroke="#BDE7FF" stroke-width="3"/></svg>`,
  maze: `<svg viewBox="0 0 120 70"><rect width="120" height="70" rx="10" fill="#B6A6C2"/><path d="M10 15h70M40 35h70M10 55h70" stroke="#7A6FBF" stroke-width="7"/><path d="M95 62V48c0-8-25-6-25-13s10-8 10-20" stroke="#7CF5FF" stroke-width="3" stroke-dasharray="5 5" fill="none"/></svg>`,
};
