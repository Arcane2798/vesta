"""
vesta_detect.py
---------------
The VESTA detection program. It reads a camera or video, runs the YOLOv11n
model (trained on SH17, 13 classes) on every frame and raises the two alerts
when a worker is missing one of the seven PPE items.

What happens on each frame (Section 3.9.2 of the thesis):
  1. YOLO finds 6 body parts (person, head, face, ear, hands, foot) and
     7 PPE items (helmet, safety-vest, glasses, gloves, shoes, earmuffs, face-guard).
  2. Body-part rule (ppe_rules.py): a body part that no PPE box covers is a
     missing item, e.g. a head with no helmet on it = "no helmet", a person with
     no vest = "no vest". A PPE box covers a body part when at least 30% of the
     PPE box lies inside it.
       --rule direct (default): every uncovered body part counts.
       --rule person: a body part counts only if it lies inside a person box
                      (the alternative compared in Chapter 4).
  3. Persistence: an alert fires only if the item was missing in at least
     70% of the frames of the last 2 seconds (stops one-frame false alarms).
  4. Tier 1: the ESP32 buzzer.  Tier 2: a push notification through the app
     (sent by vesta_supabase.py when the violation is saved).
  5. The violation is saved in Supabase for the mobile app.
  6. Cooldown: the same missing item cannot alert again for 60 seconds
     (each of the 7 items has its own timer).

Examples (run inside the Backend folder):
    python vesta_detect.py --source 0                         webcam, alerts off
    python vesta_detect.py --source factory.mp4 --alerts      video, all alerts on
    python vesta_detect.py --source 0 --cpu                   force PyTorch on the CPU (slower)

By default the model runs with OpenVINO on the laptop's Intel GPU (exported
once, the first time). If no Intel GPU or OpenVINO is found, the CPU is used.

Alerts need a file called .env in this folder (it is a secret, never share it):
    ESP32_URL=http://192.168.1.50
    SUPABASE_SECRET_KEY=...
Press Q in the video window to stop.
"""
import argparse
import os
import threading
from datetime import datetime, timezone
import time
from collections import deque
from pathlib import Path

import cv2
import requests
from ultralytics import YOLO
from ppe_rules import COVER_SHARE, INSIDE_PERSON, ITEMS, RULES, share_inside

HERE = Path(__file__).resolve().parent
PROJECT = HERE.parent
DEFAULT_MODEL = PROJECT / "Experiments" / "Run5_Epochs100" / "weights" / "best.pt"  # final model, Run 5 (Section 4.5)

VIOLATIONS = tuple(ITEMS)  # the 7 missing items: no helmet, no vest, no glasses, ...
GREEN, RED, GREY = (80, 200, 60), (29, 85, 242), (170, 170, 170)  # BGR
PPE_CLASSES = {ppe for _, ppe in RULES.values()}  # helmet, safety-vest, glasses, ...


# ----------------------------------------------------------------------------
# Settings
# ----------------------------------------------------------------------------
def read_env_file(path):
    """Read KEY=VALUE lines from the .env file (no extra package needed)."""
    values = {}
    if path.exists():
        for line in path.read_text(encoding="utf-8").splitlines():
            line = line.strip()
            if line and not line.startswith("#") and "=" in line:
                key, value = line.split("=", 1)
                values[key.strip()] = value.strip().strip('"').strip("'")
    return values


