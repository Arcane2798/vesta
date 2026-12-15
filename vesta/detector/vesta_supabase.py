"""
vesta_supabase.py
-----------------
Lets the VESTA detection program (Python) talk to Supabase.
(Replaces vesta_firebase.py; the functions have the same names.)

The detection program calls:
    log_violation(...)   -> uploads the photo, saves one violation row, pushes a phone notification
    send_heartbeat(...)  -> tells the dashboard and app "I am still running"
    get_settings()       -> reads the alert settings saved on the dashboard / app
    pending_commands()   -> requests from the app's Test page (e.g. "ring the buzzer")
    finish_command(...)  -> writes back whether that request worked

It needs two lines in Backend/.env (a SECRET file, never share it or put it on GitHub):
    SUPABASE_URL=https://golteclzpspogalqkdvl.supabase.co
    SUPABASE_SECRET_KEY=sb_secret_...      (Supabase > Project Settings > API Keys > Secret keys)

The secret key skips the database's security rules, so it must only live on this laptop,
never in the website or the phone app (those use the publishable key + a login).
"""
import os
import uuid
from datetime import datetime, timezone

import requests

HERE = os.path.dirname(os.path.abspath(__file__))
EXPO_PUSH_URL = "https://exp.host/--/api/v2/push/send"

DEFAULT_SETTINGS = {
    "confidence": 0.4,
    "persistenceSeconds": 2,
    "persistencePercent": 70,
    "cooldownSeconds": 60,
    # PPE items that must be worn; switched off in the app = detected but no alert
    "requiredItems": ["helmet", "vest", "glasses", "gloves", "shoes", "earmuffs", "face guard"],
}


def _read_env():
    """Read KEY=value lines from Backend/.env (environment variables win)."""
    values = {}
    path = os.path.join(HERE, ".env")
    if os.path.exists(path):
        with open(path, encoding="utf-8") as f:
            for line in f:
                line = line.strip()
                if line and not line.startswith("#") and "=" in line:
                    key, value = line.split("=", 1)
                    values[key.strip()] = value.strip().strip('"').strip("'")
    for key in ("SUPABASE_URL", "SUPABASE_SECRET_KEY"):
        if os.environ.get(key):
            values[key] = os.environ[key]
    return values


def _config():
    env = _read_env()
    url, key = env.get("SUPABASE_URL", "").rstrip("/"), env.get("SUPABASE_SECRET_KEY", "")
    if not (url and key):
        raise RuntimeError("SUPABASE_URL and SUPABASE_SECRET_KEY are missing from Backend/.env")
    return url, {"apikey": key}


def frame_to_jpeg(frame, width=640, quality=70):
    """Turn an OpenCV frame into small JPEG bytes for the snapshot."""
    import cv2  # only needed when you pass real camera frames

    height = int(frame.shape[0] * width / frame.shape[1])
    small = cv2.resize(frame, (width, height))
    ok, buffer = cv2.imencode(".jpg", small, [cv2.IMWRITE_JPEG_QUALITY, quality])
    if not ok:
        raise ValueError("Could not encode the frame as JPEG")
    return buffer.tobytes()


def log_violation(camera, violation_type, confidence, buzzer_ok,
                  alert_latency=None, snapshot_jpeg=None, fake=False, when=None, push=True):
    """
    Save one violation and return its ID.

    camera         e.g. "CAM-01 Warehouse" or "factory_video_02.mp4"
    violation_type "no helmet", "no vest", "no glasses", "no gloves", "no shoes",
                   "no earmuffs" or "no face guard"
    confidence     a number from 0 to 1
    buzzer_ok      True if the ESP32 buzzer answered OK
    alert_latency  seconds from the start of the violation to the alert (or None)
    snapshot_jpeg  JPEG bytes of the photo (use frame_to_jpeg), or None
    fake           True only for test data
    when           the time of the violation (leave empty = now)
    push           send a notification to the phones that signed in to the app
    """
    url, headers = _config()
    violation_id = str(uuid.uuid4())

    # 1. Photo first, so the row never points to a photo that is not there yet
    snapshot_path = None
    if snapshot_jpeg is not None:
        path = f"{violation_id}.jpg"
        r = requests.post(f"{url}/storage/v1/object/snapshots/{path}", data=snapshot_jpeg,
                          headers={**headers, "Content-Type": "image/jpeg"}, timeout=15)
        if r.ok:
            snapshot_path = path
        else:
            print(f"[supabase] photo upload failed: {r.status_code} {r.text[:150]}")

    # 2. The violation row (the dashboard and app see it instantly via Realtime)
    row = {
        "id": violation_id,
        "time": (when or datetime.now(timezone.utc)).isoformat(),
        "camera": camera,
        "type": violation_type,
        "confidence": round(float(confidence), 3),
        "buzzer_status": "ok" if buzzer_ok else "failed",
        "alert_latency": None if alert_latency is None else round(float(alert_latency), 2),
        "snapshot_path": snapshot_path,
        "fake": bool(fake),
    }
    r = requests.post(f"{url}/rest/v1/violations", json=row,
                      headers={**headers, "Prefer": "return=minimal"}, timeout=15)
    r.raise_for_status()

    # 3. Phone notification = alert tier 2 (a failure here never stops detection)
    if push:
        try:
            sent = send_push(f"VESTA alert: {violation_type.upper()}",
                             f"{camera} · confidence {float(confidence):.2f}",
                             {"violationId": violation_id})
            push_status = "sent" if sent > 0 else "failed"
        except Exception as e:
            print(f"[push] failed: {e}")
            push_status = "failed"
        # record the result on the row so the app can show "Tier 2 · Push: Sent / Failed"
        requests.patch(f"{url}/rest/v1/violations", params={"id": f"eq.{violation_id}"},
                       json={"push_status": push_status}, headers={**headers, "Prefer": "return=minimal"},
                       timeout=10)
    return violation_id


