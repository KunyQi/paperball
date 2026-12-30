// How the desk is cleared, and how everything comes back: when each piece goes, how fast, and in what kind of throw.
// Only numbers go in and come out, so all of it can be tried without a page. An act is an idea, not a recording:
// direction, tempo and order inside it are drawn anew each time.

const HANDS = 9, SQUEEZE = 760; // sheets that may be crumpled at once, or a large screen would miss frames; milliseconds one takes
const SOON = 14;     // milliseconds between two starts at least: getting a sheet ready is work, and it is done in slices
const LONG = 3200;   // from the first start to the last at most
const SHORT = 500;   // and at least, once there are enough pieces to speak of a crowd

const span = (roll, low, high) => low + (high - low) * roll();
const middle = ({ x, y, w, h }) => [x + w / 2, y + h / 2];
const bulk = ({ w, h }) => w * h;
const shuffled = (list, roll) => roll.some(list, list.length);
const sorted = (list, key) => { const keys = new Map(list.map(p => [p, key(p)])); return [...list].sort((a, b) => keys.get(a) - keys.get(b)); };
/** More pieces take longer, but not as much longer as there are more of them. The acts are tuned for 17. */
const crowd = list => Math.sqrt(list.length / 17);

/** One after the other, with `gap(i)` milliseconds before the i-th. */
const beat = (list, gap) => { let at = 0; return list.map((p, i) => ({ p, at: at += i ? gap(i) : 0 })); };

/** As if something moved over the desk: a piece goes when it is reached. Half by place and half by rank, or a hole in the desk would be a hole in the act. */
function wave(list, key, long, roll, loose = .5) {
  const order = sorted(list, key), low = key(order[0]), wide = key(order.at(-1)) - low || 1, step = long / order.length;
  return order.map((p, i) => ({ p, at: long * ((key(p) - low) / wide + i / Math.max(order.length - 1, 1)) / 2 + (roll() - .5) * step * 2 * loose }));
}

/** In handfuls, with a breath between them. */
function handfuls(list, count, breath, roll) {
  const cues = [];
  for (let i = 0, from = 0, at = 0; i < count; i++) {
    const flight = roll.of(['drive', 'lob', 'stall', 'curve', 'flick', 'windup', null]); // a handful flies much alike
    const to = Math.round(list.length * (i + 1) / count);
    for (const p of shuffled(list.slice(from, to), roll)) cues.push({ p, flight, at: at += span(roll, 14, 46) });
    from = to;
    at += breath * span(roll, .8, 1.25);
  }
  return cues;
}

/** Along a line at this angle. */
const along = angle => p => { const [x, y] = middle(p); return x * Math.cos(angle) + y * Math.sin(angle); };
const from = ({ x, y }) => p => { const [a, b] = middle(p); return Math.hypot(a - x, b - y); };
/** How far each is from there, by eye: neighbours change places from one time to the next, near and far do not. */
const about = (list, spot, roll) => { const far = new Map(list.map(p => [p, from(spot)(p) * span(roll, .72, 1.28)])); return p => far.get(p); };

/**
 * Each act gets the pieces, the dice, and the bin. `whole` is how likely the inbox goes with the mails still in it.
 * `pace` and `flight` say how a piece is thrown: this act has one of these flights in it, or none (null), and the ball picks
 * its own. Even then only about two in three go that way, or one throw would look like the other. `last` is how the last one goes.
 */