def parse_args():
    p = argparse.ArgumentParser(description="VESTA PPE non-compliance detection")
    p.add_argument("--model", default=str(DEFAULT_MODEL), help="best.pt or an *_openvino_model folder")
    p.add_argument("--source", default="0", help="0 = webcam, or a video / image file path")
    p.add_argument("--camera-name", default=None, help="name shown on the dashboard (default: the source)")
    p.add_argument("--imgsz", type=int, default=640, help="input size: 640 or 416")
    p.add_argument("--device", default="cpu", help="cpu, or intel:gpu for an OpenVINO model")
    p.add_argument("--conf", type=float, default=None, help="confidence threshold (default 0.4 or the dashboard value)")
    p.add_argument("--rule", choices=["direct", "person"], default="direct",
                   help="direct = every uncovered body part counts (default); "
                        "person = only body parts inside a detected person box")
    p.add_argument("--alerts", action="store_true", help="turn on buzzer + Supabase + phone push")
    p.add_argument("--no-buzzer", action="store_true")
    p.add_argument("--no-telegram", action="store_true", help=argparse.SUPPRESS)  # Telegram removed; kept so old commands still run
    p.add_argument("--no-db", "--no-firebase", dest="no_db", action="store_true", help="do not save to Supabase")
    p.add_argument("--save", default=None, help="save the annotated video to this .mp4 file")
    p.add_argument("--no-show", action="store_true", help="do not open a video window")
    p.add_argument("--max-frames", type=int, default=0, help="stop after this many frames (0 = never)")
    p.add_argument("--export-openvino", action="store_true", help="export --model to OpenVINO and quit")
    p.add_argument("--cpu", action="store_true",
                   help="do not use OpenVINO; run the model with PyTorch on the CPU")
    p.add_argument("--openvino", action="store_true",
                   help="(default now; kept so old commands still work)")
    return p.parse_args()


# ----------------------------------------------------------------------------
# Body-part rule (Section 3.9.2; same rule as Scripts/experiments/ppe_rules.py)
# ----------------------------------------------------------------------------
def uncovered_parts(detections, mode="direct"):
    """
    detections: list of (class_name, confidence, box) for one frame.
    Returns a list of (missing_item, confidence, box), one for every body part that
    no PPE box covers, e.g. ("no helmet", 0.81, head_box). Used for alerts and drawing.
    """
    persons = [b for n, _, b in detections if n == "person"]
    bare = []
    for item, (part, ppe) in RULES.items():
        covers = [b for n, _, b in detections if n == ppe]
        for name, conf, box in detections:
            if name != part:
                continue
            if mode == "person" and part != "person" and \
                    not any(share_inside(box, p) >= INSIDE_PERSON for p in persons):
                continue  # person mode: ignore body parts outside every person box
            if any(share_inside(c, box) >= COVER_SHARE for c in covers):
                continue  # this body part wears its PPE
            bare.append((item, conf, box))
    return bare


def missing_in_frame(bare):
    """Best confidence of each missing item in this frame (0 = not missing).
    Every item must be a key, because AlertRule.update reads found[item] for all 7."""
    return {v: max([c for i, c, _ in bare if i == v], default=0.0) for v in VIOLATIONS}


# ----------------------------------------------------------------------------
# Persistence + cooldown
# ----------------------------------------------------------------------------
class AlertRule:
    """Decides when a violation type has lasted long enough to alert."""

    def __init__(self, seconds=2.0, percent=70, cooldown=60):
        self.seconds, self.percent, self.cooldown = seconds, percent, cooldown
        self.history = {v: deque() for v in VIOLATIONS}  # (time, seen?, confidence)
        self.started = {v: None for v in VIOLATIONS}     # when the violation began
        self.last_alert = {v: -1e9 for v in VIOLATIONS}

    def update(self, found, now):
        """Returns a list of (violation, confidence, latency) that should alert now."""
        ready = []
        for v in VIOLATIONS:
            seen = found[v] > 0
            h = self.history[v]
            h.append((now, seen, found[v]))
            while h and now - h[0][0] > self.seconds:
                h.popleft()
            cooled = now - self.last_alert[v] >= self.cooldown
            if seen and self.started[v] is None and cooled:  # latency is counted from here
                self.started[v] = now
            if not any(s for _, s, _ in h):
                self.started[v] = None

            window_full = now - h[0][0] >= self.seconds * 0.9
            share = 100 * sum(s for _, s, _ in h) / len(h)
            if window_full and share >= self.percent and cooled:
                conf = max(c for _, _, c in h)
                latency = now - (self.started[v] or now)
                self.last_alert[v] = now
                self.started[v] = None  # the next alert measures its own latency
                ready.append((v, conf, latency))
        return ready


