// Paper under tension. A ball that is hit does not simply turn round: the side that touches stops, the rest of it goes on a
// little and presses the ball together, and then it springs back. What follows is one weight on one damped spring.

const STIFF = 57;     // how fast it springs, in radians per second: about a fiftieth of a second from the hit to the flattest
const DAMP = 26;      // how soon that is over, per second
const TAKES = 0.6;    // the share of a change of speed that goes into pressing it together; the rest is stiff
const FLATTEST = 0.3; // share of the radius that may be lost at most

const beat = Math.sqrt(STIFF ** 2 - DAMP ** 2);

/** How far the middle has gone on, in pixels, some seconds after its speed was changed by this much at once. Below nought it is drawn out. */
export const sunk = (change, since) => (since > 0 && since < 0.3 ? TAKES * change / beat * Math.exp(-DAMP * since) * Math.sin(beat * since) : 0);

/** The same as a state that lives on, for a body that is hit again and again: { sx, sy, su, sv }, a way and a speed. `x` and `y` are how much a contact has changed the speed of the body in this step. */
export function sink(b, x, y, dt) {
  b.su += (-(STIFF ** 2) * b.sx - 2 * DAMP * b.su) * dt - TAKES * x;
  b.sv += (-(STIFF ** 2) * b.sy - 2 * DAMP * b.sv) * dt - TAKES * y;
  b.sx += b.su * dt;
  b.sy += b.sv * dt;
}

/** What that does to a ball of this radius: the share of it that is lost along the line of the hit. It grows a little across. */
export const flat = (far, radius) => FLATTEST * Math.tanh(far / radius / FLATTEST);
export const BULGE = 0.35; // and by this share of that
