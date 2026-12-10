/* How long ago, in the units people use: seconds become minutes at 60,
   minutes become hours at 60, hours become days at 24. Always the whole
   units passed (84 minutes is "1h ago"), never a rounded-up figure.
   Pure, so the page and node --test share it. */
const MIN = 60, HOUR = 3600, DAY = 86400;

export function ago(t, now = Date.now()) {
  const s = Math.max(0, (now - t) / 1000);
  if (t == null || !Number.isFinite(s)) return '–';   // no time known: say so, never "56y ago"
  if (s < MIN) return 'just now';
  if (s < HOUR) return Math.floor(s / MIN) + 'm ago';
  if (s < DAY) return Math.floor(s / HOUR) + 'h ago';
  if (s < 30 * DAY) return Math.floor(s / DAY) + 'd ago';
  if (s < 365 * DAY) return Math.floor(s / (30 * DAY)) + 'mo ago';
  return Math.floor(s / (365 * DAY)) + 'y ago';
}

/* A span without "ago", for an age on a card ("3h", "263d", "1.4y"). */
export function span(t, now = Date.now()) {
  const s = Math.max(0, (now - t) / 1000);
  if (t == null || !Number.isFinite(s)) return '–';   // no time known: say so, never "56y ago"
  if (s < HOUR) return Math.max(1, Math.floor(s / MIN)) + 'm';
  if (s < DAY) return Math.floor(s / HOUR) + 'h';
  if (s < 365 * DAY) return Math.floor(s / DAY) + 'd';
  return (Math.floor(s / (365 * DAY) * 10) / 10).toFixed(1) + 'y';
}
