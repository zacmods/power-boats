// Powerboats for Bedrock, by ZacMods: fuel-powered boats with cruise control.
//
// engine.js has the handling (a port of the Java engine). This file runs it: the boats are custom
// entities that this script floats, drives and turns every tick (like Zac's Magic Carpet), plus fuel,
// refuelling, the gauge, engine sound and wake, placing and breaking, and the cargo hold.
//
// Controls while driving: W/S throttle and reverse, A/D steer, Jump switches cruise control.
// Bedrock throws a rider off most custom vehicles when they press Jump, so Jump is switched off for
// riders (the script still sees it) and always handed back when they get off.

import {
  world,
  system,
  ItemStack,
  Player,
  GameMode,
  InputButton,
  ButtonState,
  InputPermissionCategory,
} from "@minecraft/server";
import { SPECS, BoatEngine, fuelValue } from "./engine.js";

const NS = "powerboats";
const TYPES = Object.keys(SPECS); // runabout, hydroplane, jet_ski, cargo_motorboat
const ENTITY_IDS = new Set(TYPES.map((t) => `${NS}:${t}`));
const P_FUEL = `${NS}:fuel`;
const JUMP_LOCK = `${NS}:jump_locked`;
/** How deep the hull sits: the cockpit floor stays just above the water, so water doesn't show inside. */
const DRAFT = 0.15;
const GRAVITY = 0.04;
const BREAK_DAMAGE = 30; // three punches, like a vanilla boat

const live = new Map(); // entity id -> state
const locked = new Set(); // players whose Jump is switched off while riding
let tick = 0;

// ------------------------------------------------------------------ helpers

const typeOf = (entity) => entity.typeId.slice(NS.length + 1);

function ridersOf(boat) {
  try {
    return boat.getComponent("minecraft:rideable")?.getRiders() ?? [];
  } catch {
    return [];
  }
}

function vehicleOf(entity) {
  try {
    return entity.getComponent("minecraft:riding")?.entityRidingOn;
  } catch {
    return undefined;
  }
}

function isCreative(player) {
  try {
    return player.getGameMode() === GameMode.Creative;
  } catch {
    return false;
  }
}

function actionBar(player, text) {
  try {
    player.onScreenDisplay.setActionBar(text);
  } catch {
    // fine
  }
}

function fuelOf(boat) {
  const v = boat.getDynamicProperty(P_FUEL);
  return typeof v === "number" ? v : SPECS[typeOf(boat)].starterFuel;
}

function setFuel(boat, fuel) {
  boat.setDynamicProperty(P_FUEL, Math.max(0, Math.min(SPECS[typeOf(boat)].tankSize, Math.round(fuel))));
}

function stateOf(boat) {
  let st = live.get(boat.id);
  if (!st) {
    const engine = new BoatEngine(SPECS[typeOf(boat)]);
    try {
      engine.yaw = boat.getRotation().y;
    } catch {
      // fine
    }
    st = { engine, vy: 0, kh: 1, lastLoc: undefined, lastV: undefined, moved: 0, damage: 0, lastJump: false, hud: 0, seen: tick, riders: [] };
    live.set(boat.id, st);
  }
  st.seen = tick;
  return st;
}

function setPermission(player, category, allowed) {
  try {
    player.inputPermissions.setPermissionCategory(category, allowed);
  } catch {
    // fine
  }
}

function lockJump(player, seated) {
  seated.add(player.id);
  if (locked.has(player.id)) return;
  locked.add(player.id);
  setPermission(player, InputPermissionCategory.Jump, false);
  player.setDynamicProperty(JUMP_LOCK, true);
}

function unlockJump(player) {
  locked.delete(player.id);
  setPermission(player, InputPermissionCategory.Jump, true);
  player.setDynamicProperty(JUMP_LOCK, undefined);
}

// ------------------------------------------------------------------ water

function isWater(block) {
  return !!block && (block.typeId === "minecraft:water" || block.typeId === "minecraft:flowing_water" || block.isWaterlogged);
}

