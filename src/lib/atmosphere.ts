/**
 * The launcher's look, shared. Layers are CSS backgrounds, top layer first.
 * Launcher: photo (public/launcher-bg.jpg) on top of these. App interiors: a band at the
 * top of every page that fades into the page background (see AppShell).
 */
export const ATMOSPHERE_LAYERS = [
  'conic-gradient(from 195deg at 0% 0%, transparent 0deg, rgba(255,243,190,.34) 7deg, transparent 15deg, rgba(255,243,190,.22) 24deg, transparent 34deg, rgba(255,243,190,.16) 46deg, transparent 58deg)',
  'radial-gradient(ellipse 60% 50% at 0% 0%, rgba(255,240,190,.45), transparent 70%)',
  'linear-gradient(165deg, #7C9A82 0%, #55725F 50%, #2F4A3A 100%)',
];

export const LAUNCHER_BACKGROUND = ['url(/launcher-bg.jpg) center / cover no-repeat', ...ATMOSPHERE_LAYERS].join(', ');

/** Interior band: slight darkening for text contrast, then a fade into the page colour. */
export const INTERIOR_BACKDROP = [
  'linear-gradient(to bottom, rgba(247,247,242,0) 40%, var(--background) 100%)',
  'linear-gradient(rgba(10,30,20,.14), rgba(10,30,20,.14))',
  ...ATMOSPHERE_LAYERS,
].join(', ');

/** Deep-green hero used at the top of every public page (journal style). */
export const JOURNAL_HERO_BG = 'radial-gradient(ellipse 60% 90% at 0% 0%, rgba(166,220,90,.16), transparent 70%), #17351A';
