"""Ablage-KI 2.0: pywebview-Fenster (WebView2) mit React/shadcn-Oberfläche + Python-Backend."""
import base64
import ctypes
import io
import json
import logging
import os
import shutil
import socket
import subprocess
import sys
import threading
import urllib.request
import uuid
from pathlib import Path

import webview

import claude_cli as cli
import sorter
import structure as st
from config import APP_NAME, Config, data_dir

VERSION = "2.0.0"
TITLE = "Ablage-KI"
NO_WINDOW = 0x08000000
RUN_KEY = r"Software\Microsoft\Windows\CurrentVersion\Run"
CONFIG_KEYS = ("root", "model", "model_struct", "content_mode", "confirm", "theme", "threshold", "rename", "watch")

logging.basicConfig(filename=data_dir() / "app.log", level=logging.INFO,
                    format="%(asctime)s %(name)s %(levelname)s %(message)s")
log = logging.getLogger("app")

STRUCT_SCHEMA = {
    "type": "object",
    "properties": {"ordner": {"type": "array", "items": {
        "type": "object",
        "properties": {"pfad": {"type": "string"}, "beschreibung": {"type": "string"}},
        "required": ["pfad", "beschreibung"],
    }}},
    "required": ["ordner"],
}

STRUCT_RULES = """Gib ALLE Ordner als flache Liste zurück. Jeder Ordner genau einmal mit vollständigem Pfad
(Trennzeichen /), Eltern vor Kindern. 'beschreibung': ein kurzer Satz (max. 15 Wörter), welche Dokumente dort
abgelegt werden – sie ist die Grundlage, nach der später automatisch einsortiert wird. Ordnernamen dürfen nicht
mit _ beginnen und keine Zeichen wie \\ : * ? " < > | enthalten. Maximal 6 Ebenen."""


def resource_dir() -> Path:
    return Path(getattr(sys, "_MEIPASS", Path(__file__).parent))


def clean_nodes(data) -> list:
    """Vom Frontend gelieferte Knoten bereinigen (Namen, leere Einträge)."""
    out = []
    for d in data or []:
        name = st.clean_name(d.get("name", ""))
        if name:
            out.append(st.Node(name, str(d.get("desc", "")).strip(), clean_nodes(d.get("children"))))
    return out


def dark_titlebar(on: bool) -> None:
    """Titelleiste des Fensters unter Windows 10/11 dunkel/hell setzen."""
    try:
        hwnd = ctypes.windll.user32.FindWindowW(None, TITLE)
        if not hwnd:
            return
        val = ctypes.c_int(1 if on else 0)
        for attr in (20, 19):
            if ctypes.windll.dwmapi.DwmSetWindowAttribute(hwnd, attr, ctypes.byref(val), 4) == 0:
                break
    except Exception:
        log.exception("Titelleiste")


