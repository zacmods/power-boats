"""Checks that each boat fully covers vanilla's water mask (x -14..14, z -8..8, y -3..0).
Any uncovered spot shows as a see-through hole in the water around or inside the boat."""
import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from boats import BOATS

def covered(boxes, x, z):
    # top-down: something solid over this cell that reaches down to the waterline (y 0) or deeper
    for b in boxes:
        (bx, by, bz), (w, h, d) = b["pos"], b["size"]
        if bx <= x < bx + w and bz <= z < bz + d and by + h >= 0:
            return True
    return False

ok = True
for name, boxes in BOATS.items():
    holes = [(x, z) for x in range(-14, 14) for z in range(-8, 8) if not covered(boxes, x + 0.5, z + 0.5)]
    print(f"{name}: {len(holes)} uncovered cells")
    if holes:
        ok = False
        for z in range(7, -9, -1):
            print("   " + "".join("#" if (x, z) in holes else "." for x in range(-14, 14)))
sys.exit(0 if ok else 1)
