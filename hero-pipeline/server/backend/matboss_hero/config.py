"""Settings for the MatBoss call-proof hero.

Values come from the process environment first, then /etc/rumble-intelligence/matboss.env (this feature's own
secrets, mode 0600), then /etc/rumble-intelligence/publishing.env (the Google client the server already has).
Nothing in this module prints or logs a value.
"""

from __future__ import annotations

import os
from dataclasses import dataclass
from functools import lru_cache
from pathlib import Path

ENV_FILES = ("/etc/rumble-intelligence/matboss.env", "/etc/rumble-intelligence/publishing.env")


def _read_env_files(paths: tuple[str, ...]) -> dict[str, str]:
    out: dict[str, str] = {}
    for path in paths:
        try:
            text = Path(path).read_text(encoding="utf-8")
        except OSError:
            continue
        for line in text.splitlines():
            line = line.strip()
            if not line or line.startswith("#") or "=" not in line:
                continue
            key, value = line.split("=", 1)
            key = key.strip().removeprefix("export ").strip()
            value = value.strip()
            if len(value) >= 2 and value[0] == value[-1] and value[0] in "\"'":
                value = value[1:-1]
            out.setdefault(key, value)  # the first file that names a key wins
    return out


@dataclass(frozen=True)
class Settings:
    data_dir: Path
    google_client_id: str
    google_client_secret: str
    google_redirect_uri: str
    cf_account: str
    cf_token: str
    source_bucket: str
    source_prefix: str
    public_bucket: str
    public_base: str
    deepgram_key: str
    deepgram_model: str
    ollama_url: str
    ollama_model: str
    ollama_timeout: float
    ollama_ctx: int
    ollama_format: str
    ollama_threads: int
    seller_name: str
    speed: float
    max_statement_s: float
    min_statement_s: float
    min_call_s: float
    min_score: int
    storagebox_host: str
    storagebox_key: str
    storagebox_dir: str
    sheet_timezone: str
    time_window_min: float
    # Twilio, only to look up the number dialed on calls whose recording carries none (optional).
    twilio_account_sid: str = ""
    twilio_user: str = ""
    twilio_secret: str = ""

    @property
    def db_path(self) -> Path:
        return self.data_dir / "hero.sqlite3"

    @property
    def clips_dir(self) -> Path:
        return self.data_dir / "clips"

    @property
    def cache_dir(self) -> Path:
        return self.data_dir / "cache"

    @property
    def token_file(self) -> Path:
        return self.data_dir / "google-token.json"


def _app_ollama_threads() -> int:
    """The thread count the app's own Ollama calls use (resources.ollama_threads). Sending the same one keeps the
    shared runner loaded as it is; without it Ollama reloads the model with a thread per vCPU, and on this busy box
    those threads spend their time waiting on each other: a scan request generated nothing for 7 minutes."""
    try:
        from backend.core.config import get_config  # noqa: PLC0415
        return max(1, int(get_config().resources.ollama_threads))
    except Exception:  # noqa: BLE001
        return 2


