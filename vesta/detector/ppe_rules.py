"""
Body-part alert rule for VESTA (Section 3.9.2).

SH17 has no "no helmet" / "no vest" classes. A missing item is found from a body part
that is NOT covered by its PPE item:

    missing item     body part   covering PPE
    no helmet        head        helmet
    no vest          person      safety-vest
    no glasses       face        glasses
    no face guard    face        face-guard
    no earmuffs      ear         earmuffs
    no gloves        hands       gloves
    no shoes         foot        shoes

A PPE box "covers" a body part when at least COVER_SHARE of the PPE box lies inside the
body-part box. (In SH17, ears, hands and feet are mostly labelled only when they are bare,
and faces are hidden by face guards, so for those items the body part alone already
means the item is missing; the same rule still works.)

Two modes (Experiment D2):
  direct  - every uncovered body part in the frame counts
  person  - a body part counts only if it lies inside a detected person box
"""

RULES = {
    "no helmet":     ("head",   "helmet"),
    "no vest":       ("person", "safety-vest"),
    "no glasses":    ("face",   "glasses"),
    "no face guard": ("face",   "face-guard"),
    "no earmuffs":   ("ear",    "earmuffs"),
    "no gloves":     ("hands",  "gloves"),
    "no shoes":      ("foot",   "shoes"),
}
ITEMS = list(RULES)
COVER_SHARE = 0.3     # share of the PPE box inside the body-part box
INSIDE_PERSON = 0.5   # (person mode) share of the body-part box inside a person box


def area(b):
    return max(0.0, b[2] - b[0]) * max(0.0, b[3] - b[1])


def share_inside(small, big):
    """Fraction of box `small` (x1, y1, x2, y2) that lies inside box `big`."""
    w = min(small[2], big[2]) - max(small[0], big[0])
    h = min(small[3], big[3]) - max(small[1], big[1])
    if w <= 0 or h <= 0:
        return 0.0
    return (w * h) / max(area(small), 1e-9)


def missing_items(dets, mode="direct", required=None):
    """
    dets: list of (class_name, conf, (x1, y1, x2, y2)) for one frame.
    Returns {item: highest confidence of an uncovered body part} for each missing item.
    """
    required = required or ITEMS
    by_cls = {}
    for name, conf, box in dets:
        by_cls.setdefault(name, []).append((conf, box))
    persons = [b for _, b in by_cls.get("person", [])]
    found = {}
    for item in required:
        part, ppe = RULES[item]
        covers = [b for _, b in by_cls.get(ppe, [])]
        for conf, pbox in by_cls.get(part, []):
            if mode == "person" and part != "person":
                if not any(share_inside(pbox, pr) >= INSIDE_PERSON for pr in persons):
                    continue
            if any(share_inside(c, pbox) >= COVER_SHARE for c in covers):
                continue
            found[item] = max(found.get(item, 0.0), conf)
    return found


def read_yolo_labels(path, names, w=1.0, h=1.0):
    """Read a YOLO label file as dets with confidence 1.0 (ground truth)."""
    dets = []
    try:
        with open(path) as f:
            for line in f:
                p = line.split()
                if len(p) < 5:
                    continue
                c, x, y, bw, bh = int(p[0]), *map(float, p[1:5])
                dets.append((names[c], 1.0, ((x - bw / 2) * w, (y - bh / 2) * h,
                                             (x + bw / 2) * w, (y + bh / 2) * h)))
    except FileNotFoundError:
        pass
    return dets
