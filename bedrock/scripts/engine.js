// Powerboat handling and fuel, with no Minecraft code in it. A port of PowerBoatEngine.java plus the
// vanilla boat steps it builds on (water friction, rowing, turning), in the same order as Java:
//   1. engine: trim sideways drift, add thrust (or hold cruise speed), extra turning per hull
//   2. vanilla float: friction (0.9 on water) on speed and turning
//   3. vanilla control: +-1 degree of turn per tick, +0.04 forward when W is held
// Units: blocks per tick and degrees. Yaw 0 faces +Z; forward is (-sin(yaw), cos(yaw)), as in Java.

export const SPECS = {
  //            seats top   grip  turn   rev   tank   use  pitch stern
  runabout: spec(2, 1.00, 0.30, 0.00, 0.30, 16000, 1.0, 1.00, 1.3),
  hydroplane: spec(1, 1.45, 0.12, -0.35, 0.20, 12000, 1.5, 1.25, 1.3),
  jet_ski: spec(1, 0.90, 0.55, 0.30, 0.35, 9600, 0.8, 1.45, 0.85),
  cargo_motorboat: spec(1, 0.65, 0.40, -0.20, 0.40, 24000, 0.7, 0.75, 1.7),
};

function spec(seats, topSpeed, lateralGrip, turnFactor, reverseFactor, tankSize, fuelUse, enginePitch, sternOffset) {
  return {
    seats, topSpeed, lateralGrip, turnFactor, reverseFactor, tankSize, fuelUse, enginePitch, sternOffset,
    /** Extra thrust per tick to reach topSpeed: steady speed on water is (0.9 * thrust + 0.04) / 0.1. */
    thrust: Math.max(0, (0.1 * topSpeed - 0.04) / 0.9),
    /** New boats come with a quarter tank. */
    starterFuel: Math.floor(tankSize / 4),
  };
}

const DEG = Math.PI / 180;
/** Cruise speed changes in steps of 1 block per second. */
export const CRUISE_STEP = 0.05;
/** Lowest speed cruise control holds: 5 blocks per second. */
export const CRUISE_MIN = 0.25;
const ROWING_THRUST = 0.04 / 0.9;
const f32 = Math.fround;

export class BoatEngine {
  constructor(boatSpec) {
    this.spec = boatSpec;
    this.vx = 0;
    this.vz = 0;
    this.yaw = 0;
    this.deltaRotation = 0; // vanilla turning momentum
    this.turnMemory = 0; // the engine's extra turning
    this.cruising = false;
    this.cruiseTarget = 0;
    this.lastUp = false;
    this.lastDown = false;
    this.holdTicks = 0;
    this.burnTimer = 0;
    this.soundTimer = 0;
  }

  forwardSpeed() {
    const r = this.yaw * DEG;
    return this.vx * -Math.sin(r) + this.vz * Math.cos(r);
  }

  /** The cruise control button: on at the current speed (at least 5 blocks/s), or off. */
  toggleCruise(fuel) {
    if (this.cruising) {
      this.cruising = false;
    } else if (fuel > 0) {
      const current = Math.max(this.forwardSpeed(), CRUISE_MIN);
      const rounded = Math.round(current / CRUISE_STEP) * CRUISE_STEP;
      this.cruiseTarget = Math.min(rounded, this.spec.topSpeed);
      this.cruising = true;
    }
  }

  /**
   * One tick.
   * @param input the held keys (up, down, left, right), or undefined when nobody is driving
   * @param fuel current fuel
   * @param status "water", "land" or "air"
   */
  step(input, fuel, status) {
    const spec = this.spec;
    const driven = !!input;
    const keys = input ?? { up: false, down: false, left: false, right: false };

    // 1. Engine
    if (!driven) {
      this.turnMemory = 0;
      this.cruising = false;
    } else {
      if (fuel <= 0) this.cruising = false;
      if (this.cruising) this.adjustCruiseTarget(keys);
      this.lastUp = keys.up;
      this.lastDown = keys.down;
      if (fuel <= 0 || status !== "water") {
        this.turnMemory = f32(this.turnMemory * f32(0.9));
      } else {
        const r = this.yaw * DEG;
        const fx = -Math.sin(r);
        const fz = Math.cos(r);
        let forward = this.vx * fx + this.vz * fz;
        const sideX = (this.vx - forward * fx) * (1 - spec.lateralGrip);
        const sideZ = (this.vz - forward * fz) * (1 - spec.lateralGrip);
        if (this.cruising) {
          const hold = this.cruiseTarget * (1 / 0.9 - 1);
          const push = hold + 0.5 * (this.cruiseTarget - forward);
          forward += Math.min(Math.max(push, 0), spec.thrust + ROWING_THRUST);
        } else if (keys.up && !keys.down) {
          forward += spec.thrust;
        } else if (keys.down && !keys.up) {
          forward -= spec.thrust * spec.reverseFactor;
        }
        this.vx = forward * fx + sideX;
        this.vz = forward * fz + sideZ;
        this.turnMemory = f32(this.turnMemory * f32(0.9));
        if (keys.left) this.turnMemory = f32(this.turnMemory - 1);
        if (keys.right) this.turnMemory = f32(this.turnMemory + 1);
        const extraYaw = f32(this.turnMemory * f32(spec.turnFactor));
        if (Math.abs(extraYaw) > 0.001) this.yaw = f32(this.yaw + extraYaw);
      }
    }

    // 2. Vanilla float: water and air keep 90%; a driven boat on land drags (half of block friction 0.6).
    const friction = status === "land" ? (driven ? 0.3 : 0.6) : 0.9;
    this.vx *= friction;
    this.vz *= friction;
    this.deltaRotation = f32(this.deltaRotation * f32(friction));

    // 3. Vanilla control (the driver's paddling and steering)
    if (driven) {
      let f = 0;
      if (keys.left) this.deltaRotation = f32(this.deltaRotation - 1);
      if (keys.right) this.deltaRotation = f32(this.deltaRotation + 1);
      if (keys.right !== keys.left && !keys.up && !keys.down) f += 0.005;
      this.yaw = f32(this.yaw + this.deltaRotation);
      if (keys.up) f += 0.04;
      if (keys.down) f -= 0.005;
      const r = this.yaw * DEG;
      this.vx += Math.sin(-r) * f;
      this.vz += Math.cos(r) * f;
    }
  }