# ----------------------------------------------------------------------------
# The two alert tiers
# ----------------------------------------------------------------------------
def ring_buzzer(esp32_url, ms=1500):
    """Tier 1: ask the ESP32 to sound the buzzer. Returns True if it answered OK."""
    if not esp32_url:
        return False
    try:
        r = requests.get(f"{esp32_url.rstrip('/')}/buzz", params={"ms": ms}, timeout=2)
        return r.ok
    except requests.RequestException as e:
        print(f"[buzzer] ESP32 not reachable: {e}")
        return False


def esp32_reachable(esp32_url):
    """True only if the ESP32 actually answers (used for the app's "Buzzer OK" status)."""
    if not esp32_url:
        return False
    try:
        return requests.get(esp32_url.rstrip("/") + "/", timeout=2).ok
    except requests.RequestException:
        return False


def command_loop(cfg, stop):
    """Background thread: carries out requests from the app's Test page.
    The phone can't reach the ESP32 (it is on this laptop's private network), so the app
    writes a row in the "commands" table and this loop rings the buzzer for it."""
    from vesta_supabase import finish_command, pending_commands
    while not stop.is_set():
        try:
            for cmd in pending_commands():
                # A request made while the detector was off is stale: don't ring for it now
                made = datetime.fromisoformat(cmd["created_at"])
                if (datetime.now(timezone.utc) - made).total_seconds() > 30:
                    finish_command(cmd["id"], False, "Too old: the detector was not running when you asked.")
                    continue
                if cmd["kind"] == "buzz":
                    if not cfg["esp32_url"]:
                        finish_command(cmd["id"], False, "ESP32_URL is not set in Backend/.env.")
                    else:
                        ok = ring_buzzer(cfg["esp32_url"])
                        finish_command(cmd["id"], ok, "" if ok else "The ESP32 did not answer. Is it on the same Wi-Fi?")
                        print(f"[test] buzzer requested from the app: {'rang' if ok else 'ESP32 not reachable'}")
        except Exception as e:
            print(f"[test] could not read app requests: {e}")
        stop.wait(2)  # check every 2 s (well inside Supabase's free quota)


def item_of(violation):
    """'no helmet' -> 'helmet' (the name used in the app's Required PPE switches)."""
    return violation[3:] if violation.startswith("no ") else violation


def raise_alert(cfg, camera, violation, confidence, latency, frame):
    """Runs in a background thread so the video never freezes while alerting."""
    stamp = time.strftime("%Y-%m-%d %H:%M:%S")
    buzzer_ok = ring_buzzer(cfg["esp32_url"]) if cfg["buzzer"] else False
    total_latency = latency + (time.time() - cfg["_t0"])  # violation start -> alerts done

    print(f"[alert] {stamp} {violation} conf {confidence:.2f} | buzzer {'ok' if buzzer_ok else 'off/failed'}"
          f" | latency {total_latency:.2f} s")

    if cfg["db"]:
        try:
            from vesta_supabase import frame_to_jpeg, log_violation
            log_violation(camera, violation, confidence, buzzer_ok,
                          alert_latency=total_latency, snapshot_jpeg=frame_to_jpeg(frame))
        except Exception as e:  # never let a database error stop detection
            print(f"[supabase] could not save the violation: {e}")


# ----------------------------------------------------------------------------
# Drawing
# ----------------------------------------------------------------------------
def draw(frame, detections, bare, fps, alert_text):
    """Green = PPE item worn. Red = body part missing its PPE (labelled with the item)."""
    for name, conf, (x1, y1, x2, y2) in detections:
        if name in PPE_CLASSES:
            cv2.rectangle(frame, (int(x1), int(y1)), (int(x2), int(y2)), GREEN, 2)
            cv2.putText(frame, f"{name} {conf:.2f}", (int(x1), int(y1) - 6),
                        cv2.FONT_HERSHEY_SIMPLEX, 0.5, GREEN, 2)
    labels = {}  # one face can miss both glasses and a face guard: join the labels
    for item, _, box in bare:
        labels.setdefault(tuple(box), []).append(item.upper())
    for box, items in labels.items():
        x1, y1, x2, y2 = map(int, box)
        cv2.rectangle(frame, (x1, y1), (x2, y2), RED, 2)
        cv2.putText(frame, ", ".join(items), (x1, max(16, y1 - 6)), cv2.FONT_HERSHEY_SIMPLEX, 0.5, RED, 2)
    cv2.putText(frame, f"VESTA  {fps:.1f} FPS", (12, 28), cv2.FONT_HERSHEY_SIMPLEX, 0.8, (255, 255, 255), 2)
    if alert_text:
        cv2.putText(frame, alert_text, (12, 60), cv2.FONT_HERSHEY_SIMPLEX, 0.8, RED, 2)
    return frame


