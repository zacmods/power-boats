"""Generates the Powerboats Bedrock add-on (behavior pack + resource pack) from this Java project.

Usage: python3 build_packs.py <java_project_dir> <output_dir>
Needs Pillow and numpy (tools/gen.py's own requirements).

- Models come from tools/boats.py through tools/gen.py's own UV packing, so they match the Java models and
  the existing entity textures box for box. Conversion (as Blockbench converts Java entity models): a Java box
  (x, y, z, w, h, d) becomes the Bedrock cube origin [x, 6 - y - h, z], same size and UV, all in one bone
  turned [0, 90, 0] like the Java boat renderer; 6 because that renderer lifts the model 0.375 blocks.
- Textures, item icons, recipes, names and the engine sound are taken from the Java resources.
"""
import importlib.util
import json
import os
import shutil
import sys
import zipfile

JAVA = os.path.abspath(sys.argv[1])
OUT = sys.argv[2]
HERE = os.path.dirname(os.path.abspath(__file__))
NS = "powerboats"
RES = f"{JAVA}/src/main/resources"
ASSETS = f"{RES}/assets/{NS}"

BP = f"{OUT}/Powerboats BP"
RP = f"{OUT}/Powerboats RP"

VERSION = [1, 0, 2]  # bump on every build sent out for testing, or Minecraft may keep the old copy
MIN_ENGINE = [1, 26, 60]
# Keep these UUIDs the same in every release, or worlds lose the packs.
BP_UUID = "5130bb8f-7e8e-4cd0-832c-e4d441e829ee"
BP_DATA_UUID = "b31afb2a-a217-4fcf-a982-c81c45bbd3bf"
BP_SCRIPT_UUID = "155f4a94-3f0a-4fb4-a1c9-cc3b361f2a12"
RP_UUID = "c5b203af-9eec-455e-b4fe-4bc533fb84c8"
RP_DATA_UUID = "0b368b5c-5163-4ff0-96b9-435261ab6ef1"
SERVER_API = "2.11.0"

TYPES = ["runabout", "hydroplane", "jet_ski", "cargo_motorboat"]
CARGO_SLOTS = 27  # Bedrock's boat-chest screen shows at most 27 (Java has 54), so the recipe takes one chest
# Bedrock-only recipe changes: the cargo boat holds one chest's worth, so it costs one chest (plank in the other's place).
PATTERN_OVERRIDES = {"cargo_motorboat": ["PCP", "IFI", "PBP"]}
# Where riders sit (blocks): x across, y up from the hull bottom, z forward. The driver is the first seat.
SEATS = {
    # In front of each seat back, on the cockpit floor (3-4 pixels up); the jet ski rider is on the saddle.
    "runabout": [[0, 0.19, 0.19], [0, 0.19, -0.5]],
    "hydroplane": [[0, 0.25, 0.15]],
    "jet_ski": [[0, 0.44, -0.12]],
    "cargo_motorboat": [[0, 0.19, 0.15]],
}


def w(path, obj):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path, "w") as f:
        json.dump(obj, f, indent=2)
        f.write("\n")


for d in (BP, RP):
    shutil.rmtree(d, ignore_errors=True)

# ---------------------------------------------------------------- models, from tools/gen.py
sys.path.insert(0, f"{JAVA}/tools")
spec = importlib.util.spec_from_file_location("gen", f"{JAVA}/tools/gen.py")
gen = importlib.util.module_from_spec(spec)
saved_argv = sys.argv
sys.argv = ["gen.py", "/nonexistent"]  # gen.py reads an output dir at import; it isn't used here
spec.loader.exec_module(gen)
sys.argv = saved_argv

for t in TYPES:
    boxes = gen.BOATS[t]
    uvs = gen.pack(boxes)
    cubes = []
    for b in boxes:
        (x, y, z), (bw, bh, bd) = b["pos"], b["size"]
        cubes.append({"origin": [x, 6 - y - bh, z], "size": [bw, bh, bd], "uv": list(uvs[b["name"]])})
    w(f"{RP}/models/entity/{t}.geo.json", {
        "format_version": "1.16.0",
        "minecraft:geometry": [{
            "description": {"identifier": f"geometry.{NS}.{t}", "texture_width": gen.TEX_W, "texture_height": gen.TEX_H,
                            "visible_bounds_width": 4, "visible_bounds_height": 2, "visible_bounds_offset": [0, 0.5, 0]},
            "bones": [{"name": "boat", "pivot": [0, 6, 0], "rotation": [0, 90, 0], "cubes": cubes}],
        }],
    })

