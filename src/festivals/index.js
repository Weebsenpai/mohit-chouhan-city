// Festival decorations.
//
// Each festival lives in its own file in this folder and is registered below. A festival is an object:
//
//   {
//     id:       'christmas',                  // used in ?festival=christmas and in the toggle
//     name:     'Christmas',
//     greeting: 'Merry Christmas',            // label on the header button
//     window:   { from: [12, 1], to: [1, 1] } // [month, day] .. [month, day], inclusive; may wrap the new year
//     build(city) -> { update(t, dt, camera), setNight(n), setEnabled(on) }
//   }
//
// build() receives what buildCity() returns ({ root, buildings, trees, ... }), adds its decorations to the
// scene and returns three small hooks. Everything it adds must be hideable through setEnabled(false), which
// is how the header button turns the decorations off.
//
// Adding a festival: copy christmas.js, change the decorations, add it to FESTIVALS. For festivals whose date
// moves every year (Diwali, Holi, Eid) set `window` for this year, or open the page with ?festival=<id>.

import { christmas } from './christmas.js';

export const FESTIVALS = [christmas];

const key = ([m, d]) => m * 100 + d;

function inWindow(date, { from, to }) {
  const v = (date.getMonth() + 1) * 100 + date.getDate();
  const a = key(from), b = key(to);
  return a <= b ? v >= a && v <= b : v >= a || v <= b; // a window that wraps the new year
}

/**
 * Which festival to show. `forced` comes from ?festival=: an id picks that festival whatever the date,
 * "off" (or "none") shows none. With nothing forced it is chosen by today's date.
 */
export function pickFestival(date = new Date(), forced = null) {
  if (forced === 'off' || forced === 'none') return null;
  if (forced) return FESTIVALS.find((f) => f.id === forced) || null;
  return FESTIVALS.find((f) => inWindow(date, f.window)) || null;
}

export const createFestival = (city, def) => def.build(city);
