/**
 * UAV Courier: the rules of the drone game, without any drawing.
 *
 * A dispatcher posts an order as a prompt. The visitor flies to the package,
 * picks it up and hovers over the app in the dock that the order belongs to.
 * Pop-ups drift around and cost a life when hit. A rival AI drone, agent-v1,
 * races for the same packages and now and then delivers to the wrong app.
 *
 * `step` moves the game on by a fraction of a second. DroneGame.tsx calls it
 * every frame and draws the result.
 */

import { APPS, type AppId } from "../types";
import { ORDERS, POPUPS } from "./script";

// ── Tuning ─────────────────────────────────────────────────────────────

export const ROUND_SECONDS = 90;
export const LIVES = 3;

const PLAYER_ACCELERATION = 2600;
const PLAYER_MAX_SPEED = 460;
const BOOST_MAX_SPEED = 820;
const BOOST_SECONDS = 0.5;
const BOOST_COOLDOWN = 2.5;
const DRAG = 3.2;

const AGENT_MAX_SPEED = 300;
const AGENT_THINK_SECONDS = 0.9;
/** How often agent-v1 picks the right app. The rest are hallucinations. */
const AGENT_ACCURACY = 0.75;
const AGENT_STUN_SECONDS = 1;

const DRONE_RADIUS = 24;
const PICKUP_DISTANCE = 42;
/** Seconds to hover over an app before the package is dropped into it. */
export const DROP_SECONDS = 0.45;
const HIT_GRACE_SECONDS = 1.5;

const POPUP_SIZE = { w: 230, h: 62 };
const POPUP_SPEED = 70;
const FIRST_POPUPS = 1;
const MAX_POPUPS = 4;
const POPUP_EVERY_SECONDS = 12;

const POINTS_CORRECT = 100;
const POINTS_WRONG = -50;
/** Extra points for a fast delivery, falling to none after 10 seconds. */
const SPEED_BONUS = 50;

const TRACE_LINES = 6;

// ── Types ──────────────────────────────────────────────────────────────

export type Vec = { x: number; y: number };
export type Rect = { x: number; y: number; w: number; h: number };

/** The screen as the game sees it, measured by DroneGame.tsx. */
export type World = {
  width: number;
  height: number;
  /** Where drones may fly: below the top bar. */
  top: number;
  /** Where the dock starts; pop-ups and packages stay above it. */
  dockTop: number;
  /** Each app's icon in the dock. */
  docks: Record<AppId, Rect>;
};

export type Input = {
  /** -1 to 1 on each axis, from the arrow keys or WASD. */
  x: number;
  y: number;
  boost: boolean;
  /** Where a finger or the mouse is held down, if it is. The drone flies there. */
  pointer: Vec | null;
};

type Drone = Vec & { vx: number; vy: number };

export type Order = { id: number; prompt: string; app: AppId; age: number };

export type Package = Vec & { carriedBy: "player" | "agent" | null };

export type Popup = Rect & { id: number; vx: number; vy: number; title: string; body: string };

export type TraceLine = { id: number; kind: "thought" | "action" | "observation" | "error"; text: string };

export type Stats = { delivered: number; wrong: number; collisions: number };

export type Flash = { id: number; text: string; good: boolean };

export type GameState = {
  phase: "playing" | "over";
  timeLeft: number;
  lives: number;
  player: Drone & { boostLeft: number; cooldown: number; grace: number };
  agent: Drone & { thinking: number; stunned: number; plan: AppId | null };
  order: Order;
  pkg: Package;
  /** The app the carrier is hovering over, and for how long. */
  hover: { app: AppId; seconds: number } | null;
  popups: Popup[];
  nextPopupIn: number;
  score: number;
  agentScore: number;
  stats: Stats;
  agentStats: Stats;
  trace: TraceLine[];
  flash: Flash | null;
  ids: number;
};

export type Random = () => number;

// ── Starting a round ───────────────────────────────────────────────────

