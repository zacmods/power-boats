import sys, os
import numpy as np
from PIL import Image
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from boats import BOATS

def box_color(b, fy, top):
    st = b['style']
    if top:
        return st['top']
    s = st['stripe']
    if s and s[1] <= fy <= s[2] + 1e-6:
        return s[0]
    return st['side']

def icon(boxes, px_per=3.2):
    # oblique view from port side, slightly from above: screen = (X + 0.35*Z... ) keep simple
    xs = [b['pos'][0] for b in boxes] + [b['pos'][0] + b['size'][0] for b in boxes]
    ys = [b['pos'][1] for b in boxes] + [b['pos'][1] + b['size'][1] for b in boxes]
    x0, x1 = min(xs), max(xs)
    y0, y1 = min(ys) - 3, max(ys)
    sx = (x1 - x0) / 14.0; sy = (y1 - y0) / 10.0
    W = int(np.ceil((x1 - x0) / sx)); H = int(np.ceil((y1 - y0) / sy))
    img = np.zeros((16, 16, 4), np.uint8)
    ox = (16 - W) // 2; oy = (16 - H) // 2 + 1
    for j in range(H):
        for i in range(W):
            cols = {}
            for sj in range(3):
                for si in range(3):
                    X = x0 + (i + (si + 0.5) / 3) * sx
                    Y = y0 + (j + (sj + 0.5) / 3) * sy
                    best = None
                    for b in boxes:
                        (bx, by, bz), (w, h, d) = b['pos'], b['size']
                        # oblique: top surface visible as a band 2 units tall above the box
                        lift = 2.0 if b['size'][2] >= 6 else 0.0
                        if bx <= X < bx + w and by - lift <= Y < by + h:
                            top = Y < by
                            zkey = bz + d
                            if best is None or zkey > best[0]:
                                best = (zkey, box_color(b, (Y - by) / max(h, 1), top))
                    if best:
                        cols[best[1]] = cols.get(best[1], 0) + 1
            if sum(cols.values()) >= 4:
                c = max(cols, key=cols.get)
                img[oy + j, ox + i] = (*c, 255)
    # shading: bottom row of hull darker, outline
    al = img[..., 3] > 0
    pad = np.pad(al, 1)
    nb = pad[:-2, 1:-1] | pad[2:, 1:-1] | pad[1:-1, :-2] | pad[1:-1, 2:]
    edge = nb & ~al
    img[edge] = (28, 30, 36, 255)
    return Image.fromarray(img)

d = sys.argv[1] if len(sys.argv) > 1 else os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'src/main/resources/assets/powerboats/textures/item')
os.makedirs(d, exist_ok=True)
for k, (n, b) in enumerate(BOATS.items()):
    ic = icon(b)
    ic.save(f'{d}/{n}.png')

