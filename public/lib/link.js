/* A candle's own link and its time on the share card. Pure, so the page and
   node --test share them. */

export const TFS = ['1m', '5m', '15m', '1h', '4h', '1d'];

/* /t/<mint>?tf=1h&at=<candle open, ms> */
export const candlePath = (mint, tf, t0) => `/t/${mint}?tf=${tf}&at=${t0}`;

/* The candle a link asks for, or null. Only a known timeframe and a whole,
   positive time are taken; anything else opens the token's chart. */
export function wantedCandle(search) {
  const q = new URLSearchParams(search), tf = q.get('tf'), raw = q.get('at');
  const at = raw && /^\d{10,15}$/.test(raw) ? Number(raw) : null;
  return { tf: TFS.includes(tf) ? tf : null, at: Number.isSafeInteger(at) && at > 0 ? at : null };
}

/* A candle's time in UTC: the card is read in every time zone. */
export function cardWhen(t0, tf) {
  const d = new Date(t0), day = d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });
  return tf === '1d' ? `${day} UTC` : `${day} · ${d.toISOString().slice(11, 16)} UTC`;
}