# ----------------------------------------------------------------------------
# Main loop
# ----------------------------------------------------------------------------
def to_openvino(pt_path, imgsz):
    """Return the OpenVINO folder for a .pt model, exporting it the first time."""
    pt_path = Path(pt_path)
    if pt_path.is_dir():
        return pt_path  # already an OpenVINO folder
    folder = pt_path.with_name(f"{pt_path.stem}_openvino_model")
    if not (folder / f"{pt_path.stem}.xml").exists():
        print(f"Exporting {pt_path.name} to OpenVINO (one time only)...")
        YOLO(str(pt_path)).export(format="openvino", imgsz=imgsz)
    return folder


def use_openvino_cache(folder):
    """Save the GPU-compiled model in `folder` so later starts skip the compile step
    (first frame: ~34 s without the cache, ~4 s with it on this laptop)."""
    import openvino as ov
    folder.mkdir(exist_ok=True)
    original = ov.Core.compile_model

    def compile_with_cache(self, model, device_name=None, config=None):
        config = dict(config or {})
        config.setdefault("CACHE_DIR", str(folder))
        return original(self, model, device_name, config)

    ov.Core.compile_model = compile_with_cache


def intel_gpu_available():
    """True if OpenVINO is installed and can see an Intel GPU."""
    try:
        import openvino
        return any(d.startswith("GPU") for d in openvino.Core().available_devices)
    except Exception:
        return False


