"""Generates boat model Java code, entity textures and preview renders."""
import random
import sys
import numpy as np
from PIL import Image, ImageDraw

HERE = __import__("os").path.dirname(__import__("os").path.abspath(__file__))
sys.path.insert(0, HERE)
from boats import BOATS, MASKS, GOLD, STEEL, BLACK  # noqa: E402

OUT = sys.argv[1] if len(sys.argv) > 1 else __import__("os").path.dirname(HERE)
TEX_W, TEX_H = 256, 128


def pack(boxes):
    """Shelf-pack each box's UV region. Returns {name: (u, v)}."""
    order = sorted(boxes, key=lambda b: -(b["size"][1] + b["size"][2]))
    x = y = shelf = 0
    out = {}
    for b in order:
        w, h, d = b["size"]
        rw, rh = 2 * (w + d), h + d
        if x + rw > TEX_W:
            x, y, shelf = 0, y + shelf, 0
        out[b["name"]] = (x, y)
        x += rw
        shelf = max(shelf, rh)
    assert y + shelf <= TEX_H, f"texture overflow {y + shelf}"
    return out


def shade(c, k):
    return tuple(max(0, min(255, int(v * k))) for v in c)


def paint_rect(px, x0, y0, w, h, color, pattern, rng, stripe=None, vertical=True):
    for j in range(h):
        for i in range(w):
            c = color
            if stripe and vertical and h > 0:
                f = (j + 0.5) / h
                if stripe[1] <= f <= stripe[2] or (stripe[1] == 0 and j == 0 and stripe[2] > 0):
                    c = stripe[0]
            k = 1.0 + rng.uniform(-0.035, 0.035)
            if pattern == "planks":
                if (j % 4) == 3:
                    k *= 0.78
                elif ((i + (j // 4) * 7) % 13) == 0:
                    k *= 0.86
            elif pattern == "racing" and (i // 2) % 2 == 0 and h > 2 and 0.35 < (j + 0.5) / h < 0.65:
                c = BLACK
            elif pattern == "metal":
                k *= 1.08 if j == 0 else (0.92 if j == h - 1 else 1.0)
            elif pattern == "glass":
                k = 1.0
                if (i + j) % 7 == 0:
                    c = (230, 245, 252)
            elif pattern == "cushion":
                if j % 3 == 2:
                    k *= 0.9
            elif pattern == "grip":
                if (i + j) % 2 == 0:
                    k *= 0.85
            elif pattern == "chest":
                if j == 0 or j == h - 1 or i == 0 or i == w - 1:
                    c = shade(c, 0.7)
                if abs(j - h * 0.35) < 0.6:
                    c = STEEL
            px[x0 + i, y0 + j] = shade(c, k) + (255,)


def paint_box(px, b, u, v, rng):
    w, h, d = b["size"]
    st = b["style"]
    tp = st["top_pattern"]
    # top (rendered "DOWN" face, visible as the top), bottom
    paint_rect(px, u + d, v, w, d, st["top"], tp, rng, vertical=False)
    paint_rect(px, u + d + w, v, w, d, st["bottom"], "noise", rng, vertical=False)
    # end faces (west = stern side, east = bow side) and long sides
    paint_rect(px, u, v + d, d, h, st["end"], st["pattern"], rng, st["stripe"])
    paint_rect(px, u + d, v + d, w, h, st["side"], st["pattern"], rng, st["stripe"])
    paint_rect(px, u + d + w, v + d, d, h, st["end"], st["pattern"], rng, st["stripe"])
    paint_rect(px, u + 2 * d + w, v + d, w, h, st["side"], st["pattern"], rng, st["stripe"])
    if st["pattern"] == "chest":  # gold lock on both long sides
        for x0 in (u + d + w // 2, u + 2 * d + w + w // 2):
            for dj in range(2):
                px[x0, v + d + int(h * 0.35) + dj] = GOLD + (255,)


def make_texture(name, boxes, uvs):
    img = Image.new("RGBA", (TEX_W, TEX_H), (0, 0, 0, 0))
    px = img.load()
    rng = random.Random(name)
    for b in boxes:
        u, v = uvs[b["name"]]
        paint_box(px, b, u, v, rng)
    return img


def java_method(method, boxes, uvs):
    lines = [f"    public static LayerDefinition {method}() {{",
             "        MeshDefinition mesh = new MeshDefinition();",
             "        PartDefinition root = mesh.getRoot();"]
    for b in boxes:
        (x, y, z), (w, h, d) = b["pos"], b["size"]
        u, v = uvs[b["name"]]
        lines.append(f'        root.addOrReplaceChild("{b["name"]}", CubeListBuilder.create().texOffs({u}, {v})'
                     f'.addBox({x}.0F, {y}.0F, {z}.0F, {w}.0F, {h}.0F, {d}.0F), PartPose.ZERO);')
    lines.append('        // Vanilla BoatModel animates these two parts; motorboats have no paddles.')
    lines.append('        root.addOrReplaceChild("left_paddle", CubeListBuilder.create(), PartPose.ZERO);')
    lines.append('        root.addOrReplaceChild("right_paddle", CubeListBuilder.create(), PartPose.ZERO);')
    lines.append(f"        return LayerDefinition.create(mesh, {TEX_W}, {TEX_H});")
    lines.append("    }")
    return "\n".join(lines)


def java_mask_method(method, masks):
    lines = [f"    public static LayerDefinition {method}WaterMask() {{",
             "        MeshDefinition mesh = new MeshDefinition();",
             "        PartDefinition root = mesh.getRoot();",
             "        CubeListBuilder cubes = CubeListBuilder.create();"]
    for (x, y, z), (w, h, d) in masks:
        lines.append(f"        cubes.addBox({x}.0F, {y}.0F, {z}.0F, {w}.0F, {h}.0F, {d}.0F);")
    lines.append('        root.addOrReplaceChild("water_patch", cubes, PartPose.ZERO);')
    lines.append("        return LayerDefinition.create(mesh, 0, 0);")
    lines.append("    }")
    return "\n".join(lines)


def camel(s):
    p = s.split("_")
    return p[0] + "".join(x.title() for x in p[1:])


# ---- preview renderer (orthographic, painter's algorithm, textured) -------
def faces_of(b, uvs):
    (x, y, z), (w, h, d) = b["pos"], b["size"]
    u, v = uvs[b["name"]]
    X0, X1, Y0, Y1, Z0, Z1 = x, x + w, y, y + h, z, z + d
    # (corner origin, u-axis end, v-axis end, uv rect (u,v,w,h), normal)
    return [
        ((X0, Y0, Z0), (X1, Y0, Z0), (X0, Y0, Z1), (u + d, v, w, d), (0, -1, 0)),          # top
        ((X0, Y1, Z0), (X1, Y1, Z0), (X0, Y1, Z1), (u + d + w, v, w, d), (0, 1, 0)),      # bottom
        ((X0, Y0, Z1), (X0, Y0, Z0), (X0, Y1, Z1), (u, v + d, d, h), (-1, 0, 0)),         # stern end
        ((X0, Y0, Z0), (X1, Y0, Z0), (X0, Y1, Z0), (u + d, v + d, w, h), (0, 0, -1)),     # starboard
        ((X1, Y0, Z0), (X1, Y0, Z1), (X1, Y1, Z0), (u + d + w, v + d, d, h), (1, 0, 0)),  # bow end
        ((X1, Y0, Z1), (X0, Y0, Z1), (X1, Y1, Z1), (u + 2 * d + w, v + d, w, h), (0, 0, 1)),  # port
    ]


def render(boxes, uvs, tex, yaw_deg=35, pitch_deg=-28, scale=12, size=(900, 560), bg=(0, 0, 0, 0)):
    yaw, pitch = np.radians(yaw_deg), np.radians(pitch_deg)
    # world: x fwd, up = -y, z port. camera looks from starboard-front-above
    def proj(p):
        x, y, z = p[0], -p[1], p[2]
        # rotate about up axis
        xr = x * np.cos(yaw) + z * np.sin(yaw)
        zr = -x * np.sin(yaw) + z * np.cos(yaw)
        # tilt
        yr = y * np.cos(pitch) - zr * np.sin(pitch)
        depth = y * np.sin(pitch) + zr * np.cos(pitch)
        return np.array([xr, yr]), depth

    view = None
    items = []
    texarr = tex
    for b in boxes:
        for o, ue, ve, rect, n in faces_of(b, uvs):
            if rect[2] == 0 or rect[3] == 0:
                continue
            # visibility: normal facing camera (camera at -depth direction)
            nn = np.array(n, float)
            _, dn = proj(tuple(nn))
            _, d0 = proj((0, 0, 0))
            if dn - d0 >= 0:
                continue
            po, do_ = proj(o)
            pu, du = proj(ue)
            pv, dv = proj(ve)
            corners = [o, ue, tuple(np.add(np.subtract(ue, o), ve)), ve]
            depth = np.mean([proj(c)[1] for c in corners])
            items.append((depth, po, pu, pv, rect, n))
    items.sort(key=lambda t: -t[0])
    W, H = size
    img = Image.new("RGBA", size, bg)
    cx, cy = W / 2, H / 2 + 20
    light = {(0, -1, 0): 1.0, (0, 1, 0): 0.5, (-1, 0, 0): 0.72, (1, 0, 0): 0.8, (0, 0, -1): 0.86, (0, 0, 1): 0.86}
    for depth, po, pu, pv, (u, v, w, h), n in items:
        crop = texarr.crop((u, v, u + w, v + h)).convert("RGBA")
        k = light[n]
        arr = np.array(crop).astype(float)
        arr[..., :3] *= k
        crop = Image.fromarray(arr.clip(0, 255).astype("uint8"))
        P0 = np.array([cx, cy]) + po * scale * np.array([1, -1])
        PU = np.array([cx, cy]) + pu * scale * np.array([1, -1])
        PV = np.array([cx, cy]) + pv * scale * np.array([1, -1])
        A = np.column_stack([(PU - P0) / w, (PV - P0) / h])
        try:
            Ai = np.linalg.inv(A)
        except np.linalg.LinAlgError:
            continue
        # output (X,Y) -> source (s,t) = Ai @ ((X,Y) - P0)
        a, b_, c_ = Ai[0, 0], Ai[0, 1], -(Ai[0] @ P0)
        d_, e, f = Ai[1, 0], Ai[1, 1], -(Ai[1] @ P0)
        warped = crop.transform(size, Image.AFFINE, (a, b_, c_, d_, e, f), resample=Image.NEAREST)
        mask = Image.new("L", size, 0)
        poly = [tuple(P0), tuple(PU), tuple(PU + PV - P0), tuple(PV)]
        ImageDraw.Draw(mask).polygon(poly, fill=255)
        alpha = Image.fromarray(np.minimum(np.array(mask), np.array(warped)[..., 3]))
        img.paste(warped, (0, 0), alpha)
    return img


if __name__ == "__main__":
    import os
    java_methods = []
    previews = {}
    for name, boxes in BOATS.items():
        uvs = pack(boxes)
        tex = make_texture(name, boxes, uvs)
        tdir = f"{OUT}/src/main/resources/assets/powerboats/textures/entity/boat"
        os.makedirs(tdir, exist_ok=True)
        tex.save(f"{tdir}/{name}.png")
        java_methods.append(java_method(camel(name), boxes, uvs))
        java_methods.append(java_mask_method(camel(name), MASKS[name]))
        previews[name] = render(boxes, uvs, tex)
        os.makedirs(f"{OUT}/build/previews", exist_ok=True)
        previews[name].save(f"{OUT}/build/previews/{name}.png")
    jdir = f"{OUT}/src/client/java/com/zacmods/powerboats/client"
    os.makedirs(jdir, exist_ok=True)
    header = """package com.zacmods.powerboats.client;

import net.minecraft.client.model.geom.PartPose;
import net.minecraft.client.model.geom.builders.CubeListBuilder;
import net.minecraft.client.model.geom.builders.LayerDefinition;
import net.minecraft.client.model.geom.builders.MeshDefinition;
import net.minecraft.client.model.geom.builders.PartDefinition;

/**
 * Generated by tools/gen.py - box models for each powerboat, plus a water mask per boat
 * (invisible boxes filling the cockpit so water doesn't render inside it). The models use
 * the vanilla boat model class, so the part names left_paddle / right_paddle must exist.
 * Model space: +X = bow, -Y = up, +Z = port, 16 units per block.
 */
public final class BoatModels {
    private BoatModels() {
    }

"""
    with open(f"{jdir}/BoatModels.java", "w") as fh:
        fh.write(header + "\n\n".join(java_methods) + "\n}\n")
    print("ok")

