// Powerboats (Bedrock) checks: node bedrock/tests/test.mjs (run bedrock/build_packs.py first for part 2)
//  1. The handling (scripts/engine.js) gives the Java version's numbers.
//  2. The built packs are consistent (models, textures, items, recipes, names, sound).
//  3. The script, against a mock of the game: place, drive, cruise, refuel, break, cargo hold.
import assert from "node:assert/strict";
import { existsSync, readFileSync, readdirSync, mkdtempSync, writeFileSync, rmSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { SPECS, BoatEngine, fuelValue, CRUISE_STEP } from "../scripts/engine.js";

const here = fileURLToPath(new URL(".", import.meta.url));
const repo = join(here, "..", "..");
let passed = 0;
async function test(name, fn) {
  await fn();
  passed++;
  console.log(`ok - ${name}`);
}
const W = { up: true, down: false, left: false, right: false };
const NONE = { up: false, down: false, left: false, right: false };

// ------------------------------------------------------------------ 1. handling

await test("full throttle on water settles at each boat's Java top speed", () => {
  for (const [name, spec] of Object.entries(SPECS)) {
    const e = new BoatEngine(spec);
    for (let i = 0; i < 600; i++) e.step(W, 1000, "water");
    assert.ok(Math.abs(e.forwardSpeed() - spec.topSpeed) < 1e-6, `${name}: ${e.forwardSpeed()}`);
  }
});

await test("out of fuel it paddles like a vanilla boat (0.4 blocks/tick)", () => {
  const e = new BoatEngine(SPECS.runabout);
  for (let i = 0; i < 600; i++) e.step(W, 0, "water");
  assert.ok(Math.abs(e.forwardSpeed() - 0.4) < 1e-6);
});

await test("on land the engine is off and a driven boat crawls", () => {
  const e = new BoatEngine(SPECS.hydroplane);
  for (let i = 0; i < 200; i++) e.step(W, 1000, "land");
  assert.ok(e.forwardSpeed() < 0.06);
});

await test("turning: the jet ski turns tighter than the runabout, the hydroplane wider", () => {
  const turned = (spec) => {
    const e = new BoatEngine(spec);
    for (let i = 0; i < 40; i++) e.step({ ...W, left: true }, 1000, "water");
    return Math.abs(e.yaw);
  };
  assert.ok(turned(SPECS.jet_ski) > turned(SPECS.runabout));
  assert.ok(turned(SPECS.runabout) > turned(SPECS.hydroplane));
});

await test("sideways drift: with a driver, grippy hulls shed it faster; without one, all the same", () => {
  const drift = (spec, keys) => {
    const e = new BoatEngine(spec);
    e.vx = 0.8; // sideways for a boat facing +Z
    e.step(keys, 1000, "water");
    return Math.abs(e.vx);
  };
  assert.equal(drift(SPECS.jet_ski, undefined), drift(SPECS.hydroplane, undefined));
  assert.ok(drift(SPECS.jet_ski, NONE) < drift(SPECS.hydroplane, NONE));
});

await test("cruise control holds the set speed hands-off, and W/S taps change it by 1 block/s", () => {
  const e = new BoatEngine(SPECS.runabout);
  for (let i = 0; i < 12; i++) e.step(W, 1000, "water");
  e.toggleCruise(1000);
  const set = e.cruiseTarget;
  assert.ok(set < SPECS.runabout.topSpeed - CRUISE_STEP, `set ${set}`);
  assert.equal(Math.round(set / CRUISE_STEP) * CRUISE_STEP, set);
  for (let i = 0; i < 400; i++) e.step(NONE, 1000, "water");
  assert.ok(Math.abs(e.forwardSpeed() - set) < 0.01, `${e.forwardSpeed()} vs ${set}`);
  e.step(W, 1000, "water");
  e.step(NONE, 1000, "water");
  assert.ok(Math.abs(e.cruiseTarget - (set + CRUISE_STEP)) < 1e-9);
  e.toggleCruise(1000);
  assert.equal(e.cruising, false);
});

await test("fuel burns at the Java rate (full speed: fuelUse per tick)", () => {
  const e = new BoatEngine(SPECS.hydroplane);
  let used = 0;
  for (let i = 0; i < 100; i++) used += e.burn(SPECS.hydroplane.topSpeed, 1000);
  assert.equal(used, 150); // 1.5 per tick
  assert.equal(e.burn(0.01, 1000), 0, "standing still burns nothing");
});

await test("fuel values match the furnace (and the Java version)", () => {
  assert.equal(fuelValue("minecraft:lava_bucket"), 20000);
  assert.equal(fuelValue("minecraft:coal"), 1600);
  assert.equal(fuelValue("minecraft:oak_log", ["minecraft:logs"]), 300);
  assert.equal(fuelValue("minecraft:crimson_planks", ["minecraft:planks"]), 0);
  assert.equal(fuelValue("minecraft:stick"), 200);
  assert.equal(fuelValue("minecraft:stone_slab"), 0);
});

// ------------------------------------------------------------------ 2. the built packs

const out = mkdtempSync(join(tmpdir(), "powerboats-"));
execFileSync("python3", [join(repo, "bedrock/build_packs.py"), repo, out], { stdio: "ignore" });
const BP = join(out, "Powerboats BP");
const RP = join(out, "Powerboats RP");
const json = (p) => JSON.parse(readFileSync(p, "utf8"));

await test("the packs build, and every model, texture, item, recipe and name lines up", () => {
  const lang = readFileSync(join(RP, "texts/en_US.lang"), "utf8");
  const itemTex = json(join(RP, "textures/item_texture.json")).texture_data;
  for (const t of Object.keys(SPECS)) {
    const client = json(join(RP, `entity/${t}.entity.json`))["minecraft:client_entity"].description;
    const geo = json(join(RP, `models/entity/${t}.geo.json`))["minecraft:geometry"][0];
    assert.equal(geo.description.identifier, client.geometry.default);
    assert.ok(existsSync(join(RP, `${client.textures.default}.png`)));
    assert.deepEqual(geo.bones[0].rotation, [0, 90, 0]);
    const bottoms = geo.bones[0].cubes.map((c) => c.origin[1]);
    assert.ok(bottoms.includes(0), `${t}: the hull bottom sits at the entity's feet`);
    assert.ok(Math.min(...bottoms) >= -1, `${t}: only the runabout's motor leg dips below, by 1 pixel`);
    const item = json(join(BP, `items/${t}.json`))["minecraft:item"].components;
    assert.ok(itemTex[item["minecraft:icon"].textures.default]);
    assert.ok(lang.includes(`${item["minecraft:display_name"].value}=`));
    assert.ok(lang.includes(`entity.powerboats:${t}.name=`));
    const seats = json(join(BP, `entities/${t}.json`))["minecraft:entity"].components["minecraft:rideable"].seat_count;
    assert.equal(seats, SPECS[t].seats);
    assert.equal(json(join(BP, `recipes/${t}.json`))["minecraft:recipe_shaped"].result.item, `powerboats:${t}`);
  }
  const hold = json(join(BP, "entities/cargo_motorboat.json"))["minecraft:entity"].components["minecraft:inventory"];
  assert.equal(hold.inventory_size, 27, "Bedrock's boat-chest screen shows 27");
  const cargo = json(join(BP, "recipes/cargo_motorboat.json"))["minecraft:recipe_shaped"];
  assert.deepEqual(cargo.pattern, ["PCP", "IFI", "PBP"], "one chest for one chest's worth");
  assert.deepEqual(cargo.key.C, { item: "minecraft:chest" });
  assert.ok(existsSync(join(RP, "sounds/powerboats/engine.ogg")));
});

await test("the Bedrock models use the Java models' boxes and UVs exactly", () => {
  const java = readFileSync(join(repo, "src/client/java/com/zacmods/powerboats/client/BoatModels.java"), "utf8");
  let count = 0;
  for (const t of Object.keys(SPECS)) {
    for (const c of json(join(RP, `models/entity/${t}.geo.json`))["minecraft:geometry"][0].bones[0].cubes) {
      const [w, h, d] = c.size;
      const [x, , z] = c.origin;
      const y = 6 - c.origin[1] - h;
      assert.ok(java.includes(`texOffs(${c.uv[0]}, ${c.uv[1]}).addBox(${x}.0F, ${y}.0F, ${z}.0F, ${w}.0F, ${h}.0F, ${d}.0F)`), `${t}: ${JSON.stringify(c)}`);
      count++;
    }
  }
  assert.equal(count, 57);
});

// ------------------------------------------------------------------ 3. the script

const mock = await import(new URL("./mock-server.js", import.meta.url).href);
for (const f of ["main.js", "engine.js"]) {
  writeFileSync(join(out, f), readFileSync(join(BP, "scripts", f), "utf8").replace('"@minecraft/server"', JSON.stringify(new URL("./mock-server.js", import.meta.url).href)));
}
await import(join(out, "main.js"));
const zac = new mock.Player("Zac");
mock.players.push(zac);

await test("placing a boat on water: it floats at the waterline with a quarter tank", () => {
  zac.inventory.setItem(0, new mock.ItemStack("powerboats:runabout"));
  mock.world.beforeEvents.itemUse.fire({ source: zac, itemStack: zac.inventory.getItem(0), cancel: false });
  mock.step(40);
  const [boat] = mock.boats();
  assert.equal(boat.typeId, "powerboats:runabout");
  assert.equal(zac.inventory.getItem(0), undefined, "the item is used");
  assert.equal(boat.getDynamicProperty("powerboats:fuel"), 4000);
  assert.ok(Math.abs(boat.location.y - (mock.WATER_TOP + 0.9 - 0.15)) < 0.02, `y ${boat.location.y}`);
});

await test("driving: W builds speed toward 20 blocks/s, burns fuel, plays the engine and shows the gauge", () => {
  const [boat] = mock.boats();
  zac.ride(boat);
  zac.keys.mv = { x: 0, y: 1 };
  const start = { ...boat.location };
  mock.step(200);
  assert.equal(zac.permissions[mock.InputPermissionCategory.Jump], false, "Jump is switched off while riding");
  const speed = Math.hypot(boat.velocity.x, boat.velocity.z);
  assert.ok(Math.abs(speed - 1.0) < 0.02, `speed ${speed}`);
  assert.ok(boat.location.z - start.z > 100, "went forward (yaw 0 = +Z)");
  assert.ok(boat.getDynamicProperty("powerboats:fuel") < 4000);
  assert.ok(mock.sounds.some((s) => s.id === "powerboats.engine"));
  assert.ok(mock.particles.includes("minecraft:water_wake_particle"));
  assert.match(zac.actionBar.at(-1), /Fuel .*■.*20 blocks\/s/);
});

await test("Jump switches cruise control on; it holds speed with hands off", () => {
  const [boat] = mock.boats();
  zac.keys.jump = true;
  mock.step(1);
  zac.keys.jump = false;
  zac.keys.mv = { x: 0, y: 0 };
  mock.step(100);
  assert.match(zac.actionBar.at(-1), /CRUISE 20/);
  assert.ok(Math.abs(Math.hypot(boat.velocity.x, boat.velocity.z) - 1.0) < 0.02);
  zac.keys.jump = true;
  mock.step(1);
  zac.keys.jump = false;
  mock.step(10);
  assert.ok(!zac.actionBar.at(-1).includes("CRUISE"));
});

await test("refuelling while driving: coal adds fuel and is used up; lava leaves the bucket", () => {
  const [boat] = mock.boats();
  const before = boat.getDynamicProperty("powerboats:fuel");
  zac.inventory.setItem(0, new mock.ItemStack("minecraft:coal", 3));
  mock.world.beforeEvents.itemUse.fire({ source: zac, itemStack: zac.inventory.getItem(0), cancel: false });
  mock.flush();
  assert.equal(boat.getDynamicProperty("powerboats:fuel"), before + 1600);
  assert.equal(zac.inventory.getItem(0).amount, 2);
  assert.match(zac.actionBar.at(-1), /Refueled: \d+%/);
  zac.inventory.setItem(0, new mock.ItemStack("minecraft:lava_bucket"));
  mock.world.beforeEvents.itemUse.fire({ source: zac, itemStack: zac.inventory.getItem(0), cancel: false });
  mock.flush();
  assert.equal(boat.getDynamicProperty("powerboats:fuel"), 16000, "capped at the tank size");
  assert.equal(zac.inventory.getItem(0).typeId, "minecraft:bucket");
});

await test("getting off over water puts you in the water beside the hull, and Jump comes back", () => {
  const [boat] = mock.boats();
  zac.keys.mv = { x: 0, y: 0 };
  mock.step(80);
  zac.getOff();
  zac.location = { ...boat.location };
  mock.step(2);
  assert.ok(Math.hypot(zac.location.x - boat.location.x, zac.location.z - boat.location.z) > 1, "moved clear of the hull");
  assert.equal(zac.permissions[mock.InputPermissionCategory.Jump], true);
});

await test("using fuel on the boat from outside refuels it too (but not while sneaking)", () => {
  const [boat] = mock.boats();
  boat.setDynamicProperty("powerboats:fuel", 1000);
  const ev = { player: zac, target: boat, itemStack: new mock.ItemStack("minecraft:blaze_rod", 2), cancel: false };
  zac.inventory.setItem(0, ev.itemStack);
  zac.isSneaking = true;
  mock.world.beforeEvents.playerInteractWithEntity.fire(ev);
  mock.flush();
  assert.equal(ev.cancel, false);
  zac.isSneaking = false;
  mock.world.beforeEvents.playerInteractWithEntity.fire(ev);
  mock.flush();
  assert.equal(ev.cancel, true);
  assert.equal(boat.getDynamicProperty("powerboats:fuel"), 3400);
  assert.equal(zac.inventory.getItem(0).amount, 1);
});

await test("three punches break it into its item, which keeps the fuel", () => {
  const [boat] = mock.boats();
  const fuel = boat.getDynamicProperty("powerboats:fuel");
  for (let i = 0; i < 3; i++) {
    mock.world.afterEvents.entityHurt.fire({ hurtEntity: boat, damageSource: { damagingEntity: zac } });
    mock.step(2);
  }
  assert.equal(boat.isValid, false);
  const item = mock.dropped.at(-1);
  assert.equal(item.typeId, "powerboats:runabout");
  assert.equal(item.getDynamicProperty("powerboats:fuel"), fuel);
  assert.match(item.lore[0], /Fuel: \d+%/);
  // placing that item again gives the boat its fuel back
  zac.inventory.setItem(0, item);
  mock.world.beforeEvents.itemUse.fire({ source: zac, itemStack: item, cancel: false });
  mock.step(1);
  assert.equal(mock.boats()[0].getDynamicProperty("powerboats:fuel"), fuel);
});

await test("breaking the cargo boat drops everything in its 27-slot hold", () => {
  mock.step(10); // (one boat per click: let the last test's placement pass)
  zac.inventory.setItem(0, new mock.ItemStack("powerboats:cargo_motorboat"));
  mock.world.beforeEvents.itemUse.fire({ source: zac, itemStack: zac.inventory.getItem(0), cancel: false });
  mock.step(1);
  const cargo = mock.boats().find((b) => b.typeId === "powerboats:cargo_motorboat");
  cargo.hold.setItem(0, new mock.ItemStack("minecraft:diamond", 5));
  cargo.hold.setItem(26, new mock.ItemStack("minecraft:wheat", 64));
  zac.mode = mock.GameMode.Creative;
  const before = mock.dropped.length;
  mock.world.afterEvents.entityHurt.fire({ hurtEntity: cargo, damageSource: { damagingEntity: zac } });
  assert.equal(cargo.isValid, false, "one hit in creative");
  const drops = mock.dropped.slice(before).map((s) => s.typeId);
  assert.deepEqual(drops, ["minecraft:diamond", "minecraft:wheat"], "creative: contents drop, the boat item doesn't");
});

await test("in creative, one click places one boat (the game reports it as two uses)", () => {
  zac.mode = mock.GameMode.Creative;
  mock.step(10);
  const before = mock.boats().length;
  const stack = new mock.ItemStack("powerboats:jet_ski");
  zac.inventory.setItem(0, stack);
  zac.selectedSlotIndex = 0;
  mock.world.beforeEvents.itemUse.fire({ source: zac, itemStack: stack, cancel: false });
  mock.world.beforeEvents.playerInteractWithBlock.fire({ player: zac, itemStack: stack, block: { x: 0, y: 62, z: 3 }, isFirstEvent: true, cancel: false });
  mock.step(2);
  assert.equal(mock.boats().length, before + 1);
  assert.equal(zac.inventory.getItem(0)?.typeId, "powerboats:jet_ski", "creative keeps the item");
  mock.step(10);
  mock.world.beforeEvents.itemUse.fire({ source: zac, itemStack: stack, cancel: false });
  mock.step(2);
  assert.equal(mock.boats().length, before + 2, "a second click later places a second one");
  zac.mode = mock.GameMode.Survival;
});

rmSync(out, { recursive: true, force: true });
console.log(`\n${passed} checks passed`);