/** The water surface under/around the boat (y of the top of the highest water block), or undefined. */
function waterSurface(dimension, loc) {
  const x = Math.floor(loc.x);
  const z = Math.floor(loc.z);
  const base = Math.floor(loc.y);
  for (let y = base + 1; y >= base - 2; y--) {
    let block;
    try {
      block = dimension.getBlock({ x, y, z });
    } catch {
      return undefined;
    }
    if (isWater(block) && !isWater(dimension.getBlock({ x, y: y + 1, z }))) return y + 0.9;
  }
  return undefined;
}

function isSolid(dimension, loc) {
  try {
    const block = dimension.getBlock(loc);
    return !!block && !block.isAir && !block.isLiquid;
  } catch {
    return false;
  }
}

// ------------------------------------------------------------------ every tick

system.runInterval(() => {
  tick++;
  if (tick === 1) for (const p of world.getAllPlayers()) restoreControls(p);
  const seated = new Set();
  for (const dimId of ["overworld", "nether", "the_end"]) {
    let boats = [];
    try {
      boats = world.getDimension(dimId).getEntities({ families: ["powerboat"] });
    } catch {
      // fine
    }
    for (const boat of boats) {
      try {
        boatTick(boat, seated);
      } catch (e) {
        if (tick % 200 === 0) console.warn(`[Powerboats] ${e}`);
      }
    }
  }
  // Give Jump back to anyone who isn't on a powerboat any more.
  for (const id of [...locked]) {
    if (seated.has(id)) continue;
    locked.delete(id);
    const p = world.getEntity(id);
    if (p instanceof Player) unlockJump(p);
  }
  if (tick % 200 === 0) for (const [id, st] of live) if (tick - st.seen > 200) live.delete(id);
}, 1);

function boatTick(boat, seated) {
  const st = stateOf(boat);
  const spec = SPECS[typeOf(boat)];
  const riders = ridersOf(boat);
  for (const r of riders) if (r instanceof Player) lockJump(r, seated);
  checkDismounts(boat, st, riders);
  const driver = riders[0] instanceof Player ? riders[0] : undefined;
  const loc = boat.location;

  // How far did it really move last tick? (collisions, and the speed for fuel, sound and gauge)
  if (st.lastLoc && st.lastV) {
    const dx = loc.x - st.lastLoc.x;
    const dz = loc.z - st.lastLoc.z;
    const moved = Math.hypot(dx, dz);
    st.moved = moved > 4 ? 0 : moved;
    const asked = Math.hypot(st.lastV.x, st.lastV.z);
    if (asked > 0.05 && moved <= 4) {
      const ratio = moved / asked;
      if (ratio < 0.4) {
        // Bumped into something: keep only the motion that actually happened, like a vanilla boat.
        st.engine.vx = dx;
        st.engine.vz = dz;
      } else if (ratio < 1.6) {
        st.kh = Math.min(1.1, Math.max(0.5, st.kh * (0.9 + 0.1 * ratio))); // learn the game's own drag
      }
    }
    if (st.lastV.y < -0.05 && loc.y - st.lastLoc.y > st.lastV.y * 0.4) st.vy = 0; // landed
  }

  const surface = waterSurface(boat.dimension, loc);
  const onGround = surface === undefined && isSolid(boat.dimension, { x: loc.x, y: loc.y - 0.05, z: loc.z });
  const status = surface !== undefined ? "water" : onGround ? "land" : "air";

  // Input
  let input;
  let fuel = fuelOf(boat);
  if (driver) {
    let mv = { x: 0, y: 0 };
    let jump = false;
    try {
      mv = driver.inputInfo.getMovementVector();
      jump = driver.inputInfo.getButtonState(InputButton.Jump) === ButtonState.Pressed;
    } catch {
      // fine
    }
    input = { up: mv.y > 0.35, down: mv.y < -0.35, left: mv.x > 0.35, right: mv.x < -0.35 };
    if (jump && !st.lastJump) {
      st.engine.toggleCruise(fuel);
      st.hud = 5;
    }
    st.lastJump = jump;
  } else {
    st.lastJump = false;
  }

  st.engine.step(input, fuel, status);

  // Floating, gravity and landing
  if (status === "water") {
    st.vy = Math.max(-0.4, Math.min(0.25, (surface - DRAFT - loc.y) * 0.35));
  } else if (status === "land") {
    st.vy = -0.02;
  } else {
    st.vy = Math.max(-2, st.vy - GRAVITY);
  }

  const v = { x: st.engine.vx, y: st.vy, z: st.engine.vz };
  boat.clearVelocity();
  if (Math.abs(v.x) + Math.abs(v.y) + Math.abs(v.z) > 1e-5) boat.applyImpulse({ x: v.x / st.kh, y: v.y, z: v.z / st.kh });
  boat.setRotation({ x: 0, y: st.engine.yaw });
  st.lastLoc = loc;
  st.lastV = v;

  if (!driver) return;

  // Fuel, sound, wake and gauge
  if (!isCreative(driver)) {
    const used = st.engine.burn(st.moved, fuel);
    if (used > 0) {
      fuel = Math.max(0, fuel - used);
      setFuel(boat, fuel);
    }
  }
  const running = fuel > 0;
  const clip = st.engine.sound(st.moved, running);
  if (clip) {
    try {
      boat.dimension.playSound(`${NS}.engine`, { x: loc.x, y: loc.y + 0.4, z: loc.z }, clip);
    } catch {
      // fine
    }
  }
  const ratio = Math.min(1, st.moved / spec.topSpeed);
  if (running && ratio > 0.2 && status === "water") wake(boat, spec, ratio, st.engine.yaw);
  if (++st.hud >= 5) {
    st.hud = 0;
    actionBar(driver, gauge(spec, fuel, st));
  }
}