const shows = {
  /** An arm over the desk, from either side, a little slanted. */
  sweep: { whole: .6, pace: [1.05, 1.3], flight: ['drive', 'curve', null], play: (list, roll) => wave(list, along((roll() < .5 ? 0 : Math.PI) + span(roll, -.5, .5)), span(roll, 750, 1350) * crowd(list), roll, .3) },

  /** Everything, now. */
  rush: { whole: .8, pace: [1.05, 1.6], play: (list, roll) => { const gap = span(roll, 24, 38); return beat(shuffled(list, roll), () => gap * span(roll, .6, 1.4)); } },

  /** One, and nothing. Another. Then more and more of them, and all the rest. */
  popcorn: { whole: .5, pace: [.95, 1.35], flight: ['flick', null], play: (list, roll) => {
    const first = span(roll, 480, 700), less = span(roll, .66, .76);
    return beat(shuffled(list, roll), i => Math.max(first * less ** (i - 1), 26) * span(roll, .75, 1.25));
  } },

  /** The nearest to the bin first, then in widening circles. */
  ripple: { whole: .6, pace: [.9, 1.15], play: (list, roll, bin) => wave(list, about(list, bin, roll), span(roll, 1100, 1800) * crowd(list), roll, .9) },

  /** The far corner first, slowly, and faster towards the bin. */
  reel: { whole: .5, pace: [1, 1.3], play: (list, roll, bin) => {
    const long = span(roll, 1500, 2100) * crowd(list), n = list.length, rush = span(roll, 1.4, 2.4);
    return sorted(list, about(list, bin, roll)).reverse().map((p, i) => ({ p, at: long * (1 - (1 - (i + (i && roll() - .5) * .9) / n) ** rush) }));
  } },

  /** Round and round the middle of the desk like the hand of a clock, and what lies in the middle last. */
  clock: { whole: .7, pace: [.95, 1.2], flight: ['loop', 'windup', null], play: (list, roll) => {
    const mean = i => list.reduce((sum, p) => sum + middle(p)[i], 0) / list.length, hub = { x: mean(0), y: mean(1) }, far = Math.max(...list.map(from(hub))) || 1;
    const start = roll() * Math.PI * 2, way = roll() < .5 ? -1 : 1, full = Math.PI * 2;
    const turn = new Map(list.map(p => { const [x, y] = middle(p), angle = (Math.atan2(y - hub.y, x - hub.x) - start) * way; return [p, ((angle % full) + full) % full / full + (from(hub)(p) < far * .36 ? 1 : 0)]; }));
    return wave(list, p => turn.get(p), span(roll, 1500, 2300) * crowd(list), roll, .2);
  } },

  /** Three or four handfuls: by chance, or one part of the desk after the other. */
  volleys: { whole: .7, pace: [1, 1.25], play: (list, roll) => {
    const angle = roll() * Math.PI * 2, order = roll() < .5 ? shuffled(list, roll) : sorted(list, along(angle));
    return handfuls(order, Math.min(roll.between(3, 4), list.length), span(roll, 440, 640), roll);
  } },

  /** The small stuff first and quickly. A pause. And then the biggest one. */
  finale: { whole: 1, pace: [1.05, 1.35], last: { pace: .85, flight: ['swirl', 'rim', 'lob', 'bank'] }, play: (list, roll) => {
    const order = sorted(list, p => bulk(p) * span(roll, .7, 1.3)), biggest = sorted(list, bulk).at(-1), rest = order.filter(p => p !== biggest), gap = span(roll, 55, 95) / crowd(list);
    const cues = beat(rest, () => gap * span(roll, .7, 1.3));
    return [...cues, { p: biggest, at: (cues.at(-1)?.at ?? 0) + span(roll, 650, 950) }];
  } },

  /** Down from the top, in drops: nearly in order, never quite. */
  rain: { whole: .4, pace: [.85, 1.2], flight: ['stall', null], play: (list, roll) => wave(list, along(Math.PI / 2 + span(roll, -.2, .2)), span(roll, 1300, 2100) * crowd(list), roll, 1.6) },

  /** One after the other, always to the next one that lies nearest, in no hurry at all. */
  marksman: { whole: 0, pace: [.7, .82], flight: ['lob'], play: (list, roll) => {
    const rest = [...list], order = rest.splice(roll.between(0, rest.length - 1), 1);
    while (rest.length) { const [x, y] = middle(order.at(-1)), next = sorted(rest, from({ x, y }))[0]; order.push(rest.splice(rest.indexOf(next), 1)[0]); }
    const gap = Math.min(span(roll, 215, 270), LONG / list.length);
    return beat(order, () => gap * span(roll, .94, 1.06));
  } },

  /** Most of it in one go, a few more, and then the one that was overlooked. */
  forgotten: { whole: .5, pace: [1, 1.4], last: { pace: .85, flight: ['swirl', 'loop', 'lob', 'stall'] }, play: (list, roll) => {
    const forgotten = roll.of(sorted(list, bulk).slice(0, Math.ceil(list.length / 2))), rest = shuffled(list.filter(p => p !== forgotten), roll), most = Math.ceil(rest.length * span(roll, .6, .75));
    const cues = beat(rest, i => (i < most ? span(roll, 18, 48) : span(roll, 130, 330)));
    return [...cues, { p: forgotten, at: (cues.at(-1)?.at ?? 0) + span(roll, 800, 1150) }];
  } },

  /** Two hands: one works on the left and one on the right, from the edges to the middle or the other way round. */
  hands: { whole: .5, pace: [.95, 1.25], play: (list, roll) => {
    const order = sorted(list, along(0)), half = Math.ceil(order.length / 2), left = order.slice(0, half), right = order.slice(half).reverse(), gap = Math.min(span(roll, 170, 250), LONG / half);
    if (roll() < .4) { left.reverse(); right.reverse(); }
    return [left, right].flatMap((side, hand) => beat(side, () => gap * span(roll, .92, 1.08)).map(cue => ({ ...cue, at: cue.at + hand * gap * .16 })));
  } },
};

