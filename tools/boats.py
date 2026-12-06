"""Boat geometry + paint definitions. Single source of truth for the Java
model layers, the entity textures and the preview renders.

Model space (same as vanilla BoatModel): units are 1/16 block,
+X = bow (forward), -Y = up, +Z = port (left). Hull bottom sits at y = 6,
the waterline is at roughly y = 0. Open cockpits must stay inside
x -14..14, z -8..8 (the vanilla water mask), everything else is decked over.
"""

# ---- palette -------------------------------------------------------------
WHITE = (238, 238, 232)
RED = (204, 38, 38)
TEAK = (158, 102, 56)
NAVY = (34, 52, 96)
CREAM = (232, 216, 172)
GLASS = (168, 214, 236)
BLACK = (38, 38, 42)
GRAY = (112, 112, 118)
STEEL = (170, 172, 178)
YELLOW = (246, 198, 36)
LIME = (118, 208, 58)
TEAL = (30, 150, 150)
OAK = (184, 146, 92)
DARK_OAK = (92, 62, 36)
CHEST = (152, 100, 44)
GOLD = (230, 190, 60)
GREEN = (66, 92, 70)


def S(top, side=None, end=None, bottom=None, stripe=None, pattern="noise", top_pattern=None):
    """Paint style for one box."""
    return dict(top=top, side=side or top, end=end or side or top, bottom=bottom or GRAY,
                stripe=stripe, pattern=pattern, top_pattern=top_pattern or pattern)


def B(name, x, y, z, w, h, d, style):
    return dict(name=name, pos=(x, y, z), size=(w, h, d), style=style)


hull_white = S(TEAK, WHITE, WHITE, stripe=(RED, 0.25, 0.45), top_pattern="planks")
RUNABOUT = [
    B("left", -18, -3, 8, 29, 9, 2, S(WHITE, WHITE, stripe=(RED, 0.22, 0.42))),
    B("right", -18, -3, -10, 29, 9, 2, S(WHITE, WHITE, stripe=(RED, 0.22, 0.42))),
    B("bottom", -14, 3, -8, 25, 3, 16, S(TEAK, WHITE, top_pattern="planks")),
    B("back", -18, -3, -8, 4, 9, 16, S(TEAK, WHITE, top_pattern="planks")),
    B("transom", -19, -3, -10, 1, 9, 20, S(WHITE, WHITE, WHITE, stripe=(RED, 0.22, 0.42))),
    B("front", 11, -4, -10, 5, 10, 20, S(TEAK, WHITE, stripe=(RED, 0.3, 0.48), top_pattern="planks")),
    B("bow2", 16, -4, -8, 5, 9, 16, S(TEAK, WHITE, stripe=(RED, 0.33, 0.52), top_pattern="planks")),
    B("bow3", 21, -4, -5, 3, 7, 10, S(TEAK, WHITE, stripe=(RED, 0.4, 0.62), top_pattern="planks")),
    B("bow4", 24, -4, -2, 2, 4, 4, S(TEAK, WHITE, top_pattern="planks")),
    B("wheel", 10, -7, -2, 1, 4, 4, S(BLACK, BLACK)),
    # Low windshield: no taller than the wheel, so its top sits at the bottom edge of the
    # driver's view when looking straight ahead (eyes are about 6 units above it, 9 behind).
    B("windshield", 12, -7, -8, 1, 3, 16, S(STEEL, STEEL, GLASS, pattern="glass")),
    B("seat_front", -4, -6, -7, 2, 9, 14, S(CREAM, CREAM, pattern="cushion")),
    B("seat_rear", -14, -7, -7, 2, 10, 14, S(CREAM, CREAM, pattern="cushion")),
    B("motor", -24, -9, -3, 5, 9, 6, S(NAVY, NAVY, stripe=(WHITE, 0.3, 0.42), pattern="metal")),
    B("motor_leg", -23, 0, -1, 2, 7, 2, S(GRAY, GRAY, pattern="metal")),
]

HYDROPLANE = [
    B("left", -16, -3, 5, 40, 9, 4, S(YELLOW, YELLOW, stripe=(BLACK, 0.12, 0.3))),
    B("right", -16, -3, -9, 40, 9, 4, S(YELLOW, YELLOW, stripe=(BLACK, 0.12, 0.3))),
    B("nose_left", 24, -1, 6, 4, 6, 3, S(YELLOW, YELLOW, stripe=(BLACK, 0.0, 0.22))),
    B("nose_right", 24, -1, -9, 4, 6, 3, S(YELLOW, YELLOW, stripe=(BLACK, 0.0, 0.22))),
    B("tip_left", 28, 0, 7, 2, 4, 1, S(RED, RED)),
    B("tip_right", 28, 0, -8, 2, 4, 1, S(RED, RED)),
    B("bottom", -5, 2, -5, 15, 4, 10, S(BLACK, BLACK)),
    B("front", 10, -3, -5, 14, 9, 10, S(YELLOW, BLACK, stripe=(RED, 0.0, 0.2), top_pattern="racing")),
    B("back", -16, -5, -5, 11, 11, 10, S(BLACK, BLACK, stripe=(YELLOW, 0.0, 0.12), pattern="metal")),
    B("fairing", -7, -10, -3, 2, 5, 6, S(YELLOW, YELLOW)),
    B("fin", -18, -15, -1, 5, 10, 2, S(RED, RED, stripe=(WHITE, 0.2, 0.35))),
    B("wing", -19, -16, -8, 5, 1, 16, S(RED, RED, stripe=(WHITE, 0.0, 1.0))),
    B("nozzle", -18, 0, -3, 2, 4, 6, S(GRAY, GRAY, pattern="metal")),
    B("windscreen", 11, -6, -4, 1, 3, 8, S(STEEL, STEEL, GLASS, pattern="glass")),
    B("pipe_left", -14, -6, 3, 8, 1, 1, S(STEEL, STEEL, pattern="metal")),
    B("pipe_right", -14, -6, -4, 8, 1, 1, S(STEEL, STEEL, pattern="metal")),
]

