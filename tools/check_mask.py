"""Checks each boat against vanilla's water mask: an invisible box (x -14..14, y -3..0,
z -8..8, model units) drawn with every boat that hides water seen through it.

Two rules keep it from cutting see-through holes in the water:
 1. floor: every spot under the mask has something solid reaching down to the waterline (y 0)
 2. rim:   the mask's outline is walled from its top (y -3) to the waterline all the way round,
           so no line of sight can pass through the mask and out past the hull
"""
import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from boats import BOATS

def floor_ok(boxes, x, z):
    return any(b["pos"][0] <= x < b["pos"][0] + b["size"][0] and b["pos"][2] <= z < b["pos"][2] + b["size"][2]
               and b["pos"][1] + b["size"][1] >= 0 for b in boxes)

def rim_ok(boxes, x, z):
    # (x, z) is a point on the mask's outline; it must lie inside (or on the face of) a wall
    # that spans the whole mask height
    return any(b["pos"][0] <= x <= b["pos"][0] + b["size"][0] and b["pos"][2] <= z <= b["pos"][2] + b["size"][2]
               and b["pos"][1] <= -3 and b["pos"][1] + b["size"][1] >= 0 for b in boxes)

ok = True
for name, boxes in BOATS.items():
    holes = [(x, z) for x in range(-14, 14) for z in range(-8, 8) if not floor_ok(boxes, x + 0.5, z + 0.5)]
    rim = [(x + 0.5, z) for x in range(-14, 14) for z in (-8, 8)] + [(x, z + 0.5) for x in (-14, 14) for z in range(-8, 8)]
    gaps = [p for p in rim if not rim_ok(boxes, *p)]
    print(f"{name}: {len(holes)} floor holes, {len(gaps)} rim gaps")
    if holes or gaps:
        ok = False
        if gaps:
            print("   rim gaps at:", sorted(set((round(x), round(z)) for x, z in gaps))[:12], "...")
sys.exit(0 if ok else 1)