export function newGame(world: World, random: Random = Math.random): GameState {
  const centre = { x: world.width / 2, y: (world.top + world.dockTop) / 2 };
  const state: GameState = {
    phase: "playing",
    timeLeft: ROUND_SECONDS,
    lives: LIVES,
    player: { x: centre.x - 120, y: centre.y, vx: 0, vy: 0, boostLeft: 0, cooldown: 0, grace: 0 },
    agent: { x: centre.x + 120, y: centre.y, vx: 0, vy: 0, thinking: AGENT_THINK_SECONDS, stunned: 0, plan: null },
    order: { id: 0, prompt: "", app: "about", age: 0 },
    pkg: { x: 0, y: 0, carriedBy: null },
    hover: null,
    popups: [],
    nextPopupIn: POPUP_EVERY_SECONDS,
    score: 0,
    agentScore: 0,
    stats: { delivered: 0, wrong: 0, collisions: 0 },
    agentStats: { delivered: 0, wrong: 0, collisions: 0 },
    trace: [],
    flash: null,
    ids: 0,
  };
  for (let index = 0; index < FIRST_POPUPS; index += 1) addPopup(state, world, random);
  nextOrder(state, world, random);
  return state;
}

// ── One frame ──────────────────────────────────────────────────────────

/** Moves the game on by `dt` seconds. Changes `state` in place. */
export function step(state: GameState, input: Input, dt: number, world: World, random: Random = Math.random) {
  if (state.phase !== "playing") return;

  state.timeLeft = Math.max(0, state.timeLeft - dt);
  state.order.age += dt;
  if (state.timeLeft === 0) return endGame(state);

  movePlayer(state, input, dt, world);
  moveAgent(state, dt, world, random);
  movePopups(state, dt, world);

  state.nextPopupIn -= dt;
  if (state.nextPopupIn <= 0 && state.popups.length < MAX_POPUPS) {
    addPopup(state, world, random);
    state.nextPopupIn = POPUP_EVERY_SECONDS;
  }

  checkCollisions(state);
  if (state.phase !== "playing") return;
  checkPickup(state);
  checkDrop(state, dt, world, random);
}

function movePlayer(state: GameState, input: Input, dt: number, world: World) {
  const player = state.player;
  player.grace = Math.max(0, player.grace - dt);
  player.cooldown = Math.max(0, player.cooldown - dt);
  player.boostLeft = Math.max(0, player.boostLeft - dt);
  if (input.boost && player.cooldown === 0) {
    player.boostLeft = BOOST_SECONDS;
    player.cooldown = BOOST_COOLDOWN;
  }

  let ax = input.x;
  let ay = input.y;
  if (input.pointer) {
    // Fly towards the finger, slowing down as the drone gets close.
    const dx = input.pointer.x - player.x;
    const dy = input.pointer.y - player.y;
    const distance = Math.hypot(dx, dy);
    const pull = Math.min(1, distance / 120);
    if (distance > 4) {
      ax = (dx / distance) * pull;
      ay = (dy / distance) * pull;
    }
  }
  const length = Math.hypot(ax, ay);
  if (length > 1) {
    ax /= length;
    ay /= length;
  }

  player.vx += ax * PLAYER_ACCELERATION * dt;
  player.vy += ay * PLAYER_ACCELERATION * dt;
  player.vx -= player.vx * DRAG * dt;
  player.vy -= player.vy * DRAG * dt;
  limitSpeed(player, player.boostLeft > 0 ? BOOST_MAX_SPEED : PLAYER_MAX_SPEED);
  player.x += player.vx * dt;
  player.y += player.vy * dt;
  keepInside(player, world);
}

/**
 * agent-v1 thinks for a moment after each new order, flies to the package,
 * picks an app (usually the right one) and flies there. It steers around
 * pop-ups, but not always well enough.
 */
