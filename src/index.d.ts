/** The ways to throw a ball. Another one is taken if there is no room for it where the ball is, or no free way within a tenth of a second. */
export type Flight = 'toss' | 'lob' | 'drive' | 'stall' | 'curve' | 'windup' | 'flick' | 'flutter' | 'bank' | 'ceiling' | 'corner' | 'skip' | 'rim' | 'swirl';

/** The ways to smooth a ball out again. */
export type Opening = 'spring' | 'corners' | 'page' | 'tugs' | 'middle' | 'roll' | 'relax' | 'palm';

export interface Landing {
  /** Centre of the ball in the window, in CSS pixels. */
  x: number;
  y: number;
  /** Width of the ball when it gets there. A smaller ball keeps its size. */
  diameter: number;
  /** The rim of what it falls into. With this it may also bounce off the rim, or run round it. */
  mouth?: { left: number; right: number; y: number };
}

export interface CrumpleOptions {
  /**
   * Where to throw it. The ball drops in behind the top edge of an element, or stops exactly at the point a function
   * returns, which is asked once per throw, and once more on the way back. Without a target it falls off the bottom of
   * the window.
   */
  to?: Element | ((ball: Ball) => Landing) | null;
  /** The noise of the paper, worked out for every ball from its size, its creases, its flight and what it hits. Off by default. */
  sound?: boolean;
  /** How to throw it. Chance decides otherwise, and never throws two the same way in a row. */
  flight?: Flight;
  /** How fast it flies, both ways: 2 is twice as fast. */
  pace?: number;
  /**
   * The same seed always gives the same creases, and the same flight from the same place: no other ball ever knocks this
   * one off its way. If others are in the way when it is thrown, it waits up to half a second for them to pass.
   */
  seed?: number;
  /**
   * Plays even where the visitor's system asks for less motion, which otherwise means a plain fade. Only for visitors
   * who have asked for it on your page.
   */
  motion?: boolean;
}

/**
 * A ball is only thrown once there is a way on which it and all those it may hit get home. Until then, a few hundredths of
 * a second as a rule, it stays in the hand and is still `crumpling`, or stays where it lies and is still `landed`. On its
 * way back it is `unfolding` as soon as it touches the page, a little before its place: it skids into that while it opens.
 */
export type BallState = 'loading' | 'crumpling' | 'flying' | 'landed' | 'returning' | 'unfolding' | 'flat' | 'faded';

export interface Ball {
  readonly element: HTMLElement;
  readonly state: BallState;
  /** Resolves when the ball leaves the page: the moment to close the gap it left. */
  readonly lifted: Promise<Ball>;
  /** Resolves when the ball has landed, or after undo() when the element is flat again. */
  readonly finished: Promise<Ball>;
  /** Width of the ball where it landed, in CSS pixels. 0 when the element faded instead. */
  readonly diameter: number;
  /**
   * Speed at which it arrived, in CSS pixels per second, for handing it over to physics of your own. Like `spin` and
   * `spot` it is only certain once the ball is there: another ball may still hit it on the way.
   */
  readonly velocity: { x: number; y: number };
  /** How fast it still turned by then, clockwise, in radians per second. */
  readonly spin: number;
  /**
   * Where its flight ends, in the window: the point that a function in `to` gives, or anywhere in the opening of
   * something with a rim. Undefined before it flies.
   */
  readonly spot?: { x: number; y: number };
  /** How it flew last, there or back. A 'carom' was thrown at another ball, off which it gets home: that only happens on the way back. */
  readonly flight?: Flight | 'carom';
  /** How it was opened last. */
  readonly opening?: Opening;
  /**
   * Brings the ball back and smooths it out. The element has to be in its place on the page again. When a framework has
   * made a new element for the same thing, pass that one: the paper unfolds onto it. Chance decides how it flies and opens,
   * unless you choose an `opening`.
   */
  undo(element?: HTMLElement, options?: { opening?: Opening }): Promise<Ball>;
  /**
   * How far the ball in `picture()` reaches in evenly spaced directions, clockwise from the right, in CSS pixels, for
   * physics of your own. Null when the element faded instead.
   */
  outline(rays?: number): number[] | null;
  /** The landed ball as a square canvas with two pixels to each of `diameter`, or null when the element faded instead. */
  picture(): HTMLCanvasElement | null;
}

