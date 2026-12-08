// A small imitation of @minecraft/server, enough to place, drive, refuel and break Powerboats in Node.
// Water fills y <= 62 everywhere; boats move by exactly the impulse they're given each tick.
export const GameMode = { Survival: "Survival", Creative: "Creative" };
export const InputButton = { Jump: "Jump" };
export const ButtonState = { Pressed: "Pressed", Released: "Released" };
export const InputPermissionCategory = { Jump: 6 };

export class ItemStack {
  constructor(typeId, amount = 1) { this.typeId = typeId; this.amount = amount; this.props = new Map(); this.lore = []; this.tags = []; }
  getDynamicProperty(k) { return this.props.get(k); }
  setDynamicProperty(k, v) { this.props.set(k, v); }
  setLore(l) { this.lore = l; }
  getTags() { return this.tags; }
}

class Container {
  constructor(size) { this.size = size; this.slots = new Array(size).fill(undefined); }
  getItem(i) { return this.slots[i]; }
  setItem(i, s) { this.slots[i] = s; }
  addItem(s) { const i = this.slots.findIndex((x) => !x); if (i < 0) return s; this.slots[i] = s; return undefined; }
  clearAll() { this.slots.fill(undefined); }
}

export const sounds = [];
export const particles = [];
export const dropped = [];
const entities = [];
export const WATER_TOP = 62;

export const dimension = {
  id: "minecraft:overworld",
  getBlock({ x, y, z }) {
    const fy = Math.floor(y);
    const typeId = fy <= WATER_TOP ? "minecraft:water" : "minecraft:air";
    return { x: Math.floor(x), y: fy, z: Math.floor(z), typeId, isAir: typeId === "minecraft:air", isLiquid: typeId === "minecraft:water", isWaterlogged: false };
  },
  getEntities({ families }) { return entities.filter((e) => e.isValid && families.every((f) => e.families.includes(f))); },
  spawnEntity(id, location) { const e = new Boat(id, location); entities.push(e); return e; },
  playSound(id, location, opts) { sounds.push({ id, opts }); },
  spawnParticle(id) { particles.push(id); },
  spawnItem(stack, location) { dropped.push(stack); },
};

export class Boat {
  constructor(typeId, location) {
    this.typeId = typeId; this.id = `boat${entities.length}`; this.isValid = true; this.families = ["powerboat"];
    this.location = { ...location }; this.rotation = { x: 0, y: 0 }; this.velocity = { x: 0, y: 0, z: 0 };
    this.props = new Map(); this.riders = []; this.dimension = dimension;
    this.hold = typeId.endsWith("cargo_motorboat") ? new Container(54) : undefined;
  }
  getComponent(id) {
    if (id === "minecraft:rideable") return { getRiders: () => this.riders };
    if (id === "minecraft:inventory") return this.hold ? { container: this.hold } : undefined;
    if (id === "minecraft:health") return { resetToMaxValue() {} };
    return undefined;
  }
  getRotation() { return this.rotation; }
  setRotation(r) { this.rotation = { ...r }; }
  getDynamicProperty(k) { return this.props.get(k); }
  setDynamicProperty(k, v) { this.props.set(k, v); }
  clearVelocity() { this.velocity = { x: 0, y: 0, z: 0 }; }
  applyImpulse(v) { this.velocity = { x: this.velocity.x + v.x, y: this.velocity.y + v.y, z: this.velocity.z + v.z }; }
  remove() { this.isValid = false; for (const r of this.riders) r.vehicle = undefined; this.riders = []; }
  /** The game moving the boat by its velocity, and its riders with it. */
  move() {
    this.location = { x: this.location.x + this.velocity.x, y: this.location.y + this.velocity.y, z: this.location.z + this.velocity.z };
    for (const r of this.riders) r.location = { ...this.location };
  }
}

export class Player {
  constructor(name) {
    this.name = name; this.id = `id-${name}`; this.isValid = true; this.dimension = dimension;
    this.location = { x: 0.5, y: 63, z: 0.5 }; this.yaw = 0; this.mode = GameMode.Survival; this.isSneaking = false;
    this.props = new Map(); this.actionBar = []; this.inventory = new Container(36); this.selectedSlotIndex = 0;
    this.keys = { mv: { x: 0, y: 0 }, jump: false }; this.vehicle = undefined; this.permissions = {};
    this.onScreenDisplay = { setActionBar: (t) => this.actionBar.push(t) };
    this.inputInfo = {
      getMovementVector: () => this.keys.mv,
      getButtonState: (b) => (b === InputButton.Jump && this.keys.jump ? ButtonState.Pressed : ButtonState.Released),
    };
    this.inputPermissions = { setPermissionCategory: (c, v) => { this.permissions[c] = v; } };
  }
  getComponent(id) {
    if (id === "minecraft:inventory") return { container: this.inventory };
    if (id === "minecraft:riding") return this.vehicle ? { entityRidingOn: this.vehicle } : undefined;
    return undefined;
  }
  getRotation() { return { x: 0, y: this.yaw }; }
  getGameMode() { return this.mode; }
  getDynamicProperty(k) { return this.props.get(k); }
  setDynamicProperty(k, v) { if (v === undefined) this.props.delete(k); else this.props.set(k, v); }
  getBlockFromViewDirection() { return { block: dimension.getBlock({ x: this.location.x, y: WATER_TOP, z: this.location.z + 2 }) }; }
  teleport(l) { this.location = { ...l }; }
  ride(boat) { boat.riders.push(this); this.vehicle = boat; }
  getOff() { const b = this.vehicle; b.riders = b.riders.filter((r) => r !== this); this.vehicle = undefined; }
}
export const players = [];

function signal() {
  const handlers = [];
  return { subscribe: (h) => handlers.push(h), fire: (e) => handlers.forEach((h) => h(e)) };
}
export const world = {
  beforeEvents: { itemUse: signal(), playerInteractWithBlock: signal(), playerInteractWithEntity: signal() },
  afterEvents: { entityHurt: signal(), playerSpawn: signal(), playerLeave: signal() },
  getAllPlayers: () => players,
  getDimension: (id) => (id === "overworld" ? dimension : { getEntities: () => [] }),
  getEntity: (id) => players.find((p) => p.id === id) ?? entities.find((e) => e.id === id),
};

const queue = [];
const intervals = [];
export const system = {
  currentTick: 0,
  run: (fn) => queue.push(fn),
  runInterval: (fn) => intervals.push(fn),
};

/** One game tick: queued jobs, the script's interval, then the game moves every boat. */
export function step(n = 1) {
  for (let i = 0; i < n; i++) {
    system.currentTick++;
    while (queue.length) queue.shift()();
    intervals.forEach((fn) => fn());
    for (const e of entities) if (e.isValid) e.move();
  }
}
export function flush() { while (queue.length) queue.shift()(); }
export function boats() { return entities.filter((e) => e.isValid); }