function wake(boat, spec, ratio, yaw) {
  const r = (yaw * Math.PI) / 180;
  const fx = -Math.sin(r);
  const fz = Math.cos(r);
  const l = boat.location;
  const count = 1 + Math.floor(ratio * 3);
  for (let i = 0; i < count; i++) {
    const at = { x: l.x - fx * spec.sternOffset + (Math.random() - 0.5) * 0.8, y: l.y + 0.3, z: l.z - fz * spec.sternOffset + (Math.random() - 0.5) * 0.8 };
    try {
      boat.dimension.spawnParticle("minecraft:water_wake_particle", at);
      boat.dimension.spawnParticle("minecraft:water_splash_particle", at);
    } catch {
      return;
    }
  }
  if (ratio > 0.5) {
    for (const side of [-1, 1]) {
      try {
        boat.dimension.spawnParticle("minecraft:water_splash_particle", { x: l.x + fx * 0.7 - fz * side * 0.7, y: l.y + 0.35, z: l.z + fz * 0.7 + fx * side * 0.7 });
      } catch {
        return;
      }
    }
  }
}

function gauge(spec, fuel, st) {
  if (fuel <= 0) return "§cOut of fuel! Use coal, charcoal, wood, blaze rods or lava to refuel";
  const bars = Math.min(10, Math.max(1, Math.ceil((10 * fuel) / spec.tankSize)));
  const color = bars <= 2 ? "§c" : bars <= 5 ? "§e" : "§a";
  let text = `§7Fuel ${color}${"■".repeat(bars)}§8${"■".repeat(10 - bars)}   §f${Math.round(st.moved * 20)} blocks/s`;
  if (st.engine.cruising) text += `   §bCRUISE ${Math.round(st.engine.cruiseTarget * 20)}`;
  return text;
}

// ------------------------------------------------------------------ getting off

/**
 * Over open water, put someone who got off in the water clear of the hull (on the side they face),
 * instead of on top of the long hull. On land the game's own spot is fine.
 */
function checkDismounts(boat, st, riders) {
  const now = riders.map((r) => r.id);
  for (const id of st.riders) {
    if (now.includes(id)) continue;
    const player = world.getEntity(id);
    if (player instanceof Player && player.isValid && !vehicleOf(player)) system.run(() => placeBeside(boat, player));
  }
  st.riders = now;
}