/** Crumples an element into a paper ball and throws it away. The element stays in the document, hidden. */
export function crumple(element: HTMLElement, options?: CrumpleOptions): Ball;

/**
 * Does the one-off work ahead of time, in small pieces while the page is idle. Without it the very first sheet hesitates
 * for a moment. Set `sound` when you are going to use the sound as well.
 */
export function prepare(options?: { sound?: boolean }): Promise<void>;

export interface WastebasketOptions {
  /** Where to put the bin. Without this it stands in the bottom right corner of the window. */
  into?: Element;
  /** How many balls it holds, 17 by default. When another one falls in, the oldest is gone for good. */
  room?: number;
  /** The noise of the paper, worked out for every ball from its size, its creases, its flight and what it hits. Off by default. */
  sound?: boolean;
  /** Plays even where the visitor's system asks for less motion. Only for visitors who have asked for it on your page. */
  motion?: boolean;
  /**
   * Milliseconds. The bin then only comes up when something is thrown, and goes down again, with everything in it, when
   * nobody has wanted anything back for this long. Without it the bin is always there.
   */
  linger?: number;
  /** Called whenever something is thrown, lands, comes back or is gone. */
  change?: (bin: Wastebasket) => void;
  /** Set to false to call `prepare()` yourself. */
  ready?: boolean;
}

export interface TossOptions {
  /**
   * What takes up the room in the list, if that is not the element itself but something around it. With null the place
   * stays empty and nothing closes up.
   */
  slot?: HTMLElement | null;
  /** Takes it out of your own list, at once or a moment later. Without this the slot is hidden. */
  remove?: () => unknown;
  /** Puts it back into your list. If that makes a new element which looks different from the old one, return it. */
  restore?: () => unknown;
  /** It can no longer be taken back: the time to really delete it. */
  gone?: (element: HTMLElement) => void;
  /** It is never the one to go when the bin is full. */
  keep?: boolean;
  /** What a screen reader calls the ball. "Take back: " and the text of the element by default. */
  label?: string;
  /** How to throw it. Chance decides otherwise, and never throws two the same way in a row. */
  flight?: Flight;
  /** How fast it flies, both ways: 2 is twice as fast. */
  pace?: number;
}

export interface Throw {
  readonly element: HTMLElement;
  readonly ball?: Ball;
  /** What a screen reader calls the ball. */
  label: string;
  /** Resolves when it has left its place, and the rest has begun to close up. */
  readonly lifted: Promise<Throw>;
  /** Resolves when the ball lies in the bin. */
  readonly landed: Promise<Throw>;
  /** Brings it back, the same as a click on the ball. Resolves when it lies flat in its place. */
  back(): Promise<void>;
}

export interface Wastebasket {
  /** The bin itself, to place it and to give it a size and a colour with CSS. */
  readonly element: HTMLElement;
  /** Everything that can still be taken back, oldest first. */
  readonly thrown: Throw[];
  /** Whether anything is on its way, in or out. */
  readonly busy: boolean;
  room: number;
  sound: boolean;
  motion: boolean;
  /** Crumples an element, throws it in here and closes the gap it leaves. */
  toss(element: HTMLElement, options?: TossOptions): Throw;
  /** Brings back what was thrown last. */
  undo(): Promise<void>;
  /** Whether this element has been thrown away, by itself or with something it lies in. */
  has(element: Element): boolean;
  /** Everything in it is gone for good. */
  empty(): Promise<void>;
  /** Takes the bin off the page, with everything in it. */
  remove(): Promise<void>;
  /** Gets the one-off work done while the page is idle. Happens by itself unless `ready` is false. */
  prepare(): Promise<void>;
}

/** Puts a wire bin in the corner of the window. Whatever you throw in can be taken out again with a click. */
export function wastebasket(options?: WastebasketOptions): Wastebasket;
