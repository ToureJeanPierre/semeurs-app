/**
 * Couleurs des icônes rondes du style « Envol » (application des fidèles, 03/12/2026).
 * Chaque rubrique a son dégradé ; une rubrique ajoutée plus tard reçoit automatiquement
 * une couleur de la palette (rien à recoder pour une nouvelle rubrique).
 */
export type RoundColor = { from: string; to: string; ink: "light" | "dark" };

const C = (from: string, to: string, ink: "light" | "dark" = "light"): RoundColor => ({ from, to, ink });

const BY_CODE: Record<string, RoundColor> = {
  home: C("#3BA7F0", "#1546B8"),
  profile: C("#1E3A8A", "#06163F"),
  services: C("#3BA7F0", "#1546B8"),
  sermons: C("#4D7CFF", "#0B2A6F"),
  prayer: C("#8E7CFF", "#5B3FD6"),
  giving: C("#FFC93C", "#E9A90F", "dark"),
  tithes: C("#FFD76A", "#C98A00", "dark"),
  contributions: C("#34C98A", "#1B8A5A"),
  events: C("#FFA94D", "#E06A0F"),
  life_events: C("#FF8FB1", "#D6336C"),
  evangelism: C("#2DD4BF", "#0F8A80"),
  souls: C("#5EEAD4", "#0F766E"),
  my_groups: C("#60A5FA", "#1D4ED8"),
  family: C("#60A5FA", "#1E40AF"),
  audiences: C("#A78BFA", "#6D28D9"),
  trainings: C("#FCD34D", "#D97706", "dark"),
  polls: C("#F472B6", "#BE185D"),
  meetings: C("#38BDF8", "#0369A1"),
  announcements: C("#FB923C", "#C2410C"),
  my_space: C("#22D3EE", "#0E7490"),
  attendance: C("#34D399", "#047857"),
  cash: C("#4ADE80", "#15803D"),
  reports: C("#94A3B8", "#334155"),
  admin: C("#64748B", "#1E293B"),
};

const PALETTE: RoundColor[] = [
  C("#3BA7F0", "#1546B8"),
  C("#FFA94D", "#E06A0F"),
  C("#34C98A", "#1B8A5A"),
  C("#8E7CFF", "#5B3FD6"),
  C("#FF8FB1", "#D6336C"),
  C("#2DD4BF", "#0F8A80"),
  C("#FFC93C", "#E9A90F", "dark"),
  C("#38BDF8", "#0369A1"),
];

/** Couleur d'une rubrique (par son code ; à défaut, une couleur stable tirée de la palette). */
export function roundColor(key: string): RoundColor {
  if (BY_CODE[key]) return BY_CODE[key];
  let h = 0;
  for (const ch of key) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return PALETTE[h % PALETTE.length];
}