def main():
    args = parse_args()
    model_path = Path(args.model)
    if not model_path.exists():
        raise SystemExit(f"Model not found: {model_path}\n"
                         "Copy the final run folder to Model/Experiments/Run5_Epochs100/ "
                         "or pass --model <path to best.pt>.")

    if args.export_openvino:
        out = YOLO(str(model_path)).export(format="openvino", imgsz=args.imgsz)
        print(f"OpenVINO model saved in: {out}\nRun with: --model \"{out}\" --device intel:gpu")
        return

    env = read_env_file(HERE / ".env")
    cfg = {
        "buzzer": args.alerts and not args.no_buzzer,
        "db": args.alerts and not args.no_db,
        "esp32_url": env.get("ESP32_URL", ""),
    }

    settings = {"confidence": 0.4, "persistenceSeconds": 2, "persistencePercent": 70, "cooldownSeconds": 60}
    if cfg["db"]:
        try:
            from vesta_supabase import get_settings
            settings = get_settings()
            print(f"[supabase] settings from the dashboard: {settings}")
        except Exception as e:
            print(f"[supabase] using default settings ({e})")
    # None = no list from the app (e.g. --no-db): alert on every item. A list = only those items.
    required = set(settings["requiredItems"]) if "requiredItems" in settings else None
    conf = args.conf if args.conf is not None else settings["confidence"]
    rule = AlertRule(settings["persistenceSeconds"], settings["persistencePercent"], settings["cooldownSeconds"])

    device = args.device
    use_openvino = not args.cpu and device == "cpu" and not model_path.is_dir()
    if use_openvino and not intel_gpu_available():
        print("No Intel GPU found for OpenVINO, so running on the CPU.")
        use_openvino = False
    if use_openvino:
        # Use an OpenVINO copy of the model (made once, saved next to best.pt)
        try:
            model_path, device = to_openvino(model_path, args.imgsz), "intel:gpu"
        except Exception as e:
            print(f"OpenVINO export failed ({e}), so running on the CPU.")
    elif model_path.is_dir() and device == "cpu" and not args.cpu:
        device = "intel:gpu"  # an OpenVINO folder was passed with --model

    if device == "intel:gpu":
        use_openvino_cache(Path(model_path) / "gpu_cache")
    model = YOLO(str(model_path), task="detect")
    names = model.names
    args.device = device
    source = int(args.source) if args.source.isdigit() else args.source
    camera = args.camera_name or (f"webcam-{source}" if isinstance(source, int) else Path(str(source)).name)
    # Webcams: DirectShow opens in ~1 s on this laptop; the default (Media Foundation) took 50-80 s
    cap = cv2.VideoCapture(source, cv2.CAP_DSHOW) if isinstance(source, int) else cv2.VideoCapture(source)
    if not cap.isOpened():
        raise SystemExit(f"Cannot open the source: {args.source}")

    writer, frames, fps, alert_text, alert_until = None, 0, 0.0, "", 0.0
    last_beat = 0.0
    stop = threading.Event()
    alert_threads = []  # waited for at the end, so no alert is lost when the video ends
    if cfg["db"]:  # answer "Ring now" on the app's Test page
        threading.Thread(target=command_loop, args=(cfg, stop), daemon=True).start()
    print(f"VESTA running on {camera} | model {model_path.name} | device {args.device} | imgsz {args.imgsz} | "
          f"conf {conf} | rule {args.rule} | alerts {'ON' if args.alerts else 'OFF'}")

    while True:
        ok, frame = cap.read()
        if not ok:
            break
        t0 = time.time()
        result = model.predict(frame, imgsz=args.imgsz, conf=conf, device=args.device, verbose=False)[0]
        detections = [(names[int(c)], float(p), b.tolist())
                      for c, p, b in zip(result.boxes.cls, result.boxes.conf, result.boxes.xyxy)]
        bare = uncovered_parts(detections, args.rule)  # body parts missing their PPE
        found = missing_in_frame(bare)
        now = time.time()

        for violation, vconf, latency in rule.update(found, now):
            if required is not None and item_of(violation) not in required:
                continue  # switched off in the app: detected, but no alert
            alert_text, alert_until = f"ALERT: {violation.upper()}", now + 3
            cfg["_t0"] = now
            snapshot = draw(frame.copy(), detections, bare, fps, "")
            t = threading.Thread(target=raise_alert, args=(dict(cfg), camera, violation, vconf, latency, snapshot),
                                 daemon=True)
            t.start()
            alert_threads.append(t)

        dt = time.time() - t0
        fps = 1 / dt if fps == 0 else 0.9 * fps + 0.1 / max(dt, 1e-6)  # smoothed FPS
        shown = draw(frame, detections, bare, fps, alert_text if now < alert_until else "")

        if cfg["db"] and now - last_beat >= 30:  # every 30 s, to stay inside the free quota
            last_beat = now
            try:
                from vesta_supabase import get_settings, send_heartbeat
                # ping the ESP32 for real, so the app never says "Buzzer OK" when it is off
                send_heartbeat(camera, fps, esp32_online=esp32_reachable(cfg["esp32_url"]))
                required = set(get_settings()["requiredItems"])  # pick up app switch changes
            except Exception as e:
                print(f"[supabase] heartbeat failed: {e}")

        if args.save:
            if writer is None:
                h, w = shown.shape[:2]
                writer = cv2.VideoWriter(args.save, cv2.VideoWriter_fourcc(*"mp4v"), 20, (w, h))
            writer.write(shown)
        if not args.no_show:
            cv2.imshow("VESTA", shown)
            if cv2.waitKey(1) & 0xFF in (ord("q"), ord("Q")):
                break
        frames += 1
        if args.max_frames and frames >= args.max_frames:
            break

    stop.set()
    for t in alert_threads:  # let unfinished alerts finish saving (at most 30 s each)
        t.join(timeout=30)
    cap.release()
    if writer:
        writer.release()
    cv2.destroyAllWindows()
    print(f"Stopped after {frames} frames (last FPS {fps:.1f}).")


if __name__ == "__main__":
    main()