function placeBeside(boat, player) {
  if (!boat.isValid || !player.isValid) return;
  const b = boat.location;
  const p = player.location;
  if (Math.hypot(p.x - b.x, p.z - b.z) > 1.2 || waterSurface(boat.dimension, b) === undefined) return;
  const spec = SPECS[typeOf(boat)];
  const r = (boat.getRotation().y * Math.PI) / 180;
  const fx = -Math.sin(r);
  const fz = Math.cos(r);
  const look = (player.getRotation().y * Math.PI) / 180;
  let sx = -fz;
  let sz = fx;
  if (sx * -Math.sin(look) + sz * Math.cos(look) < 0) {
    sx = -sx;
    sz = -sz;
  }
  const side = 0.69 + 0.3 + 0.4;
  const end = spec.sternOffset + 0.3 + 0.4;
  for (const [ox, oz] of [[sx * side, sz * side], [-sx * side, -sz * side], [-fx * end, -fz * end], [fx * end, fz * end]]) {
    const spot = { x: b.x + ox, y: b.y, z: b.z + oz };
    if (!isSolid(boat.dimension, spot) && !isSolid(boat.dimension, { x: spot.x, y: spot.y + 1, z: spot.z })) {
      player.teleport(spot);
      return;
    }
  }
}

function restoreControls(player) {
  if (vehicleOf(player) && ENTITY_IDS.has(vehicleOf(player).typeId)) return;
  if (player.getDynamicProperty(JUMP_LOCK) === true || locked.has(player.id)) unlockJump(player);
}

world.afterEvents.playerSpawn.subscribe(({ player, initialSpawn }) => {
  if (initialSpawn) restoreControls(player);
});

world.afterEvents.playerLeave.subscribe(({ playerId }) => locked.delete(playerId));

// ------------------------------------------------------------------ items: placing and fuel

function itemFuel(stack) {
  const v = stack.getDynamicProperty(P_FUEL);
  return typeof v === "number" ? v : undefined;
}

function boatItem(type, fuel) {
  const stack = new ItemStack(`${NS}:${type}`, 1);
  stack.setDynamicProperty(P_FUEL, fuel);
  stack.setLore([`§7Fuel: ${Math.round((100 * fuel) / SPECS[type].tankSize)}%`]);
  return stack;
}

function isBoatItem(stack) {
  return !!stack && stack.typeId.startsWith(`${NS}:`) && TYPES.includes(stack.typeId.slice(NS.length + 1));
}

/** When each player last placed a boat: one click can reach us twice (as using the item and as using it on a
 * block), and in creative the item isn't used up, so without this one click could place two boats. */
const lastPlaced = new Map();

function place(player, at) {
  const last = lastPlaced.get(player.id);
  if (last !== undefined && system.currentTick - last < 5) return;
  lastPlaced.set(player.id, system.currentTick);
  const inventory = player.getComponent("minecraft:inventory")?.container;
  const slot = player.selectedSlotIndex;
  const stack = inventory?.getItem(slot);
  if (!isBoatItem(stack)) return;
  const type = stack.typeId.slice(NS.length + 1);
  let boat;
  try {
    boat = player.dimension.spawnEntity(`${NS}:${type}`, at);
  } catch {
    actionBar(player, "§cThere's no room for the boat here.");
    return;
  }
  const yaw = player.getRotation().y;
  boat.setRotation({ x: 0, y: yaw });
  setFuel(boat, itemFuel(stack) ?? SPECS[type].starterFuel);
  stateOf(boat).engine.yaw = yaw;
  if (!isCreative(player)) inventory.setItem(slot, undefined);
}

/** Using a powerboat item: on water you're aiming at, or on top of the block you click. */
world.beforeEvents.itemUse.subscribe((event) => {
  const player = event.source;
  const stack = event.itemStack;
  if (!(player instanceof Player)) return;

  // Refuelling while driving
  const boat = vehicleOf(player);
  if (boat && ENTITY_IDS.has(boat.typeId) && !player.isSneaking) {
    const burn = fuelValue(stack.typeId, stack.getTags());
    if (burn > 0) {
      event.cancel = true;
      system.run(() => refuel(player, boat, burn));
      return;
    }
  }

  if (!isBoatItem(stack)) return;
  event.cancel = true;
  system.run(() => {
    const hit = player.getBlockFromViewDirection({ maxDistance: 6, includeLiquidBlocks: true, includePassableBlocks: false });
    if (!hit) return;
    const b = hit.block;
    if (isWater(b)) place(player, { x: b.x + 0.5, y: b.y + 0.9 - DRAFT, z: b.z + 0.5 });
    else place(player, { x: b.x + 0.5, y: b.y + 1, z: b.z + 0.5 });
  });
});