# ---------------------------------------------------------------- names
lang = json.load(open(f"{ASSETS}/lang/en_us.json"))
lines = ["## Powerboats"]
for t in TYPES:
    lines.append(f"item.{NS}.{t}.name={lang[f'item.{NS}.{t}']}")
    lines.append(f"entity.{NS}:{t}.name={lang[f'entity.{NS}.{t}']}")
os.makedirs(f"{RP}/texts", exist_ok=True)
with open(f"{RP}/texts/en_US.lang", "w") as f:
    f.write("\n".join(lines) + "\n")
w(f"{RP}/texts/languages.json", ["en_US"])

# ---------------------------------------------------------------- behavior pack: entities and items
for t in TYPES:
    seats = SEATS[t]
    components = {
        "minecraft:type_family": {"family": ["powerboat", "boat", "inanimate"]},
        "minecraft:collision_box": {"width": 1.375, "height": 0.5625},
        "minecraft:physics": {"has_gravity": False, "has_collision": True},
        "minecraft:is_collidable": {},
        "minecraft:pushable_by_block": {},  # pistons; nothing else shoves it (the script steers)
        "minecraft:knockback_resistance": {"value": 1.0},
        "minecraft:health": {"value": 1000, "max": 1000},
        "minecraft:breathable": {"breathes_air": True, "breathes_water": True, "generates_bubbles": False},
        "minecraft:persistent": {},
        "minecraft:damage_sensor": {"triggers": [
            {"cause": c, "deals_damage": "no"} for c in
            ("fall", "suffocation", "drowning", "fly_into_wall", "contact", "freezing", "starve", "fire", "fire_tick", "lava",
             "projectile", "entity_explosion", "block_explosion", "magic", "wither")]},
        "minecraft:rideable": {
            "seat_count": len(seats),
            "family_types": ["player"],
            "interact_text": "action.interact.ride.boat",
            "pull_in_entities": False,
            "crouching_skip_interact": True,
            # As vanilla: entries whose rider-count range fits are handed out in order, so the driver keeps seat 1.
            "seats": [{"position": p, "min_rider_count": 0 if i == 0 else len(seats), "max_rider_count": len(seats),
                       "lock_rider_rotation": 90} for i, p in enumerate(seats)],
        },
        "minecraft:conditional_bandwidth_optimization": {"default_values": {
            "max_optimized_distance": 0.0, "max_dropped_ticks": 0, "use_motion_prediction_hints": True}},
    }
    if t == "cargo_motorboat":
        components["minecraft:inventory"] = {"container_type": "chest_boat", "inventory_size": CARGO_SLOTS,
                                             "can_be_siphoned_from": True}
    w(f"{BP}/entities/{t}.json", {
        "format_version": "1.21.100",
        "minecraft:entity": {
            "description": {"identifier": f"{NS}:{t}", "is_spawnable": False, "is_summonable": True},
            "components": components,
        },
    })
    w(f"{BP}/items/{t}.json", {
        "format_version": "1.21.100",
        "minecraft:item": {
            "description": {"identifier": f"{NS}:{t}", "menu_category": {"category": "equipment"}},
            "components": {
                "minecraft:icon": {"textures": {"default": f"{NS}_{t}"}},
                "minecraft:display_name": {"value": f"item.{NS}.{t}.name"},
                "minecraft:max_stack_size": 1,
                "minecraft:tags": {"tags": [f"{NS}:powerboat"]},
            },
        },
    })

# ---------------------------------------------------------------- recipes, converted from Java
for t in TYPES:
    java = json.load(open(f"{RES}/data/{NS}/recipe/{t}.json"))
    key = {}
    for k, v in java["key"].items():
        key[k] = {"tag": v[1:]} if v.startswith("#") else {"item": v}
    w(f"{BP}/recipes/{t}.json", {
        "format_version": "1.20.10",
        "minecraft:recipe_shaped": {
            "description": {"identifier": f"{NS}:{t}"},
            "tags": ["crafting_table"],
            "pattern": PATTERN_OVERRIDES.get(t, java["pattern"]),
            "key": key,
            "unlock": [{"item": "minecraft:furnace"}, {"item": "minecraft:iron_ingot"}],
            "result": {"item": f"{NS}:{t}"},
        },
    })