const returns = {
  /** What went last comes first, as when a film runs backwards. */
  rewind: (list, roll) => { const gap = span(roll, 55, 95) / crowd(list); return beat([...list].reverse(), () => gap); },
  /** The bin throws up. */
  burst: (list, roll) => beat(shuffled(list, roll), () => span(roll, 16, 40)),
  /** The nearest places are filled first, the far corner last. */
  fan: (list, roll, bin) => wave(list, from(bin), span(roll, 800, 1400) * crowd(list), roll, .3),
  /** Laid out from one side to the other. */
  spread: (list, roll) => wave(list, along(roll.of([0, Math.PI, Math.PI / 2]) + span(roll, -.3, .3)), span(roll, 800, 1400) * crowd(list), roll, .3),
  /** Now one, now two, as they please. */
  drizzle: (list, roll) => beat(shuffled(list, roll), () => (roll() < .4 ? span(roll, 16, 40) : span(roll, 90, 230))),
  /** A handful, and another one. */
  armfuls: (list, roll) => handfuls(shuffled(list, roll), Math.min(roll.between(2, 4), list.length), span(roll, 380, 560), roll),
  /** The large sheets first, one by one, and then the small stuff rains on what is left of the desk. */
  settle: (list, roll) => { const start = span(roll, 200, 280); return beat(sorted(list, p => -bulk(p) * span(roll, .8, 1.25)), i => Math.max(start * .84 ** i, 28)); },
};

/** The names of the acts, for `?act=` in the address. */
export const ACTS = Object.keys(shows);
export const BACKS = Object.keys(returns);

const pick = (names, act, avoid, roll) => {
  if (names.includes(act)) return act;
  const last = [avoid].flat();
  return roll.of(names.filter(name => !last.includes(name))) ?? roll.of(names);
};

/** From zero, in order, never two at the same moment and never longer than `most`. */
function tidy(cues, most, roll, hands = Infinity) {
  cues.sort((a, b) => a.at - b.at);
  const zero = cues[0]?.at ?? 0, long = (cues.at(-1)?.at ?? 0) - zero, least = cues.length > 6 ? SHORT * span(roll, 1, 1.4) : 0;
  const scale = long > most ? most / long : long < least ? least / Math.max(long, 1) : 1;
  let last = -SOON;
  cues.forEach((cue, i) => { last = cue.at = Math.round(Math.max((cue.at - zero) * scale, last + SOON, i < hands ? 0 : cues[i - hands].at + SQUEEZE)); });
  return cues;
}

/** What lies inside another piece goes before it does, and comes back after it: they change places, so the beat stays. */
function nest(cues, late) {
  for (const box of new Set(cues.map(({ p }) => p.inside))) {
    const own = cues.find(({ p }) => p.index === box);
    if (box === undefined || !own) continue;
    const family = cues.filter(({ p }) => p === own.p || p.inside === box), other = late ? family.at(-1) : family[0];
    [own.p, other.p] = [other.p, own.p];
  }
}

const numbered = pieces => pieces.map((p, index) => ({ ...p, index }));

/**
 * Who goes when. A piece may say `inside: index` of the piece it lies in, the way a mail lies in the inbox. If that goes
 * with everything in it, the cues of what was inside come at the very end, when there is nothing left to do for them.
 *
 * @param {object} scene
 * @param {string} [scene.act] This act, and no other.
 * @param {string | string[]} [scene.avoid] What has been shown lately.
 * @param {{ x: number, y: number, w: number, h: number, inside?: number }[]} scene.pieces
 * @param {{ x: number, y: number }} scene.bin The middle of its mouth.
 * @param {ReturnType<typeof import('./widgets.js').dice>} scene.roll
 * @param {number} [scene.most] Milliseconds it may take.
 */
export function stage({ act, avoid, pieces, bin, roll, most = LONG }) {
  act = pick(ACTS, act, avoid, roll);
  const { whole, pace: [slow, fast], last, flight, play } = shows[act], all = numbered(pieces);
  const carried = roll() < whole ? all.filter(p => all[p.inside]) : [], list = all.filter(p => !carried.includes(p));
  const cues = list.length ? tidy(play(list, roll, bin), most, roll, HANDS) : [];
  nest(cues, true);
  const style = flight && roll.of(flight), end = cues.at(-1)?.at ?? 0;
  const how = (cue, i) => {
    const final = last && i === cues.length - 1, name = final ? roll.of(last.flight) : roll() < .65 && (cue.flight ?? style);
    return { piece: cue.p.index, at: cue.at, pace: final ? last.pace : +span(roll, slow, fast).toFixed(2), ...(name && { flight: name }) };
  };
  return { act, cues: [
    ...cues.map(how),
    ...carried.map((p, i) => ({ piece: p.index, at: end + SOON * (i + 1) })),
  ] };
}

/** The same for everything that comes back, in the order in which it was thrown. */
export function back({ act, avoid, pieces, bin, roll, most = 2400 }) {
  act = pick(BACKS, act, avoid, roll);
  const cues = pieces.length ? tidy(returns[act](numbered(pieces), roll, bin), most, roll) : [];
  nest(cues, false);
  return { act, cues: cues.map(({ p, at }) => ({ piece: p.index, at })) };
}