world.beforeEvents.playerInteractWithBlock.subscribe((event) => {
  if (!isBoatItem(event.itemStack)) return;
  event.cancel = true;
  if (!event.isFirstEvent) return;
  const { player, block } = event;
  system.run(() => place(player, { x: block.x + 0.5, y: block.y + 1, z: block.z + 0.5 }));
});

/** Using fuel on a boat from outside (from the dock, say) fills it up too, as in Java. Sneaking skips this. */
world.beforeEvents.playerInteractWithEntity.subscribe((event) => {
  const { player, target, itemStack } = event;
  if (!itemStack || !ENTITY_IDS.has(target.typeId) || player.isSneaking) return;
  const burn = fuelValue(itemStack.typeId, itemStack.getTags());
  if (burn <= 0) return;
  event.cancel = true;
  system.run(() => refuel(player, target, burn));
});

function refuel(player, boat, burn) {
  if (!boat.isValid) return;
  const spec = SPECS[typeOf(boat)];
  const fuel = fuelOf(boat);
  if (fuel >= spec.tankSize) {
    actionBar(player, "§eThe tank is full");
    return;
  }
  setFuel(boat, fuel + burn);
  if (!isCreative(player)) {
    const inventory = player.getComponent("minecraft:inventory")?.container;
    const slot = player.selectedSlotIndex;
    const stack = inventory?.getItem(slot);
    if (stack) {
      const lava = stack.typeId === "minecraft:lava_bucket";
      if (lava) inventory.setItem(slot, new ItemStack("minecraft:bucket", 1));
      else if (stack.amount > 1) {
        stack.amount -= 1;
        inventory.setItem(slot, stack);
      } else inventory.setItem(slot, undefined);
    }
  }
  try {
    boat.dimension.playSound(burn === 20000 ? "bucket.empty_lava" : "fire.fire", boat.location, { volume: 1 });
  } catch {
    // fine
  }
  actionBar(player, `§aRefueled: ${Math.round((100 * fuelOf(boat)) / spec.tankSize)}%`);
}

// ------------------------------------------------------------------ breaking

/** Punching a boat a few times breaks it into its item (keeping the fuel); the hold's contents drop. */
world.afterEvents.entityHurt.subscribe(({ hurtEntity: boat, damageSource }) => {
  if (!ENTITY_IDS.has(boat.typeId) || !boat.isValid) return;
  try {
    boat.getComponent("minecraft:health")?.resetToMaxValue();
  } catch {
    // fine
  }
  const attacker = damageSource.damagingEntity;
  if (!(attacker instanceof Player) || ridersOf(boat).some((r) => r.id === attacker.id)) return;
  const st = stateOf(boat);
  st.damage = (tick - (st.lastHit ?? -1000) > 30 ? 0 : st.damage) + 10;
  st.lastHit = tick;
  try {
    boat.dimension.playSound("hit.wood", boat.location, { volume: 1 });
  } catch {
    // fine
  }
  if (!isCreative(attacker) && st.damage < BREAK_DAMAGE) return;
  breakBoat(boat, !isCreative(attacker));
});

function breakBoat(boat, dropItem) {
  const loc = boat.location;
  const dim = boat.dimension;
  const hold = boat.getComponent("minecraft:inventory")?.container;
  if (hold) {
    for (let i = 0; i < hold.size; i++) {
      const stack = hold.getItem(i);
      if (stack) dim.spawnItem(stack, loc);
    }
    hold.clearAll();
  }
  if (dropItem) dim.spawnItem(boatItem(typeOf(boat), fuelOf(boat)), loc);
  live.delete(boat.id);
  boat.remove();
}