class Backend:
    """Wird per js_api ans Frontend gereicht. Alle öffentlichen Methoden sind aus JS aufrufbar;
    interner Zustand ist bewusst mit _ versehen (pywebview exponiert nur öffentliche Namen)."""

    def __init__(self):
        self._cfg = Config.load()
        self._log = sorter.Log()
        self._nodes = self._load_structure()
        self._flat = st.flatten(self._nodes)
        self._engine = None
        self._window = None
        self._ready = False
        self._pending: list = []
        self._proposals: dict = {}
        self._setup_running = False
        self._account = None
        self._tmp: list = []
        self._force_quit = False
        self._drop_registered = False
        self._last_status = None

    # ------------------------------------------------------------ Hilfen
    def _emit(self, typ: str, payload=None) -> None:
        js = f"window.__ablage_emit({json.dumps(typ)},{json.dumps(payload)})"
        if not self._ready or self._window is None:
            self._pending.append(js)
            return
        try:
            self._window.evaluate_js(js)
        except Exception:
            log.exception("evaluate_js")

    def _flush(self) -> None:
        pend, self._pending = self._pending, []
        for js in pend:
            try:
                self._window.evaluate_js(js)
            except Exception:
                log.exception("evaluate_js (flush)")

    def _config_dict(self) -> dict:
        c = {k: self._cfg.values[k] for k in CONFIG_KEYS}
        c["dump"] = str(self._cfg.dump_dir)
        return c

    def _load_structure(self) -> list:
        try:
            return st.from_dict(json.loads((data_dir() / "struktur.json").read_text(encoding="utf-8")))
        except (OSError, ValueError, KeyError):
            return []

    def _store_structure(self, nodes: list) -> int:
        self._nodes = nodes
        (data_dir() / "struktur.json").write_text(json.dumps(st.to_dict(nodes), ensure_ascii=False, indent=1),
                                                  encoding="utf-8")
        self._flat = st.flatten(nodes)
        if self._engine:
            self._engine.check_now()
        return len(self._flat)

    def _log_entries(self) -> list:
        with self._log.lock:
            return list(self._log.entries[-300:])

    def _emit_log(self) -> None:
        self._emit("log", {"entries": self._log_entries()})

    def _bg(self, fn) -> None:
        def run():
            try:
                fn()
            except Exception:
                log.exception("Hintergrundaufgabe")
        threading.Thread(target=run, daemon=True).start()

    def _dialog(self, kind, **kw):
        return self._window.create_file_dialog(kind, **kw)

    def _img_info(self, path: str) -> dict:
        p = Path(path)
        if p.suffix.lower() not in sorter.IMG_EXT:
            return {"ok": False, "error": "Bitte ein Bild im Format PNG, JPG, GIF oder WEBP wählen."}
        try:
            from PIL import Image
            with Image.open(p) as im:
                im.load()
                im = im.convert("RGBA" if im.mode in ("RGBA", "LA", "P") else "RGB")
                im.thumbnail((600, 600))
                buf = io.BytesIO()
                im.save(buf, "PNG")
            return {"ok": True, "path": str(p), "name": p.name,
                    "preview": "data:image/png;base64," + base64.b64encode(buf.getvalue()).decode()}
        except Exception as e:
            log.exception("Bildvorschau")
            return {"ok": False, "error": f"Das Bild konnte nicht gelesen werden: {e}"}

    # ------------------------------------------------------------ Start
    def init(self) -> dict:
        self._ready = True
        threading.Timer(0.3, self._flush).start()
        return {"config": self._config_dict(), "nodes": st.to_dict(self._nodes), "log": self._log_entries(),
                "account": self._account, "version": VERSION, "autostart": self._autostart_enabled()}

    def start_setup(self, force_login: bool = False) -> dict:
        if self._setup_running:
            return {"ok": True}
        self._setup_running = True
        threading.Thread(target=self._setup_flow, args=(bool(force_login),), daemon=True).start()
        return {"ok": True}

    def _setup_flow(self, force_login: bool) -> None:
        def step(i, state, text):
            self._emit("setup_step", {"i": i, "state": state, "text": text})
        cur = 0
        try:
            cur = 0
            step(0, "run", "Claude-Programm wird gesucht …")
            if not cli.find_claude():
                step(0, "run", "Claude wird installiert – das dauert ca. 1 Minute …")
                if not cli.install_claude():
                    raise cli.ClaudeError("Die automatische Installation von Claude hat nicht funktioniert. "
                                          "Bitte Internetverbindung prüfen und erneut versuchen.")
            step(0, "ok", "Claude-Programm ist installiert")
            cur = 1
            step(1, "run", "Anmeldung wird geprüft …")
            status = None if force_login else cli.auth_status()
            if not status:
                step(1, "run", "Der Browser öffnet sich. Bitte dort bei Claude anmelden und bestätigen …")
                status = cli.login(on_url=lambda u: self._emit("setup_url", {"url": u}))
                if not status:
                    raise cli.ClaudeError("Die Anmeldung wurde nicht abgeschlossen.")
            step(1, "ok", f"Angemeldet als {status.get('email', 'unbekannt')}")
            cur = 2
            step(2, "run", "Verbindung wird getestet …")
            cli.test_connection()
            step(2, "ok", "Verbindung funktioniert")
            self._account = status.get("email", "")
            self._start_engine()
            self._setup_running = False
            self._emit("setup_done", {"email": self._account})
        except Exception as e:
            log.exception("Einrichtung")
            self._setup_running = False
            self._emit("setup_step", {"i": cur, "state": "err", "text": "Das hat nicht geklappt"})
            self._emit("setup_failed", {"message": str(e)})

    def _start_engine(self) -> None:
        if self._engine is None:
            self._engine = sorter.Engine(self._cfg, lambda: self._flat, self._on_engine, self._log)
            self._engine.start()
            threading.Thread(target=self._ensure_shortcut, daemon=True).start()
        else:
            self._engine.check_now()

    def _ensure_shortcut(self) -> None:
        """Beim ersten Start eine Verknüpfung auf dem Desktop anlegen (nur bei der .exe)."""
        if not getattr(sys, "frozen", False) or self._cfg.values.get("shortcut_done"):
            return
        exe = sys.executable
        ps = ("$d=[Environment]::GetFolderPath('Desktop');"
              "$s=(New-Object -ComObject WScript.Shell).CreateShortcut(\"$d\\Ablage-KI.lnk\");"
              f"$s.TargetPath='{exe}';$s.WorkingDirectory='{Path(exe).parent}';$s.Save()")
        try:
            subprocess.run(["powershell", "-NoProfile", "-Command", ps], capture_output=True, timeout=30,
                           creationflags=NO_WINDOW)
            self._cfg.set(shortcut_done=True)
        except Exception:
            log.exception("Desktop-Verknüpfung")

    def _on_engine(self, kind, value) -> None:
        if kind == "status":
            level, text = value
            if (level, text) != self._last_status:  # die Engine meldet im Sekundentakt
                self._last_status = (level, text)
                self._emit("status", {"level": level, "text": text})
        elif kind == "entry":
            self._emit_log()
        elif kind == "auth":
            self._emit("auth", {})
        elif kind == "ask":
            pid = uuid.uuid4().hex
            self._proposals[pid] = value["reply"]
            self._emit("ask", {"id": pid, "file": value["file"], "target": value["target"],
                               "conf": value["conf"], "reason": value["reason"], "pos": list(value["pos"]),
                               "choices": value["choices"]})

    # ------------------------------------------------------------ Einstellungen
    def set_config(self, key: str, value) -> dict:
        if key not in CONFIG_KEYS or key == "root":
            return {"ok": False, "error": f"Unbekannte Einstellung: {key}"}
        try:
            if key in ("confirm", "rename", "watch"):
                value = bool(value)
            elif key == "threshold":
                value = float(value)
                if not 0.0 < value <= 1.0:
                    raise ValueError("Schwelle muss zwischen 0 und 1 liegen.")
            elif key == "content_mode":
                if value not in ("name", "auto", "always"):
                    raise ValueError("Unbekannter Modus.")
            elif key == "theme":
                if value not in ("dark", "light"):
                    raise ValueError("Unbekanntes Design.")
            else:  # model, model_struct
                value = str(value).strip()
                if not value:
                    raise ValueError("Modellname fehlt.")
        except (ValueError, TypeError) as e:
            return {"ok": False, "error": str(e)}
        self._cfg.set(**{key: value})
        if key == "theme":
            dark_titlebar(value == "dark")
        if key == "watch" and self._engine:
            self._engine.check_now()
        return {"ok": True, "config": self._config_dict()}

    def validate_model(self, model: str) -> dict:
        try:
            cli.ping(str(model).strip())
            return {"ok": True}
        except Exception as e:
            return {"ok": False, "error": str(e)}

    def _autostart_enabled(self) -> bool:
        try:
            import winreg
            with winreg.OpenKey(winreg.HKEY_CURRENT_USER, RUN_KEY) as k:
                winreg.QueryValueEx(k, APP_NAME)
            return True
        except OSError:
            return False

    def set_autostart(self, on: bool) -> dict:
        import winreg
        try:
            with winreg.OpenKey(winreg.HKEY_CURRENT_USER, RUN_KEY, 0, winreg.KEY_SET_VALUE) as k:
                if on:
                    if getattr(sys, "frozen", False):
                        cmd = f'"{sys.executable}" --minimiert'
                    else:
                        cmd = f'"{Path(sys.executable).with_name("pythonw.exe")}" "{Path(__file__).resolve()}" --minimiert'
                    winreg.SetValueEx(k, APP_NAME, 0, winreg.REG_SZ, cmd)
                else:
                    try:
                        winreg.DeleteValue(k, APP_NAME)
                    except OSError:
                        pass
            return {"ok": True}
        except OSError as e:
            return {"ok": False, "error": str(e)}

    # ------------------------------------------------------------ Struktur
    def save_structure(self, nodes: list) -> dict:
        return {"ok": True, "count": self._store_structure(clean_nodes(nodes))}

    def choose_image(self):
        r = self._dialog(webview.FileDialog.OPEN, file_types=("Bilder (*.png;*.jpg;*.jpeg;*.gif;*.webp)",))
        if not r:
            return None
        info = self._img_info(r[0])
        return info

    def image_from_path(self, path: str) -> dict:
        return self._img_info(path)

    def image_from_data(self, name: str, data_url: str) -> dict:
        try:
            head, _, b64 = data_url.partition(",")
            ext = {"image/png": ".png", "image/jpeg": ".jpg", "image/gif": ".gif", "image/webp": ".webp"}.get(
                head.split(";")[0].replace("data:", ""), ".png")
            d = cli.make_workdir()
            self._tmp.append(d)
            p = Path(d) / (st.safe_filename(Path(name or "zwischenablage").stem) + ext)
            p.write_bytes(base64.b64decode(b64))
            return self._img_info(str(p))
        except Exception as e:
            log.exception("Bild aus Zwischenablage")
            return {"ok": False, "error": str(e)}

    def _structure_job(self, prompt: str, image: str | None) -> None:
        self._emit("struct_busy", {"on": True, "text": "Claude arbeitet … (ca. 10–40 Sekunden)"})
        work = None
        try:
            if image:
                work = cli.make_workdir()
                bild = "bild" + Path(image).suffix.lower()
                shutil.copy2(image, Path(work) / bild)
                prompt = prompt.replace("{BILD}", bild)
            out = cli.ask(prompt, STRUCT_SCHEMA, self._cfg.model_struct, read_dir=work, timeout=420)
            nodes = st.from_flat((o.get("pfad", ""), o.get("beschreibung", "")) for o in out.get("ordner", []))
            if not nodes:
                raise cli.ClaudeError("Claude hat keine Ordner erkannt. Bitte Bild/Beschreibung genauer angeben.")
            self._emit("struct_busy", {"on": False, "text": ""})
            self._emit("struct_result", {"nodes": st.to_dict(nodes)})
        except Exception as e:
            log.exception("Struktur-Erstellung")
            self._emit("struct_busy", {"on": False, "text": ""})
            self._emit("struct_error", {"message": str(e), "auth": getattr(e, "kind", "") == "auth"})
        finally:
            if work:
                shutil.rmtree(work, ignore_errors=True)

    def generate_structure(self, wish: str, image_path) -> dict:
        wish = (wish or "").strip()
        if image_path:
            prompt = ("Du planst die Ordnerstruktur für eine Dokumentenablage.\n"
                      "Lies mit dem Read-Tool die Datei {BILD}. Sie zeigt die gewünschte Ordnerstruktur. Übernimm "
                      "sie so genau wie möglich (Namen, Hierarchie, Reihenfolge) und erfinde nichts Wesentliches "
                      "dazu.\n")
            if wish:
                prompt += f"Zusätzliche Wünsche des Nutzers: {wish}\n"
        elif wish:
            prompt = ("Du planst die Ordnerstruktur für eine Dokumentenablage. Entwirf anhand dieser Beschreibung "
                      f"eine übersichtliche, praxistaugliche Struktur (8–15 Hauptordner, höchstens 4 Ebenen):\n{wish}\n")
        else:
            return {"ok": False, "error": "Bitte ein Bild wählen oder kurz beschreiben, welche Ordner Sie brauchen."}
        prompt += STRUCT_RULES
        self._bg(lambda: self._structure_job(prompt, image_path or None))
        return {"ok": True}

    def change_structure(self, nodes: list, wish: str) -> dict:
        cur = "\n".join(f"{p} — {d}" if d else p for p, d in st.flatten(clean_nodes(nodes)))
        prompt = (f"Das ist die aktuelle Ordnerstruktur einer Dokumentenablage (Pfad — Beschreibung):\n{cur}\n\n"
                  f"Ändere sie nach diesem Wunsch: {wish}\nÜbernimm alles Unveränderte unverändert. "
                  "Gib die komplette neue Struktur zurück.\n" + STRUCT_RULES)
        self._bg(lambda: self._structure_job(prompt, None))
        return {"ok": True}

    def scan_existing(self) -> dict:
        nodes = st.scan_dir(self._cfg.root_dir)
        if not nodes:
            return {"ok": False, "error": f"Im Hauptordner {self._cfg.root} wurden keine Unterordner gefunden."}
        return {"ok": True, "nodes": st.to_dict(nodes)}

    def plan_folders(self) -> dict:
        new, existing = st.plan(self._cfg.root_dir, self._nodes)
        return {"new": new, "existing": existing}

    def create_folders(self) -> dict:
        self._cfg.root_dir.mkdir(parents=True, exist_ok=True)
        made, errors = st.create(self._cfg.root_dir, self._nodes)
        for d in st.SYSTEM_DIRS:
            (self._cfg.root_dir / d).mkdir(exist_ok=True)
        return {"made": made, "errors": [list(e) for e in errors]}

    # ------------------------------------------------------------ Ordner, Dateien
    def choose_root(self):
        r = self._dialog(webview.FileDialog.FOLDER, directory=str(self._cfg.root_dir))
        if not r:
            return None
        self._cfg.set(root=str(Path(r[0])))
        return self._config_dict()

    def choose_dump(self):
        r = self._dialog(webview.FileDialog.FOLDER, directory=str(self._cfg.dump_dir))
        if not r:
            return None
        self._cfg.set(dump=str(Path(r[0])))
        if self._engine:
            self._engine.check_now()
        return self._config_dict()

    def open_path(self, which: str) -> dict:
        p = self._cfg.dump_dir if which == "dump" else self._cfg.root_dir
        try:
            p.mkdir(parents=True, exist_ok=True)
            os.startfile(str(p))
            return {"ok": True}
        except OSError as e:
            return {"ok": False, "error": str(e)}

    def choose_files(self) -> dict:
        r = self._dialog(webview.FileDialog.OPEN, allow_multiple=True)
        if not r:
            return {"ok": True, "count": 0}
        return self.add_to_dump(list(r))

    def add_to_dump(self, paths: list) -> dict:
        dump = self._cfg.dump_dir
        items = [Path(p) for p in paths]

        def work():
            dump.mkdir(parents=True, exist_ok=True)
            n = 0
            for p in items:
                try:
                    if p.is_dir():
                        shutil.copytree(p, sorter.unique_path(dump, p.name))
                    elif p.is_file():
                        shutil.copy2(p, sorter.unique_path(dump, p.name))
                    else:
                        continue
                    n += 1
                except OSError as e:
                    self._emit("toast", {"kind": "error", "text": f"„{p.name}“ konnte nicht kopiert werden: {e}"})
            if n:
                self._emit("toast", {"kind": "success",
                                     "text": f"{n} Element(e) in den Dump-Ordner gelegt – Claude sortiert gleich ein."})
            if self._engine:
                self._engine.check_now()

        self._bg(work)
        return {"ok": True, "count": len(items)}

    # ------------------------------------------------------------ Protokoll
    def log_undo(self, id: str) -> dict:
        e = self._log.get(id)
        if not e:
            return {"ok": False, "error": "Eintrag nicht gefunden."}
        err = sorter.undo(self._log, e)
        self._emit_log()
        return {"ok": False, "error": err} if err else {"ok": True}

    def log_assign(self, id: str, path: str) -> dict:
        e = self._log.get(id)
        if not e:
            return {"ok": False, "error": "Eintrag nicht gefunden."}
        err = sorter.assign(self._log, e, self._cfg.root_dir, path)
        self._emit_log()
        return {"ok": False, "error": err} if err else {"ok": True}

    def log_show(self, id: str) -> dict:
        e = self._log.get(id)
        if e and Path(e["nach"]).exists():
            os.startfile(str(Path(e["nach"]).parent))
            return {"ok": True}
        return {"ok": False, "error": "Die Datei liegt nicht mehr am Zielort."}

    def check_now(self) -> dict:
        if self._engine:
            self._engine.check_now()
        return {"ok": True}

    # ------------------------------------------------------------ Rückfrage
    def answer_proposal(self, id: str, value) -> dict:
        q = self._proposals.pop(id, None)
        if q is not None:
            q.put(value)
        return {"ok": q is not None}

    def proposal_never_ask(self, id: str, value) -> dict:
        self._cfg.set(confirm=False)
        self._emit("config", {"config": self._config_dict()})
        return self.answer_proposal(id, value)

    # ------------------------------------------------------------ Fenster
    def close_action(self, action: str) -> dict:
        if action == "background" and self._window:
            self._window.minimize()
        elif action == "quit":
            self._quit()
        return {"ok": True}

    def _quit(self) -> None:
        self._force_quit = True
        for q in list(self._proposals.values()):
            q.put(False)
        if self._engine:
            self._engine.stop()
        for d in self._tmp:
            shutil.rmtree(d, ignore_errors=True)
        if self._window:
            self._window.destroy()

    def _on_closing(self):
        if self._force_quit or not self._ready or not self._cfg.watch or self._engine is None or self._setup_running:
            self._quit_cleanup()
            return True
        self._emit("close_request", {})
        return False  # Fenster bleibt, das Frontend fragt nach

    def _quit_cleanup(self) -> None:
        if self._engine:
            self._engine.stop()
        for d in self._tmp:
            shutil.rmtree(d, ignore_errors=True)

    def _on_loaded(self) -> None:
        if self._drop_registered:
            return
        self._drop_registered = True
        from webview.dom import DOMEventHandler

        def on_drop(e):
            files = (e.get("dataTransfer") or {}).get("files") or []
            paths = [f["pywebviewFullPath"] for f in files if f.get("pywebviewFullPath")]
            if paths:
                self._emit("files_dropped", {"paths": paths})

        def noop(e):
            pass

        doc = self._window.dom.document
        doc.events.dragenter += DOMEventHandler(noop, True, True)
        doc.events.dragstart += DOMEventHandler(noop, True, True)
        doc.events.dragover += DOMEventHandler(noop, True, True, debounce=500)
        doc.events.drop += DOMEventHandler(on_drop, True, True)

    def _on_shown(self) -> None:
        dark_titlebar(self._cfg.theme != "light")