function moveAgent(state: GameState, dt: number, world: World, random: Random) {
  const agent = state.agent;
  if (agent.stunned > 0) {
    agent.stunned = Math.max(0, agent.stunned - dt);
    agent.vx *= 0.9;
    agent.vy *= 0.9;
    return;
  }
  if (agent.thinking > 0) {
    agent.thinking = Math.max(0, agent.thinking - dt);
    if (agent.thinking === 0) {
      trace(state, "action", `fly_to(package #${state.order.id})`);
    }
    return;
  }

  let target: Vec;
  if (state.pkg.carriedBy === "agent") {
    if (!agent.plan) agent.plan = choosePlan(state, random);
    target = centreOf(world.docks[agent.plan]);
  } else if (state.pkg.carriedBy === null) {
    target = state.pkg;
  } else {
    // The visitor has the package: wait near the middle for the next order.
    target = { x: world.width / 2, y: (world.top + world.dockTop) / 2 };
  }

  const dx = target.x - agent.x;
  const dy = target.y - agent.y;
  const distance = Math.hypot(dx, dy) || 1;
  let ax = dx / distance;
  let ay = dy / distance;

  // Push away from pop-ups that are close.
  for (const popup of state.popups) {
    const near = nearestPoint(popup, agent);
    const px = agent.x - near.x;
    const py = agent.y - near.y;
    const gap = Math.hypot(px, py) || 1;
    if (gap < 70) {
      ax += (px / gap) * 1.6 * (1 - gap / 70);
      ay += (py / gap) * 1.6 * (1 - gap / 70);
    }
  }

  agent.vx += ax * 1800 * dt;
  agent.vy += ay * 1800 * dt;
  agent.vx -= agent.vx * DRAG * dt;
  agent.vy -= agent.vy * DRAG * dt;
  // Slow down when arriving, so it can hover over a dock icon.
  limitSpeed(agent, Math.min(AGENT_MAX_SPEED, 60 + distance * 3));
  agent.x += agent.vx * dt;
  agent.y += agent.vy * dt;
  keepInside(agent, world);
}

function choosePlan(state: GameState, random: Random): AppId {
  const right = state.order.app;
  const confident = random() < AGENT_ACCURACY;
  const wrongApps = APPS.filter((app) => app !== right);
  const plan = confident ? right : wrongApps[Math.floor(random() * wrongApps.length)];
  const confidence = (confident ? 0.7 + random() * 0.25 : 0.55 + random() * 0.3).toFixed(2);
  trace(state, "thought", `"${shorten(state.order.prompt)}" → ${appName(plan)} (p=${confidence})`);
  trace(state, "action", `deliver(app="${plan}")`);
  return plan;
}

function movePopups(state: GameState, dt: number, world: World) {
  for (const popup of state.popups) {
    popup.x += popup.vx * dt;
    popup.y += popup.vy * dt;
    const bottom = world.dockTop - 12;
    if (popup.x < 0 || popup.x + popup.w > world.width) {
      popup.vx = -popup.vx;
      popup.x = clamp(popup.x, 0, world.width - popup.w);
    }
    if (popup.y < world.top || popup.y + popup.h > bottom) {
      popup.vy = -popup.vy;
      popup.y = clamp(popup.y, world.top, bottom - popup.h);
    }
  }
}

function checkCollisions(state: GameState) {
  const { player, agent } = state;
  for (const popup of state.popups) {
    if (player.grace === 0 && touches(popup, player, DRONE_RADIUS)) {
      state.lives -= 1;
      state.stats.collisions += 1;
      player.grace = HIT_GRACE_SECONDS;
      flash(state, `💥 ${popup.title}`, false);
      if (state.pkg.carriedBy === "player") {
        state.pkg.carriedBy = null;
        state.hover = null;
      }
      if (state.lives === 0) return endGame(state);
    }
    if (agent.stunned === 0 && touches(popup, agent, DRONE_RADIUS)) {
      agent.stunned = AGENT_STUN_SECONDS;
      state.agentStats.collisions += 1;
      trace(state, "error", `collided with "${popup.title}", retrying`);
      if (state.pkg.carriedBy === "agent") {
        state.pkg.carriedBy = null;
        agent.plan = null;
        state.hover = null;
      }
      // Bounce off, so it doesn't hit the same pop-up again straight away.
      const near = nearestPoint(popup, agent);
      const away = Math.hypot(agent.x - near.x, agent.y - near.y) || 1;
      agent.vx = ((agent.x - near.x) / away) * 200;
      agent.vy = ((agent.y - near.y) / away) * 200;
    }
  }
}