def send_push(title, body, data=None):
    """Send a notification to every phone token saved by the VESTA app. Returns how many were sent."""
    url, headers = _config()
    r = requests.get(f"{url}/rest/v1/push_tokens?select=token", headers=headers, timeout=10)
    r.raise_for_status()
    tokens = [t["token"] for t in r.json()]
    if not tokens:
        return 0

    messages = [{"to": t, "title": title, "body": body, "data": data or {},
                 "sound": "default", "priority": "high", "channelId": "alerts"} for t in tokens]
    r = requests.post(EXPO_PUSH_URL, json=messages, timeout=15)
    r.raise_for_status()

    # Forget phones that uninstalled the app or logged out
    for token, ticket in zip(tokens, r.json().get("data", [])):
        if ticket.get("details", {}).get("error") == "DeviceNotRegistered":
            requests.delete(f"{url}/rest/v1/push_tokens", params={"token": f"eq.{token}"},
                            headers=headers, timeout=10)
        elif ticket.get("status") == "error":
            print(f"[push] {ticket.get('message')}")
    return len(tokens)


def send_heartbeat(camera, fps, esp32_online):
    """Call this every ~30 seconds while the detection program runs."""
    url, headers = _config()
    row = {"id": 1, "last_seen": datetime.now(timezone.utc).isoformat(), "camera": camera,
           "fps": round(float(fps), 1), "esp32_online": bool(esp32_online)}
    r = requests.post(f"{url}/rest/v1/system_status", json=row, timeout=10,
                      headers={**headers, "Prefer": "resolution=merge-duplicates,return=minimal"})
    r.raise_for_status()


def get_settings():
    """Read the alert settings saved on the dashboard (or the defaults)."""
    url, headers = _config()
    r = requests.get(f"{url}/rest/v1/settings?id=eq.1&select=*", headers=headers, timeout=10)
    r.raise_for_status()
    settings = dict(DEFAULT_SETTINGS)
    if r.json():
        s = r.json()[0]
        settings.update({
            "confidence": s["confidence"],
            "persistenceSeconds": s["persistence_seconds"],
            "persistencePercent": s["persistence_percent"],
            "cooldownSeconds": s["cooldown_seconds"],
            # an empty list is allowed (= every item switched off)
            "requiredItems": s["required_items"] if s.get("required_items") is not None else settings["requiredItems"],
        })
    return settings


def pending_commands():
    """Requests from the app's Test page that are still waiting, oldest first."""
    url, headers = _config()
    r = requests.get(f"{url}/rest/v1/commands",
                     params={"status": "eq.pending", "order": "created_at.asc", "limit": "5"},
                     headers=headers, timeout=10)
    r.raise_for_status()
    return r.json()


def finish_command(command_id, ok, message=""):
    """Mark a request done so the app can show the result."""
    url, headers = _config()
    r = requests.patch(f"{url}/rest/v1/commands", params={"id": f"eq.{command_id}"},
                       json={"status": "ok" if ok else "failed", "message": message or None,
                             "done_at": datetime.now(timezone.utc).isoformat()},
                       headers={**headers, "Prefer": "return=minimal"}, timeout=10)
    r.raise_for_status()