  /** While cruising, W and S nudge the set speed by 1 block/s per tap, or keep changing it while held. */
  adjustCruiseTarget(keys) {
    const up = keys.up && !keys.down;
    const down = keys.down && !keys.up;
    if (!up && !down) {
      this.holdTicks = 0;
      return;
    }
    const pressed = up ? !this.lastUp : !this.lastDown;
    this.holdTicks = pressed ? 0 : this.holdTicks + 1;
    if (pressed || (this.holdTicks >= 8 && this.holdTicks % 3 === 0)) {
      this.cruiseTarget = Math.min(this.cruiseTarget + (up ? CRUISE_STEP : -CRUISE_STEP), this.spec.topSpeed);
      if (this.cruiseTarget < CRUISE_STEP / 2) this.cruising = false;
    }
  }

  /** Fuel burned this tick, given how far the boat actually moved. Returns the whole units to remove. */
  burn(moved, fuel) {
    if (fuel <= 0 || moved < 0.03) return 0;
    const ratio = Math.min(1, Math.max(0, moved / this.spec.topSpeed));
    this.burnTimer = f32(this.burnTimer + f32((0.25 + 0.75 * ratio) * this.spec.fuelUse));
    const whole = Math.floor(this.burnTimer);
    this.burnTimer -= whole;
    return whole;
  }

  /** Engine sound: returns { volume, pitch } when a clip should start this tick, else undefined. */
  sound(moved, running) {
    if (!running) {
      this.soundTimer = 0;
      return undefined;
    }
    const ratio = Math.min(1, Math.max(0, moved / this.spec.topSpeed));
    this.soundTimer += 0.2 + 0.3 * ratio;
    if (this.soundTimer < 1) return undefined;
    this.soundTimer -= 1;
    return { volume: 0.3 + 0.35 * ratio, pitch: this.spec.enginePitch * (0.8 + 0.7 * ratio) };
  }
}

/**
 * How much fuel an item adds, in furnace burn ticks (same values as the Java version).
 * `tags` is the item's tag list.
 */
export function fuelValue(typeId, tags = []) {
  switch (typeId) {
    case "minecraft:lava_bucket": return 20000;
    case "minecraft:coal_block": return 16000;
    case "minecraft:dried_kelp_block": return 4000;
    case "minecraft:blaze_rod": return 2400;
    case "minecraft:coal":
    case "minecraft:charcoal": return 1600;
    default: break;
  }
  const nether = /crimson|warped/.test(typeId); // nether wood doesn't burn
  if (!nether && (tags.includes("minecraft:logs") || tags.includes("minecraft:planks"))) return 300;
  if (OTHER_FUEL.test(typeId)) return 200;
  return 0;
}

// Other things a furnace burns (Bedrock has no "is fuel" check for scripts). Crimson and warped wood don't burn.
const WOOD = "(oak|spruce|birch|jungle|acacia|dark_oak|mangrove|cherry|pale_oak|bamboo)";
const OTHER_FUEL = new RegExp(
  `^minecraft:(${WOOD}_(slab|stairs|fence|fence_gate|door|trapdoor|pressure_plate|button|sign|hanging_sign|boat|chest_boat|raft|chest_raft|shelf)`
  + "|[a-z_]+_(sapling|wool|carpet|banner)|wooden_[a-z_]+|stick|bamboo|bamboo_mosaic[a-z_]*|scaffolding|bowl|crafting_table|bookshelf"
  + "|chiseled_bookshelf|chest|trapped_chest|barrel|ladder|bow|crossbow|fishing_rod|lectern|composter|noteblock|jukebox|loom"
  + "|cartography_table|fletching_table|smithing_table|deadbush|azalea|flowering_azalea|mangrove_roots|banner)$",
);
