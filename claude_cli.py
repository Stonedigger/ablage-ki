"""Anbindung an die Claude-CLI: finden, installieren, anmelden, Anfragen stellen."""
import json
import os
import re
import shutil
import subprocess
import tempfile
from pathlib import Path

NO_WINDOW = 0x08000000 if os.name == "nt" else 0

_exe: str | None = None
_git_bash: str | None = None


class ClaudeError(Exception):
    """kind: auth = nicht angemeldet, transient = Netz/Timeout/Absturz, bad = unbrauchbare Antwort, other"""

    def __init__(self, msg: str, kind: str = "other"):
        super().__init__(msg)
        self.kind = kind


def _env() -> dict:
    env = dict(os.environ)
    # Ein API-Key würde das Abo umgehen und pro Token abrechnen
    for k in ("ANTHROPIC_API_KEY", "ANTHROPIC_AUTH_TOKEN"):
        env.pop(k, None)
    if _git_bash:
        env["CLAUDE_CODE_GIT_BASH_PATH"] = _git_bash
    return env


def find_claude() -> str | None:
    global _exe
    home = Path.home()
    candidates = [
        home / ".local" / "bin" / "claude.exe",
        Path(os.environ.get("APPDATA", "")) / "npm" / "claude.cmd",
    ]
    found = shutil.which("claude")
    if found:
        candidates.insert(0, Path(found))
    for c in candidates:
        if c.is_file():
            _exe = str(c)
            return _exe
    return None


def _run(args, input_text=None, timeout=60, cwd=None) -> subprocess.CompletedProcess:
    exe = _exe or find_claude()
    if not exe:
        raise ClaudeError("Claude ist nicht installiert.", "other")
    try:
        return subprocess.run(
            [exe, *args],
            input=input_text,
            capture_output=True,
            text=True,
            encoding="utf-8",
            errors="replace",
            timeout=timeout,
            cwd=cwd,
            env=_env(),
            creationflags=NO_WINDOW,
        )
    except subprocess.TimeoutExpired:
        raise ClaudeError("Zeitüberschreitung bei Claude.", "transient") from None
    except OSError as e:
        raise ClaudeError(f"Claude konnte nicht gestartet werden: {e}", "other") from None


def install_claude() -> str | None:
    """Offizieller Installer von Anthropic (kein Admin nötig)."""
    try:
        subprocess.run(
            ["powershell", "-NoProfile", "-ExecutionPolicy", "Bypass", "-Command",
             "irm https://claude.ai/install.ps1 | iex"],
            capture_output=True, timeout=600, creationflags=NO_WINDOW,
        )
    except (OSError, subprocess.TimeoutExpired):
        pass
    return find_claude()


def auth_status() -> dict | None:
    """-> Statusdict wenn angemeldet, sonst None."""
    try:
        r = _run(["auth", "status", "--json"], timeout=30)
        data = json.loads(r.stdout)
    except (ClaudeError, ValueError):
        return None
    return data if data.get("loggedIn") else None


def login(on_url=None, timeout: int = 300) -> dict | None:
    """Öffnet den Browser zur Anmeldung und wartet auf die Bestätigung."""
    exe = _exe or find_claude()
    if not exe:
        return None
    proc = subprocess.Popen(
        [exe, "auth", "login", "--claudeai"],
        stdin=subprocess.DEVNULL, stdout=subprocess.PIPE, stderr=subprocess.STDOUT,
        text=True, encoding="utf-8", errors="replace", env=_env(), creationflags=NO_WINDOW,
    )
    import threading

    def reader():
        for line in proc.stdout:
            m = re.search(r"https://\S+", line)
            if m and on_url:
                on_url(m.group(0))

    threading.Thread(target=reader, daemon=True).start()
    try:
        proc.wait(timeout=timeout)
    except subprocess.TimeoutExpired:
        proc.kill()
    return auth_status()


_AUTH_RE = re.compile(r"not logged in|/login|please run .*login|authenticat|credential|invalid api key|\b401\b|oauth", re.I)


def ask(prompt: str, schema: dict, model: str = "haiku", read_dir: str | None = None, timeout: int = 300) -> dict:
    """Stellt eine Anfrage, erzwingt JSON nach schema. read_dir: Ordner, dessen Dateien Claude lesen darf."""
    args = ["-p", "--output-format", "json", "--json-schema", json.dumps(schema, separators=(",", ":")),
            "--model", model, "--no-session-persistence", "--safe-mode", "--disable-slash-commands"]
    if read_dir:
        args += ["--tools", "Read", "--allowedTools", "Read"]
    else:
        args += ["--tools", ""]
    r = _run(args, input_text=prompt, timeout=timeout, cwd=read_dir)
    out = (r.stdout or "").strip()
    try:
        data = json.loads(out)
    except ValueError:
        data = None
    text = (data or {}).get("result") or out or r.stderr or ""
    if (data is None or data.get("is_error") or r.returncode != 0):
        if _AUTH_RE.search(text) or _AUTH_RE.search(r.stderr or ""):
            raise ClaudeError("Nicht bei Claude angemeldet.", "auth")
        if data is None or r.returncode != 0:
            raise ClaudeError((r.stderr or text or "Claude-Fehler").strip()[:400], "transient")
        raise ClaudeError(str(text)[:400], "transient")
    so = data.get("structured_output")
    if not isinstance(so, dict):
        raise ClaudeError("Claude lieferte keine verwertbare Antwort.", "bad")
    return so


_PING = {"type": "object", "properties": {"ok": {"type": "boolean"}}, "required": ["ok"]}


def ping(model: str = "haiku") -> None:
    """Kurze Testanfrage mit einem bestimmten Modell (wirft ClaudeError)."""
    ask('Antworte mit {"ok": true}.', _PING, model, timeout=90)


def test_connection() -> None:
    """Prüft eine echte Anfrage. Behebt auf frischen Rechnern fehlendes Git (Claude Code unter Windows)."""
    global _git_bash
    try:
        ask('Antworte mit {"ok": true}.', _PING, timeout=120)
        return
    except ClaudeError as e:
        if e.kind == "auth" or not re.search(r"git[- ]?bash|bash\.exe|git for windows", str(e), re.I):
            raise
    # Git for Windows fehlt -> per winget nachinstallieren
    try:
        subprocess.run(
            ["winget", "install", "--id", "Git.Git", "-e", "--silent",
             "--accept-package-agreements", "--accept-source-agreements"],
            capture_output=True, timeout=900, creationflags=NO_WINDOW,
        )
    except (OSError, subprocess.TimeoutExpired):
        pass
    for p in (r"C:\Program Files\Git\bin\bash.exe", r"C:\Program Files (x86)\Git\bin\bash.exe"):
        if os.path.isfile(p):
            _git_bash = p
            break
    ask('Antworte mit {"ok": true}.', _PING, timeout=120)


def make_workdir() -> str:
    return tempfile.mkdtemp(prefix="ablageki_")