JET_SKI = [
    B("bottom", -10, 2, -3, 20, 4, 6, S(GRAY, GRAY, pattern="grip")),
    B("left", -10, -3, 3, 20, 9, 3, S(LIME, WHITE, stripe=(TEAL, 0.55, 0.75))),
    B("right", -10, -3, -6, 20, 9, 3, S(LIME, WHITE, stripe=(TEAL, 0.55, 0.75))),
    B("back", -14, -3, -6, 4, 9, 12, S(LIME, WHITE, stripe=(TEAL, 0.55, 0.75))),
    B("front", 10, -3, -6, 5, 9, 12, S(LIME, WHITE, stripe=(TEAL, 0.55, 0.75))),
    B("bow2", 15, -3, -4, 3, 7, 8, S(LIME, WHITE, stripe=(TEAL, 0.6, 0.85))),
    B("bow3", 18, -3, -2, 2, 4, 4, S(LIME, WHITE)),
    B("saddle", -7, -1, -2, 10, 3, 4, S(BLACK, BLACK, pattern="cushion")),
    B("console", 11, -5, -4, 4, 2, 8, S(LIME, LIME, stripe=(BLACK, 0.5, 1.0))),
    B("handlebar", 12, -6, -6, 1, 1, 12, S(BLACK, BLACK)),
    B("nozzle", -16, 1, -2, 2, 2, 4, S(GRAY, GRAY, pattern="metal")),
    # Side pods. Together with the deck they wall in vanilla's water mask (x -14..14,
    # z -8..8, up to y -3); anything lower lets the mask cut see-through holes in the water.
    B("sponson_left", -14, -3, 6, 28, 9, 2, S(TEAL, TEAL, stripe=(BLACK, 0.0, 0.12))),
    B("sponson_right", -14, -3, -8, 28, 9, 2, S(TEAL, TEAL, stripe=(BLACK, 0.0, 0.12))),
]

CARGO = [
    B("left", -26, -4, 8, 38, 10, 4, S(DARK_OAK, OAK, stripe=(RED, 0.0, 0.14), pattern="planks", top_pattern="planks")),
    B("right", -26, -4, -12, 38, 10, 4, S(DARK_OAK, OAK, stripe=(RED, 0.0, 0.14), pattern="planks", top_pattern="planks")),
    B("bottom", -6, 3, -8, 18, 3, 16, S(OAK, OAK, pattern="planks")),
    B("back", -26, -4, -8, 20, 10, 16, S(DARK_OAK, OAK, pattern="planks", top_pattern="planks")),
    B("transom", -27, -4, -12, 1, 10, 24, S(OAK, OAK, OAK, stripe=(RED, 0.0, 0.14), pattern="planks")),
    B("front", 12, -5, -12, 8, 11, 24, S(DARK_OAK, OAK, stripe=(RED, 0.0, 0.14), pattern="planks", top_pattern="planks")),
    B("bow2", 20, -5, -10, 5, 10, 20, S(DARK_OAK, OAK, stripe=(RED, 0.0, 0.14), pattern="planks", top_pattern="planks")),
    B("bow3", 25, -5, -7, 4, 8, 14, S(DARK_OAK, OAK, stripe=(RED, 0.0, 0.17), pattern="planks", top_pattern="planks")),
    B("bow4", 29, -5, -3, 2, 5, 6, S(DARK_OAK, OAK, pattern="planks")),
    B("crate_left", -24, -12, 1, 14, 8, 10, S(CHEST, CHEST, CHEST, pattern="chest")),
    B("crate_right", -24, -12, -11, 14, 8, 10, S(CHEST, CHEST, CHEST, pattern="chest")),
    B("stack", -22, -18, -1, 2, 14, 2, S(BLACK, BLACK, stripe=(RED, 0.0, 0.15))),
    B("seat", -3, -6, -7, 2, 9, 14, S(DARK_OAK, DARK_OAK, pattern="planks")),
]

BOATS = {
    "runabout": RUNABOUT,
    "hydroplane": HYDROPLANE,
    "jet_ski": JET_SKI,
    "cargo_motorboat": CARGO,
}

# ---- water masks ------------------------------------------------------------
# Invisible boxes drawn with each boat that stop water rendering inside its open
# cockpit. Each mask fills the cockpit from the floor up to the lowest point of the
# rim around it, and reaches 1 px into the surrounding walls so no seam shows. It
# must never stick out past the hull, or it would hide the water outside the boat
# (tools/check_mask.py checks both).
MASKS = {
    # cockpit x -14..11, z -8..8; floor top y 3; rim (walls, stern deck) top y -3
    "runabout": [((-15, -3, -9), (27, 6, 18))],
    # cockpit between the sponsons x -5..10, z -5..5; floor top y 2; rim top y -3
    "hydroplane": [((-6, -3, -6), (17, 5, 12))],
    # footwell x -10..10, z -3..3; floor top y 2; rim top y -3
    "jet_ski": [((-11, -3, -4), (22, 5, 8))],
    # cockpit x -6..12, z -8..8; floor top y 3; rim (side decks, stern deck) top y -4
    "cargo_motorboat": [((-7, -4, -9), (20, 7, 18))],
}