function checkPickup(state: GameState) {
  const { pkg, player, agent } = state;
  if (pkg.carriedBy !== null) return;
  if (distance(player, pkg) < PICKUP_DISTANCE) {
    pkg.carriedBy = "player";
    if (agent.thinking === 0) trace(state, "observation", "package taken by visitor, waiting");
  } else if (agent.thinking === 0 && agent.stunned === 0 && distance(agent, pkg) < PICKUP_DISTANCE) {
    pkg.carriedBy = "agent";
    trace(state, "observation", `picked up package #${state.order.id}`);
  }
}

/** The carrier delivers by hovering over an app in the dock for a moment. */
function checkDrop(state: GameState, dt: number, world: World, random: Random) {
  const { pkg } = state;
  if (pkg.carriedBy === null) {
    state.hover = null;
    return;
  }
  const carrier = pkg.carriedBy === "player" ? state.player : state.agent;
  pkg.x = carrier.x;
  pkg.y = carrier.y + 26;

  const app = APPS.find((id) => inside(world.docks[id], carrier, 10)) ?? null;
  if (!app) {
    state.hover = null;
    return;
  }
  state.hover = state.hover?.app === app ? { app, seconds: state.hover.seconds + dt } : { app, seconds: 0 };
  if (state.hover.seconds < DROP_SECONDS) return;

  const right = app === state.order.app;
  const bonus = Math.round(Math.max(0, SPEED_BONUS * (1 - state.order.age / 10)));
  if (pkg.carriedBy === "player") {
    if (right) {
      state.score += POINTS_CORRECT + bonus;
      state.stats.delivered += 1;
      flash(state, `✓ Delivered to ${appName(app)} +${POINTS_CORRECT + bonus}`, true);
    } else {
      state.score += POINTS_WRONG;
      state.stats.wrong += 1;
      flash(state, `✗ Wrong app: ${appName(app)} ${POINTS_WRONG}`, false);
    }
  } else {
    if (right) {
      state.agentScore += POINTS_CORRECT + bonus;
      state.agentStats.delivered += 1;
      trace(state, "observation", `delivered to ${appName(app)} ✓`);
    } else {
      state.agentScore += POINTS_WRONG;
      state.agentStats.wrong += 1;
      trace(state, "error", `hallucinated: ${appName(app)} ≠ ${appName(state.order.app)}`);
    }
  }
  nextOrder(state, world, random);
}

function endGame(state: GameState) {
  state.phase = "over";
  state.hover = null;
}

// ── Orders, pop-ups and the trace ──────────────────────────────────────

function nextOrder(state: GameState, world: World, random: Random) {
  const previous = state.order.prompt;
  const choices = ORDERS.filter((order) => order.prompt !== previous);
  const pick = choices[Math.floor(random() * choices.length)];
  state.order = { id: state.order.id + 1, prompt: pick.prompt, app: pick.app, age: 0 };
  state.pkg = { ...findSpot(state, world, random), carriedBy: null };
  state.hover = null;
  state.agent.plan = null;
  state.agent.thinking = AGENT_THINK_SECONDS;
  trace(state, "thought", `new order #${state.order.id}: reading prompt…`);
}

/** A spot for the package: away from both drones and clear of pop-ups. */
function findSpot(state: GameState, world: World, random: Random): Vec {
  const margin = 50;
  let best: Vec = { x: world.width / 2, y: (world.top + world.dockTop) / 2 };
  for (let attempt = 0; attempt < 30; attempt += 1) {
    const spot = {
      x: margin + random() * (world.width - margin * 2),
      y: world.top + margin + random() * Math.max(1, world.dockTop - world.top - margin * 2),
    };
    best = spot;
    const clear = state.popups.every((popup) => !touches(popup, spot, 30));
    const fair = distance(spot, state.player) > 180 && distance(spot, state.agent) > 180;
    if (clear && fair) break;
  }
  return best;
}

