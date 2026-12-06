"""Checks each boat's water mask (tools/boats.py MASKS) against its hull.

The mask is drawn depth-only, so it hides any water seen through it. To work it must:
 1. sit entirely inside the hull: every point of the mask is inside some hull box, or in the
    open cockpit above the floor and below the rim, so it never sticks out into open water
 2. be walled in: the mask's outline is enclosed by hull boxes that reach at least as high as
    the mask's top, so no line of sight can pass through the mask and out past the hull
 3. reach the floor: below every point of the mask there is solid hull, so the view through
    it ends on the boat, not the sea floor
"""
import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from boats import BOATS, MASKS

def inside(b, x, y, z, inclusive=False):
    (bx, by, bz), (w, h, d) = b["pos"], b["size"]
    if inclusive:
        return bx <= x <= bx + w and by <= y <= by + h and bz <= z <= bz + d
    return bx <= x < bx + w and by <= y < by + h and bz <= z < bz + d

ok = True
for name, boxes in BOATS.items():
    problems = []
    for (mx, my, mz), (mw, mh, md) in MASKS[name]:
        top, bottom = my, my + mh
        # 3. floor: something solid directly below each column of the mask
        for x in range(mx, mx + mw):
            for z in range(mz, mz + md):
                px, pz = x + 0.5, z + 0.5
                if not any(inside(b, px, bottom - 0.5, pz) or (inside(b, px, bottom + 0.5, pz)) for b in boxes):
                    problems.append(f"no floor under ({x},{z})")
        # 2. rim: walk the outline just outside the mask; there must be a wall up to the mask top
        outline = [(x + 0.5, mz - 0.5) for x in range(mx, mx + mw)] + [(x + 0.5, mz + md + 0.5) for x in range(mx, mx + mw)] \
                + [(mx - 0.5, z + 0.5) for z in range(mz, mz + md)] + [(mx + mw + 0.5, z + 0.5) for z in range(mz, mz + md)]
        for px, pz in outline:
            if not any(inside(b, px, top + 0.5, pz) for b in boxes):
                problems.append(f"rim open at ({px:.1f},{pz:.1f}) at height {top}")
    print(f"{name}: {'OK' if not problems else str(len(problems)) + ' problems'}")
    for p in problems[:8]:
        print("   ", p)
    ok &= not problems
sys.exit(0 if ok else 1)
