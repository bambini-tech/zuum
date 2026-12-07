/* The route: every place visited on this page, in order. Each step is one
   entry of the browser's history (its `z` sits in history.state), so going
   to a step is history.go and the back button walks the same way. A reload
   starts a new route. Pure, so the page and node --test share it. */

export const MAX_STEPS = 60;

export function createRoute() {
  let steps = [], at = -1, seq = 0;
  const R = {
    get steps() { return steps; },
    get at() { return at; },
    get here() { return steps[at] || null; },
    /* a new place: everything after the current step is dropped, as the
       browser drops its forward history */
    push(place) {
      const s = { ...place, z: ++seq };
      steps = steps.slice(0, at + 1); steps.push(s);
      if (steps.length > MAX_STEPS) steps = steps.slice(steps.length - MAX_STEPS);
      at = steps.length - 1;
      return s;
    },
    /* the same step, seen anew (a candle stepped, a name that arrived) */
    replace(place) {
      if (at < 0) return R.push(place);
      steps[at] = { ...place, z: steps[at].z };
      return steps[at];
    },
    find: z => steps.findIndex(s => s.z === z),
    moveTo(z) { const k = R.find(z); if (k >= 0) at = k; return k >= 0 ? steps[k] : null; },
    prev: () => steps[at - 1] || null,
    next: () => steps[at + 1] || null,
    restart() { steps = []; at = -1; },
    /* what the folded pill shows: the step you are on, up to `before` steps
       before it and one after it; the rest fold into a count at either end */
    window(before = 2) {
      if (at < 0) return { from: 0, to: -1, left: 0, right: 0 };
      const from = Math.max(0, at - before), to = Math.min(steps.length - 1, at + 1);
      return { from, to, left: from, right: steps.length - 1 - to };
    },
  };
  return R;
}

/* Two places are the same place when they have the same address. */
export const samePlace = (a, b) => !!a && !!b && a.url === b.url;