function addPopup(state: GameState, world: World, random: Random) {
  const used = new Set(state.popups.map((popup) => popup.title));
  const choices = POPUPS.filter((popup) => !used.has(popup.title));
  const pick = choices[Math.floor(random() * choices.length)] ?? POPUPS[0];
  const angle = random() * Math.PI * 2;
  const w = Math.min(POPUP_SIZE.w, world.width * 0.6);
  // Start along the top or bottom edge, away from the drones in the middle.
  const fromTop = random() < 0.5;
  state.popups.push({
    id: ++state.ids,
    x: random() * Math.max(1, world.width - w),
    y: fromTop ? world.top + 4 : world.dockTop - 12 - POPUP_SIZE.h - 4,
    w,
    h: POPUP_SIZE.h,
    vx: Math.cos(angle) * POPUP_SPEED,
    vy: (fromTop ? 1 : -1) * Math.abs(Math.sin(angle)) * POPUP_SPEED,
    ...pick,
  });
}

function trace(state: GameState, kind: TraceLine["kind"], text: string) {
  state.trace = [...state.trace, { id: ++state.ids, kind, text }].slice(-TRACE_LINES);
}

function flash(state: GameState, text: string, good: boolean) {
  state.flash = { id: ++state.ids, text, good };
}

// ── The eval report ────────────────────────────────────────────────────

export type Report = {
  score: number;
  agentScore: number;
  delivered: number;
  hallucinations: number;
  collisions: number;
  /** Share of deliveries that went to the right app, 0 to 1. */
  accuracy: number | null;
  agentDelivered: number;
  agentHallucinations: number;
  agentAccuracy: number | null;
  beatAgent: boolean;
};

export function report(state: GameState): Report {
  const accuracy = (stats: Stats) => {
    const total = stats.delivered + stats.wrong;
    return total === 0 ? null : stats.delivered / total;
  };
  return {
    score: state.score,
    agentScore: state.agentScore,
    delivered: state.stats.delivered,
    hallucinations: state.stats.wrong,
    collisions: state.stats.collisions,
    accuracy: accuracy(state.stats),
    agentDelivered: state.agentStats.delivered,
    agentHallucinations: state.agentStats.wrong,
    agentAccuracy: accuracy(state.agentStats),
    beatAgent: state.score > state.agentScore,
  };
}

// ── Geometry ───────────────────────────────────────────────────────────

const APP_NAMES: Record<AppId, string> = {
  about: "About",
  projects: "Projects",
  experience: "Résumé",
  // Short, so the names over the dock icons don't run into each other.
  repos: "Repos",
  terminal: "Terminal",
  messages: "Messages",
  settings: "Settings",
};

export function appName(app: AppId) {
  return APP_NAMES[app];
}

function shorten(text: string) {
  return text.length > 34 ? `${text.slice(0, 33)}…` : text;
}

function limitSpeed(drone: Drone, max: number) {
  const speed = Math.hypot(drone.vx, drone.vy);
  if (speed > max) {
    drone.vx = (drone.vx / speed) * max;
    drone.vy = (drone.vy / speed) * max;
  }
}

function keepInside(drone: Drone, world: World) {
  const x = clamp(drone.x, DRONE_RADIUS, world.width - DRONE_RADIUS);
  const y = clamp(drone.y, world.top + DRONE_RADIUS, world.height - DRONE_RADIUS);
  if (x !== drone.x) drone.vx = 0;
  if (y !== drone.y) drone.vy = 0;
  drone.x = x;
  drone.y = y;
}

function clamp(value: number, min: number, max: number) {
  return Math.min(Math.max(value, min), max);
}

function distance(a: Vec, b: Vec) {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

function centreOf(rect: Rect): Vec {
  return { x: rect.x + rect.w / 2, y: rect.y + rect.h / 2 };
}

function nearestPoint(rect: Rect, point: Vec): Vec {
  return { x: clamp(point.x, rect.x, rect.x + rect.w), y: clamp(point.y, rect.y, rect.y + rect.h) };
}

function touches(rect: Rect, point: Vec, radius: number) {
  return distance(nearestPoint(rect, point), point) < radius;
}

function inside(rect: Rect, point: Vec, padding: number) {
  return (
    point.x >= rect.x - padding &&
    point.x <= rect.x + rect.w + padding &&
    point.y >= rect.y - padding &&
    point.y <= rect.y + rect.h + padding
  );
}