def webview2_installed() -> bool:
    import winreg
    guid = r"{F3017226-FE2A-4295-8BDF-00C3A9A7E4C5}"
    for hive, sub in ((winreg.HKEY_LOCAL_MACHINE, rf"SOFTWARE\WOW6432Node\Microsoft\EdgeUpdate\Clients\{guid}"),
                      (winreg.HKEY_LOCAL_MACHINE, rf"SOFTWARE\Microsoft\EdgeUpdate\Clients\{guid}"),
                      (winreg.HKEY_CURRENT_USER, rf"Software\Microsoft\EdgeUpdate\Clients\{guid}")):
        try:
            with winreg.OpenKey(hive, sub) as k:
                if winreg.QueryValueEx(k, "pv")[0] not in ("", "0.0.0.0"):
                    return True
        except OSError:
            continue
    return False


def ensure_webview2() -> None:
    """Die Oberfläche braucht Microsofts WebView2 (auf Windows 10/11 praktisch immer vorhanden)."""
    if webview2_installed():
        return
    ctypes.windll.user32.MessageBoxW(
        0, "Ablage-KI installiert jetzt eine Microsoft-Komponente (WebView2). Das dauert etwa eine Minute.",
        TITLE, 0x40)
    tmp = Path(os.environ.get("TEMP", ".")) / "MicrosoftEdgeWebview2Setup.exe"
    urllib.request.urlretrieve("https://go.microsoft.com/fwlink/p/?LinkId=2124703", tmp)
    subprocess.run([str(tmp), "/silent", "/install"], timeout=600, creationflags=NO_WINDOW)