@lru_cache(maxsize=1)
def settings() -> Settings:
    files = _read_env_files(ENV_FILES)

    def get(name: str, default: str = "", *aliases: str) -> str:
        for key in (name, *aliases):
            # Stripped: an env file with Windows line endings, loaded by systemd, leaves a "\r" on every value.
            value = (os.environ.get(key) or files.get(key) or "").strip()
            if value:
                return value
        return default

    data_dir = Path(get("MATBOSS_HERO_DATA", "/var/lib/rumble-intelligence/matboss-hero"))
    return Settings(
        data_dir=data_dir,
        google_client_id=get("MATBOSS_GOOGLE_CLIENT_ID", "", "GOOGLE_CLOUD_CLIENT_ID"),
        google_client_secret=get("MATBOSS_GOOGLE_CLIENT_SECRET", "", "GOOGLE_CLOUD_CLIENT_SECRET"),
        # The OAuth client the server already has is a Web client: Google only returns to redirect URIs registered
        # on it. This one is (the YouTube publishing sign-in registered it, on the same tunnel); routes.install()
        # hands MatBoss's own sign-ins arriving there to /matboss/google/callback and leaves every other one alone.
        # Register http://localhost:18099/matboss/google/callback on the client and set this to it to stop sharing.
        google_redirect_uri=get("MATBOSS_GOOGLE_REDIRECT_URI",
                                "http://localhost:18099/api/publish/oauth/youtube/callback"),
        cf_account=get("CLOUDFLARE_ACCOUNT_ID"),
        cf_token=get("CLOUDFLARE_API_TOKEN", "", "CLOUDFLARE-API-TOKEN"),
        source_bucket=get("MATBOSS_SOURCE_BUCKET", "call-recordings"),
        source_prefix=get("MATBOSS_SOURCE_PREFIX", "recordings/"),
        public_bucket=get("MATBOSS_PUBLIC_BUCKET", "matboss-hero"),
        public_base=get("MATBOSS_PUBLIC_BASE", "https://matboss-hero.ammar-webalchemist.workers.dev").rstrip("/"),
        deepgram_key=get("DEEPGRAM_API_KEY"),
        deepgram_model=get("MATBOSS_DEEPGRAM_MODEL", "nova-3"),
        ollama_url=get("MATBOSS_OLLAMA_URL", "http://127.0.0.1:11434").rstrip("/"),
        ollama_model=get("MATBOSS_OLLAMA_MODEL", "gemma3:4b"),
        ollama_timeout=float(get("MATBOSS_OLLAMA_TIMEOUT", "600")),
        # Ollama is shared (ri-creative keeps gemma3:4b loaded at 4096, one model at a time): asking for any other
        # context size means a reload that waits behind every queued request of the other workers.
        ollama_ctx=int(get("MATBOSS_OLLAMA_CTX", "4096")),
        # "none": plain text, parsed here. "schema"/"json" make Ollama constrain every token with a grammar, which on
        # this CPU with gemma3's 262k-token vocabulary stalled a request (and the other workers' with it) for 10 min.
        ollama_format=get("MATBOSS_OLLAMA_FORMAT", "none").strip().lower(),
        ollama_threads=int(get("MATBOSS_OLLAMA_THREADS", "0")) or _app_ollama_threads(),
        seller_name=get("MATBOSS_SELLER_NAME", "Ammar"),
        speed=float(get("MATBOSS_SPEED", "1.4")),
        max_statement_s=float(get("MATBOSS_MAX_STATEMENT_S", "7.0")),
        min_statement_s=float(get("MATBOSS_MIN_STATEMENT_S", "1.2")),
        min_call_s=float(get("MATBOSS_MIN_CALL_S", "20")),
        min_score=int(get("MATBOSS_MIN_SCORE", "6")),
        storagebox_host=get("MATBOSS_STORAGEBOX_HOST"),          # user@host of the Storage Box (matboss.env)
        storagebox_key=get("MATBOSS_STORAGEBOX_KEY", "/root/.ssh/hetzner_storagebox"),
        storagebox_dir=get("MATBOSS_STORAGEBOX_DIR", "matboss-hero"),
        sheet_timezone=get("MATBOSS_SHEET_TIMEZONE", "Europe/Berlin"),
        time_window_min=float(get("MATBOSS_TIME_WINDOW_MIN", "20")),
        twilio_account_sid=get("TWILIO_ACCOUNT_SID"),
        twilio_user=get("TWILIO_API_KEY", get("TWILIO_ACCOUNT_SID")),
        twilio_secret=get("TWILIO_API_SECRET", get("TWILIO_AUTH_TOKEN")),
    )


def ensure_dirs() -> Settings:
    s = settings()
    for path in (s.data_dir, s.clips_dir, s.cache_dir):
        path.mkdir(parents=True, exist_ok=True)
    try:
        os.chmod(s.data_dir, 0o700)
    except OSError:
        pass
    return s
