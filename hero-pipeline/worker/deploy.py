"""Create the public R2 bucket and deploy the matboss-hero Worker on workers.dev, through the Cloudflare API.

    python -I hero-pipeline/worker/deploy.py <path to an env file with CLOUDFLARE_ACCOUNT_ID and CLOUDFLARE-API-TOKEN>

Idempotent. Prints statuses and the public URL, never the token.
"""

from __future__ import annotations

import json
import sys
import time
import urllib.error
import urllib.request
import uuid
from pathlib import Path

BUCKET = "matboss-hero"
SCRIPT = "matboss-hero"
COMPAT = "2026-12-01"
API = "https://api.cloudflare.com/client/v4"


def env_file(path: str) -> dict[str, str]:
    out = {}
    for line in Path(path).read_text(encoding="utf-8", errors="replace").splitlines():
        if "=" in line and not line.lstrip().startswith("#"):
            k, v = line.split("=", 1)
            out.setdefault(k.strip(), v.strip().strip('"').strip("'"))
    return out


def call(method: str, path: str, token: str, body: bytes | None = None, ctype: str | None = None) -> tuple[int, dict]:
    headers = {"Authorization": f"Bearer {token}"}
    if ctype:
        headers["Content-Type"] = ctype
    req = urllib.request.Request(API + path, data=body, headers=headers, method=method)
    try:
        with urllib.request.urlopen(req, timeout=60) as resp:
            return resp.status, json.loads(resp.read() or b"{}")
    except urllib.error.HTTPError as error:
        try:
            return error.code, json.loads(error.read() or b"{}")
        except ValueError:
            return error.code, {}


def errors(payload: dict) -> str:
    return "; ".join(f"{e.get('code')}: {e.get('message')}" for e in payload.get("errors") or [])


def main() -> int:
    env = env_file(sys.argv[1])
    account = env.get("CLOUDFLARE_ACCOUNT_ID", "")
    token = env.get("CLOUDFLARE_API_TOKEN") or env.get("CLOUDFLARE-API-TOKEN", "")
    if not account or not token:
        print("the env file needs CLOUDFLARE_ACCOUNT_ID and CLOUDFLARE-API-TOKEN")
        return 2

    status, payload = call("GET", f"/accounts/{account}/r2/buckets/{BUCKET}", token)
    if status == 200:
        print(f"bucket {BUCKET}: exists")
    else:
        status, payload = call("POST", f"/accounts/{account}/r2/buckets", token,
                               json.dumps({"name": BUCKET}).encode(), "application/json")
        print(f"bucket {BUCKET}: create -> {status} {errors(payload)}")
        if status not in (200, 201):
            return 1

    source = (Path(__file__).parent / "index.js").read_bytes()
    metadata = {
        "main_module": "index.js",
        "compatibility_date": COMPAT,
        "bindings": [{"type": "r2_bucket", "name": "BUCKET", "bucket_name": BUCKET}],
        "observability": {"enabled": True},
    }
    boundary = "----matboss" + uuid.uuid4().hex
    parts = [
        (b'Content-Disposition: form-data; name="metadata"; filename="metadata.json"\r\n'
         b"Content-Type: application/json\r\n\r\n" + json.dumps(metadata).encode()),
        (b'Content-Disposition: form-data; name="index.js"; filename="index.js"\r\n'
         b"Content-Type: application/javascript+module\r\n\r\n" + source),
    ]
    body = b"".join(b"--" + boundary.encode() + b"\r\n" + p + b"\r\n" for p in parts) + \
        b"--" + boundary.encode() + b"--\r\n"
    status, payload = call("PUT", f"/accounts/{account}/workers/scripts/{SCRIPT}", token, body,
                           f"multipart/form-data; boundary={boundary}")
    print(f"worker {SCRIPT}: upload -> {status} {errors(payload)}")
    if status != 200:
        return 1

    # The first enable right after an upload sometimes answers 500 (code 10013); a retry seconds later succeeds.
    for attempt in range(5):
        status, payload = call("POST", f"/accounts/{account}/workers/scripts/{SCRIPT}/subdomain", token,
                               json.dumps({"enabled": True}).encode(), "application/json")
        print(f"worker {SCRIPT}: workers.dev route -> {status} {errors(payload)}")
        if status == 200:
            break
        time.sleep(3 * (attempt + 1))
    status, payload = call("GET", f"/accounts/{account}/workers/subdomain", token)
    sub = (payload.get("result") or {}).get("subdomain")
    if sub:
        print(f"public URL: https://{SCRIPT}.{sub}.workers.dev")
    return 0


if __name__ == "__main__":
    sys.exit(main())