def main() -> None:
    try:
        ctypes.windll.shcore.SetProcessDpiAwareness(1)
    except Exception:
        pass
    lock = socket.socket()
    try:
        lock.bind(("127.0.0.1", 47613))  # nur eine Instanz
    except OSError:
        ctypes.windll.user32.MessageBoxW(0, "Ablage-KI läuft bereits (siehe Taskleiste).", TITLE, 0x40)
        return
    try:
        ensure_webview2()
    except Exception:
        log.exception("WebView2")
        ctypes.windll.user32.MessageBoxW(
            0, "Die Komponente „Microsoft WebView2“ konnte nicht installiert werden.\n"
               "Bitte von https://developer.microsoft.com/microsoft-edge/webview2/ installieren.", TITLE, 0x10)
        return

    backend = Backend()
    dark = backend._cfg.theme != "light"
    index = resource_dir() / "web" / "dist" / "index.html"
    window = webview.create_window(
        TITLE, url=str(index), js_api=backend, width=1200, height=820, min_size=(1000, 640),
        background_color="#09090b" if dark else "#ffffff", minimized="--minimiert" in sys.argv, text_select=False)
    backend._window = window
    window.events.closing += backend._on_closing
    window.events.loaded += backend._on_loaded
    window.events.shown += backend._on_shown
    port = os.environ.get("ABLAGE_DEBUG_PORT")
    if port:
        os.environ["WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS"] = f"--remote-debugging-port={port}"
    webview.start(http_server=True, debug=False)
    backend._quit_cleanup()


if __name__ == "__main__":
    main()