os.makedirs(f"{BP}/scripts", exist_ok=True)
for name in ("main.js", "engine.js"):
    shutil.copy(f"{HERE}/scripts/{name}", f"{BP}/scripts/{name}")
shutil.copy(f"{ASSETS}/icon.png", f"{BP}/pack_icon.png")
w(f"{BP}/manifest.json", {
    "format_version": 2,
    "header": {"name": "Powerboats", "description": "Fuel-powered boats with cruise control. By ZacMods.",
               "uuid": BP_UUID, "version": VERSION, "min_engine_version": MIN_ENGINE},
    "modules": [
        {"type": "data", "uuid": BP_DATA_UUID, "version": VERSION},
        {"type": "script", "language": "javascript", "uuid": BP_SCRIPT_UUID, "version": VERSION, "entry": "scripts/main.js"}],
    "dependencies": [{"uuid": RP_UUID, "version": VERSION}, {"module_name": "@minecraft/server", "version": SERVER_API}],
    "metadata": {"authors": ["ZacMods"], "license": "MIT"}})

# ---------------------------------------------------------------- resource pack
for t in TYPES:
    w(f"{RP}/entity/{t}.entity.json", {
        "format_version": "1.10.0",
        "minecraft:client_entity": {
            "description": {
                "identifier": f"{NS}:{t}",
                "materials": {"default": "entity_alphatest"},
                "textures": {"default": f"textures/entity/{NS}/{t}"},
                "geometry": {"default": f"geometry.{NS}.{t}"},
                "render_controllers": [f"controller.render.{NS}.boat"],
            },
        },
    })
w(f"{RP}/render_controllers/{NS}.render_controllers.json", {
    "format_version": "1.8.0",
    "render_controllers": {f"controller.render.{NS}.boat": {
        "geometry": "Geometry.default", "materials": [{"*": "Material.default"}], "textures": ["Texture.default"]}},
})
os.makedirs(f"{RP}/textures/entity/{NS}", exist_ok=True)
os.makedirs(f"{RP}/textures/items", exist_ok=True)
items = {}
for t in TYPES:
    shutil.copy(f"{ASSETS}/textures/entity/boat/{t}.png", f"{RP}/textures/entity/{NS}/{t}.png")
    shutil.copy(f"{ASSETS}/textures/item/{t}.png", f"{RP}/textures/items/{NS}_{t}.png")
    items[f"{NS}_{t}"] = {"textures": f"textures/items/{NS}_{t}"}
w(f"{RP}/textures/item_texture.json", {"resource_pack_name": NS, "texture_name": "atlas.items", "texture_data": items})
os.makedirs(f"{RP}/sounds/{NS}", exist_ok=True)
shutil.copy(f"{ASSETS}/sounds/engine.ogg", f"{RP}/sounds/{NS}/engine.ogg")
w(f"{RP}/sounds/sound_definitions.json", {
    "format_version": "1.20.20",
    "sound_definitions": {f"{NS}.engine": {"category": "neutral", "max_distance": 24.0,
                                            "sounds": [{"name": f"sounds/{NS}/engine", "volume": 1.0}]}},
})
shutil.copy(f"{ASSETS}/icon.png", f"{RP}/pack_icon.png")
w(f"{RP}/manifest.json", {
    "format_version": 2,
    "header": {"name": "Powerboats (Resources)", "description": "Boat models, textures and engine sound for Powerboats. By ZacMods.",
               "uuid": RP_UUID, "version": VERSION, "min_engine_version": MIN_ENGINE},
    "modules": [{"type": "resources", "uuid": RP_DATA_UUID, "version": VERSION}],
    "dependencies": [{"uuid": BP_UUID, "version": VERSION}],
    "metadata": {"authors": ["ZacMods"], "license": "MIT"}})

# ---------------------------------------------------------------- .mcaddon
addon = f"{OUT}/Powerboats.mcaddon"
with zipfile.ZipFile(addon, "w", zipfile.ZIP_DEFLATED) as z:
    for pack in (BP, RP):
        for root, _, names in os.walk(pack):
            for n in sorted(names):
                full = os.path.join(root, n)
                z.write(full, os.path.relpath(full, OUT))
print(f"built {addon}")
