"""Ablage-KI: Ordnerstruktur erstellen + Dump-Ordner automatisch einsortieren (Claude)."""
import ctypes
import json
import logging
import os
import queue
import shutil
import socket
import subprocess
import sys
import threading
import tkinter as tk
from pathlib import Path
from tkinter import filedialog, ttk

import claude_cli as cli
import sorter
import structure as st
import ui_kit as ui
from config import APP_NAME, Config, data_dir
from ui_kit import C, px

logging.basicConfig(filename=data_dir() / "app.log", level=logging.INFO,
                    format="%(asctime)s %(name)s %(levelname)s %(message)s")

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

MODEL_PRESETS = {"Haiku – schnell & günstig": "haiku", "Sonnet – ausgewogen": "sonnet",
                 "Opus – am genauesten": "opus"}
CONTENT_MODES = {"Nur Dateiname und Titel": "name",
                 "Dateiname – bei Unsicherheit auch Inhalt": "auto",
                 "Immer auch den Inhalt lesen": "always"}
CONTENT_HINTS = {
    "name": "Nur der Dateiname wird an Claude gesendet. Der Inhalt Ihrer Dokumente bleibt auf Ihrem Rechner.",
    "auto": "Claude sieht zuerst nur den Dateinamen. Reicht das nicht, liest er bei dieser Datei auch den Inhalt.",
    "always": "Claude bekommt immer Dateiname und Textauszug (bei Scans und Bildern das Bild). Beste Treffer.",
}
LEVELS = {"Vorsichtig – im Zweifel nachfragen": 0.9, "Normal": 0.8, "Mutig – möglichst alles sortieren": 0.6}
STATUS_COLORS = {"ok": "success", "busy": "info", "warn": "warning", "error": "destructive", "off": "muted"}
ICONS = {"wait": "○", "run": "…", "ok": "✓", "err": "✗"}
ICON_COLORS = {"wait": "muted", "run": "info", "ok": "success", "err": "destructive"}
NO_WINDOW = 0x08000000


def label_for(model: str) -> str:
    return next((k for k, v in MODEL_PRESETS.items() if v == model), model)


def key_for(mapping: dict, value, default=None):
    return next((k for k, v in mapping.items() if v == value), default or next(iter(mapping)))


class App:
    def __init__(self, tk_root: tk.Tk, minimized: bool = False):
        self.tk = tk_root
        self.cfg = Config.load()
        ui.set_theme(self.cfg.theme)
        ui.init(tk_root)
        self.toast = ui.Toast(tk_root)
        self.protocol = sorter.Log()
        self.q: queue.Queue = queue.Queue()
        self.engine: sorter.Engine | None = None
        self.setup_running = False
        self.image_path: str | None = None
        self.photo = None
        self.tmp_dirs: list = []
        self.iid2node: dict = {}
        self.node2iid: dict = {}
        self.nodes = self.load_structure()
        self.flat = st.flatten(self.nodes)

        tk_root.title("Ablage-KI")
        sw, sh = tk_root.winfo_screenwidth(), tk_root.winfo_screenheight()
        w, h = min(px(1120), sw - px(40)), min(px(800), sh - px(90))
        tk_root.geometry(f"{w}x{h}+{max(0, (sw - w) // 2)}+{max(0, (sh - h) // 3)}")
        tk_root.minsize(min(px(1040), w), min(px(600), h))
        ui.style_window(tk_root)
        tk_root.protocol("WM_DELETE_WINDOW", self.on_close)
        self.build_setup()
        self.build_main()
        self.tk.bind_all("<Control-v>", self.on_ctrl_v)
        try:
            ui.enable_file_drop(tk_root, self.on_drop)
        except Exception:
            logging.exception("Drag & Drop nicht verfügbar")
        self.tk.after(100, self.pump)
        self.start_setup()
        if minimized:
            tk_root.iconify()

    # ------------------------------------------------------------ Grundgerüst
    def ui(self, fn, *a):
        self.q.put((fn, a))

    def pump(self):
        try:
            while True:
                fn, a = self.q.get_nowait()
                try:
                    fn(*a)
                except Exception:
                    logging.exception("UI-Fehler")
        except queue.Empty:
            pass
        self.tk.after(100, self.pump)

    def bg(self, fn, ok=None, err=None):
        def run():
            try:
                r = fn()
            except Exception as e:
                logging.exception("Hintergrundaufgabe")
                self.ui(err or self.show_error, e)
                return
            if ok:
                self.ui(ok, r)
        threading.Thread(target=run, daemon=True).start()

    def show_error(self, e):
        ui.error(self.tk, "Das hat nicht geklappt", str(e))

    def on_close(self):
        if self.cfg.watch and self.main.winfo_ismapped():
            a = ui.ask_buttons(self.tk, "Programm beenden?",
                               "Soll Ablage-KI im Hintergrund weiterlaufen? Dann werden neue Dateien im "
                               "Dump-Ordner weiter einsortiert.",
                               [("Abbrechen", "outline", None), ("Beenden", "outline", "quit"),
                                ("Im Hintergrund weiterlaufen", "default", "min")], cancel_value=None)
            if a is None:
                return
            if a == "min":
                self.tk.iconify()
                return
        if self.engine:
            self.engine.stop()
        for d in self.tmp_dirs:
            shutil.rmtree(d, ignore_errors=True)
        self.tk.destroy()

    # ------------------------------------------------------------ Einrichtung (erster Start)
    def build_setup(self):
        self.setup = tk.Frame(self.tk, bg=C["bg"])
        card = ui.Card(self.setup, "Willkommen bei Ablage-KI",
                       "Das Programm richtet sich jetzt selbst ein. Sie müssen nur im Browser die Anmeldung bei "
                       "Claude bestätigen.", pad=28)
        card.pack(expand=True, ipadx=px(10))
        b = card.body
        self.step_icons, self.step_texts = [], []
        for t in ("Claude-Programm", "Anmeldung bei Claude", "Verbindung testen"):
            row = tk.Frame(b, bg=C["bg"])
            row.pack(anchor="w", pady=px(6), fill="x")
            ic = ui.Label(row, ICONS["wait"], size=14, w="bold", fg=C["muted"], width=3)
            ic.pack(side="left")
            tx = ui.Label(row, t, size=11, wrap=520)
            tx.pack(side="left")
            self.step_icons.append(ic)
            self.step_texts.append(tx)
        self.setup_hint = ui.Label(b, "", wrap=560, fg=C["destructive"])
        self.setup_hint.pack(anchor="w", pady=(px(16), px(4)))
        self.setup_link = ui.Entry(b, width=70)
        self.setup_retry = ui.Button(b, "Erneut versuchen", command=self.start_setup, size="lg")
        self.cur_step = 0

    def set_step(self, i, state, text):
        self.cur_step = i
        self.step_icons[i].config(text=ICONS[state], fg=C[ICON_COLORS[state]])
        self.step_texts[i].config(text=text)

    def start_setup(self, force_login: bool = False):
        if self.setup_running:
            return
        self.setup_running = True
        self.main.pack_forget()
        self.setup.pack(fill="both", expand=True)
        self.setup_retry.pack_forget()
        self.setup_link.pack_forget()
        self.setup_hint.config(text="")
        for i, t in enumerate(("Claude-Programm", "Anmeldung bei Claude", "Verbindung testen")):
            self.set_step(i, "wait", t)
        threading.Thread(target=self.setup_flow, args=(force_login,), daemon=True).start()

    def setup_flow(self, force_login):
        step = lambda i, s, t: self.ui(self.set_step, i, s, t)
        try:
            step(0, "run", "Claude-Programm wird gesucht …")
            if not cli.find_claude():
                step(0, "run", "Claude wird installiert – das dauert ca. 1 Minute …")
                if not cli.install_claude():
                    raise cli.ClaudeError("Die automatische Installation von Claude hat nicht funktioniert. "
                                          "Bitte Internetverbindung prüfen und erneut versuchen.")
            step(0, "ok", "Claude-Programm ist installiert")
            step(1, "run", "Anmeldung wird geprüft …")
            status = None if force_login else cli.auth_status()
            if not status:
                step(1, "run", "Der Browser öffnet sich. Bitte dort bei Claude anmelden und bestätigen …")
                status = cli.login(on_url=lambda u: self.ui(self.show_login_url, u))
                if not status:
                    raise cli.ClaudeError("Die Anmeldung wurde nicht abgeschlossen.")
            step(1, "ok", f"Angemeldet als {status.get('email', 'unbekannt')}")
            step(2, "run", "Verbindung wird getestet …")
            cli.test_connection()
            step(2, "ok", "Verbindung funktioniert")
            self.ui(self.setup_done, status)
        except Exception as e:
            logging.exception("Einrichtung")
            self.ui(self.setup_failed, str(e))

    def show_login_url(self, url):
        self.setup_hint.config(text="Falls sich der Browser nicht öffnet, diesen Link dort einfügen:",
                               fg=C["muted"])
        self.setup_link.delete(0, "end")
        self.setup_link.insert(0, url)
        self.setup_link.pack(anchor="w", after=self.setup_hint)

    def setup_failed(self, msg):
        self.setup_running = False
        self.set_step(self.cur_step, "err", self.step_texts[self.cur_step].cget("text"))
        self.setup_hint.config(text=msg, fg=C["destructive"])
        self.setup_retry.pack(anchor="w", pady=px(12))

    def setup_done(self, status):
        self.setup_running = False
        self.acct_label.config(text=status.get("email", ""))
        self.setup.pack_forget()
        self.main.pack(fill="both", expand=True, padx=px(28), pady=px(20))
        if self.engine is None:
            self.engine = sorter.Engine(self.cfg, lambda: self.flat, lambda k, v: self.ui(self.on_engine, k, v),
                                        self.protocol)
            self.engine.start()
            threading.Thread(target=self.ensure_shortcut, daemon=True).start()
        else:
            self.engine.check_now()
        self.tabs.select(self.tab2 if self.flat else self.tab1)

    def ensure_shortcut(self):
        """Beim ersten Start eine Verknüpfung auf dem Desktop anlegen (nur bei der .exe)."""
        if not getattr(sys, "frozen", False) or self.cfg.values.get("shortcut_done"):
            return
        exe = sys.executable
        ps = ("$d=[Environment]::GetFolderPath('Desktop');"
              "$s=(New-Object -ComObject WScript.Shell).CreateShortcut(\"$d\\Ablage-KI.lnk\");"
              f"$s.TargetPath='{exe}';$s.WorkingDirectory='{Path(exe).parent}';$s.Save()")
        try:
            subprocess.run(["powershell", "-NoProfile", "-Command", ps], capture_output=True, timeout=30,
                           creationflags=NO_WINDOW)
            self.cfg.set(shortcut_done=True)
        except Exception:
            logging.exception("Desktop-Verknüpfung")

    # ------------------------------------------------------------ Hauptfenster
    def build_main(self):
        self.main = tk.Frame(self.tk, bg=C["bg"])
        head = tk.Frame(self.main, bg=C["bg"])
        head.pack(fill="x")
        ui.Label(head, "Ablage-KI", size=18, w="bold").pack(side="left")
        ui.Label(head, "Dokumente automatisch einsortieren", muted=True).pack(side="left", padx=(px(12), 0),
                                                                              pady=(px(6), 0))
        self.tabs = ui.Tabs(self.main)
        self.tabs.pack(fill="both", expand=True, pady=(px(12), 0))
        self.tab1 = self.tabs.add("1   Ordnerstruktur erstellen")
        self.tab2 = self.tabs.add("2   Sortieren & Einstellungen")
        self.build_tab1()
        self.build_tab2()
        self.refresh_tree()
        self.refresh_log()
        self.tabs.select(self.tab1)

    # ---------------- Tab 1
    def build_tab1(self):
        t = self.tab1
        bottom = tk.Frame(t, bg=C["bg"])
        bottom.pack(side="bottom", fill="x", pady=(px(12), 0))
        self.count_label = ui.Label(bottom, "", muted=True)
        self.count_label.pack(side="left")
        self.create_btn = ui.Button(bottom, "Ordner jetzt anlegen  →", self.create_folders, size="lg")
        self.create_btn.pack(side="right")

        row = tk.Frame(t, bg=C["bg"])
        row.pack(fill="x")
        ui.Label(row, "Hauptordner", w="medium").pack(side="left")
        self.root_var = tk.StringVar(value=self.cfg.root)
        ui.Entry(row, textvariable=self.root_var, state="readonly").pack(side="left", fill="x", expand=True,
                                                                         padx=px(10))
        ui.Button(row, "Ändern …", self.choose_root, variant="outline").pack(side="left")

        cols = tk.Frame(t, bg=C["bg"])
        cols.pack(fill="both", expand=True, pady=(px(12), 0))

        # links: Struktur vorgeben
        left = tk.Frame(cols, bg=C["bg"], width=px(360))
        left.pack(side="left", fill="y")
        left.pack_propagate(False)
        c1 = ui.Card(left, "1 · Struktur vorgeben", "Bild oder Beschreibung – Claude baut daraus die Ordner.")
        c1.pack(fill="both", expand=True)
        scroll = ui.ScrollFrame(c1.body, 330)
        scroll.pack(fill="both", expand=True)
        b = scroll.inner
        self.drop1 = ui.DropZone(b, "Bild hierher ziehen oder klicken",
                                 "Screenshot, Foto oder Export einer Ordnerstruktur (PNG, JPG)",
                                 command=self.choose_image, height=120)
        self.drop1.pack(fill="x")
        r1 = tk.Frame(b, bg=C["bg"])
        r1.pack(fill="x", pady=(px(8), 0))
        ui.Button(r1, "Aus Zwischenablage (Strg+V)", self.paste_image, variant="outline", size="sm").pack(side="left")
        self.img_remove = ui.Button(r1, "Bild entfernen", self.clear_image, variant="ghost", size="sm")
        ui.Label(b, "Beschreibung oder Wünsche (optional)", size=9, w="medium").pack(anchor="w", pady=(px(14), px(4)))
        self.wish = ui.TextArea(b, 3)
        self.wish.pack(fill="x")
        ui.Label(b, "z. B. „Ingenieurbüro – Projekte nach Jahr, dazu Personal und Buchhaltung“", muted=True, size=9,
                 wrap=320).pack(anchor="w", pady=(px(4), 0))
        self.gen_btn = ui.Button(b, "Struktur von Claude erstellen lassen", self.generate, size="lg")
        self.gen_btn.pack(fill="x", pady=(px(14), 0))
        r2 = tk.Frame(b, bg=C["bg"])
        r2.pack(fill="x", pady=(px(8), 0))
        self.spinner = ui.Spinner(r2, 16)
        self.gen_status = ui.Label(r2, "", muted=True, size=9, wrap=300)
        self.gen_status.pack(side="left", padx=(px(6), 0))
        ui.Button(b, "Vorhandene Ordner einlesen", self.scan_existing, variant="secondary").pack(
            fill="x", pady=(px(10), 0))

        # rechts: Struktur prüfen
        right = tk.Frame(cols, bg=C["bg"])
        right.pack(side="left", fill="both", expand=True, padx=(px(16), 0))
        c2 = ui.Card(right, "2 · Prüfen und anpassen",
                     "Doppelklick zum Umbenennen. Die Beschreibungen steuern später das Sortieren.")
        c2.pack(fill="both", expand=True)
        b2 = c2.body
        r3 = tk.Frame(b2, bg=C["bg"])
        r3.pack(side="bottom", fill="x", pady=(px(12), 0))
        ui.Label(r3, "Änderungswunsch an Claude", w="medium").pack(side="left")
        self.change_var = tk.StringVar()
        e = ui.Entry(r3, textvariable=self.change_var)
        e.pack(side="left", fill="x", expand=True, padx=px(10))
        e.bind("<Return>", lambda ev: self.apply_change())
        self.change_btn = ui.Button(r3, "Anwenden", self.apply_change, variant="secondary")
        self.change_btn.pack(side="left")
        bar = tk.Frame(b2, bg=C["bg"])
        bar.pack(side="top", fill="x", pady=(px(4), px(10)))
        self.tree_actions = {}
        for key, text, cmd, needs_sel in (
                ("child", "+ Unterordner", self.add_child, False), ("sib", "+ Ordner", self.add_sibling, False),
                ("ren", "Umbenennen", self.rename_node, True), ("desc", "Beschreibung", self.edit_desc, True),
                ("up", "▲", lambda: self.move_node(-1), True), ("down", "▼", lambda: self.move_node(1), True),
                ("del", "Löschen", self.delete_node, True)):
            btn = ui.Button(bar, text, cmd, variant="outline", size="sm")
            btn.pack(side="left", padx=(0, px(6)))
            self.tree_actions[key] = (btn, needs_sel)
        frame, self.tree = ui.Tree(b2, columns=("desc",), selectmode="browse", height=5)
        self.tree.heading("#0", text="Ordner", anchor="w")
        self.tree.heading("desc", text="Hier gehört hinein", anchor="w")
        self.tree.column("#0", width=px(260))
        self.tree.column("desc", width=px(360))
        frame.pack(fill="both", expand=True)
        self.tree_empty = ui.EmptyState(frame, "Noch keine Ordner",
                                        "Links ein Bild oder eine Beschreibung angeben – oder mit „+ Unterordner“ "
                                        "von Hand beginnen.")
        self.tree.bind("<Double-1>", lambda e: self.rename_node())
        self.tree.bind("<Delete>", lambda e: self.delete_node())
        self.tree.bind("<<TreeviewSelect>>", lambda e: self.update_tree_buttons())

    def update_tree_buttons(self):
        has = self.selected() is not None
        for btn, needs in self.tree_actions.values():
            btn.configure(state="normal" if (has or not needs) else "disabled")

    # ---- Struktur-Daten
    def load_structure(self):
        try:
            return st.from_dict(json.loads((data_dir() / "struktur.json").read_text(encoding="utf-8")))
        except (OSError, ValueError, KeyError):
            return []

    def save_structure(self):
        (data_dir() / "struktur.json").write_text(json.dumps(st.to_dict(self.nodes), ensure_ascii=False, indent=1),
                                                  encoding="utf-8")
        self.flat = st.flatten(self.nodes)
        if self.engine:
            self.engine.check_now()

    def refresh_tree(self, select=None):
        self.tree.delete(*self.tree.get_children())
        self.iid2node.clear()
        self.node2iid.clear()

        def add(parent, nodes):
            for n in nodes:
                iid = self.tree.insert(parent, "end", text=n.name, values=(n.desc,), open=True)
                self.iid2node[iid] = n
                self.node2iid[id(n)] = iid
                add(iid, n.children)

        add("", self.nodes)
        if select is not None and id(select) in self.node2iid:
            iid = self.node2iid[id(select)]
            self.tree.selection_set(iid)
            self.tree.see(iid)
        self.tree_empty.show(not self.nodes)
        self.create_btn.configure(state="normal" if self.flat else "disabled")
        self.count_label.config(text=f"{len(self.flat)} Ordner in der Struktur" if self.flat else
                                "Noch keine Ordnerstruktur")
        self.update_tree_buttons()

    def selected(self):
        sel = self.tree.selection()
        return self.iid2node.get(sel[0]) if sel else None

    def siblings(self, node):
        def find(lst):
            if node in lst:
                return lst
            for n in lst:
                r = find(n.children)
                if r is not None:
                    return r
            return None
        return find(self.nodes)

    def changed(self, select=None):
        self.save_structure()
        self.refresh_tree(select)

    def add_child(self):
        parent = self.selected()
        name = st.clean_name(ui.prompt(self.tk, "Neuer Ordner", "Name des neuen Ordners", ok="Anlegen") or "")
        if not name:
            return
        n = st.Node(name)
        (parent.children if parent else self.nodes).append(n)
        self.changed(n)

    def add_sibling(self):
        cur = self.selected()
        name = st.clean_name(ui.prompt(self.tk, "Neuer Ordner", "Name des neuen Ordners", ok="Anlegen") or "")
        if not name:
            return
        n = st.Node(name)
        (self.siblings(cur) if cur else self.nodes).append(n)
        self.changed(n)

    def rename_node(self):
        n = self.selected()
        if not n:
            return
        name = st.clean_name(ui.prompt(self.tk, "Umbenennen", "Neuer Name", initial=n.name, ok="Speichern") or "")
        if name:
            n.name = name
            self.changed(n)

    def edit_desc(self):
        n = self.selected()
        if not n:
            return
        d = ui.prompt(self.tk, "Beschreibung", f"Was gehört in „{n.name}“?", initial=n.desc, ok="Speichern")
        if d is not None:
            n.desc = d.strip()
            self.changed(n)

    def move_node(self, delta):
        n = self.selected()
        if not n:
            return
        lst = self.siblings(n)
        i = lst.index(n)
        j = i + delta
        if 0 <= j < len(lst):
            lst[i], lst[j] = lst[j], lst[i]
            self.changed(n)

    def delete_node(self):
        n = self.selected()
        if not n:
            return
        if n.children and not ui.confirm(
                self.tk, "Ordner entfernen?",
                f"„{n.name}“ und alle Unterordner aus der Struktur entfernen? Bereits angelegte Ordner auf der "
                "Festplatte bleiben unberührt.", ok="Entfernen", danger=True):
            return
        self.siblings(n).remove(n)
        self.changed()

    def choose_root(self):
        d = filedialog.askdirectory(title="Hauptordner der Ablage wählen", initialdir=self.cfg.root)
        if d:
            self.cfg.set(root=str(Path(d)))
            self.root_var.set(self.cfg.root)
            self.refresh_paths()

    # ---- Bild
    def choose_image(self):
        f = filedialog.askopenfilename(title="Bild der Ordnerstruktur wählen",
                                       filetypes=[("Bilder", "*.png *.jpg *.jpeg *.gif *.webp"), ("Alle", "*.*")])
        if f:
            self.set_image(f)

    def on_ctrl_v(self, e=None):
        if not self.main.winfo_ismapped() or self.tabs.current is not self.tab1:
            return
        if isinstance(self.tk.focus_get(), (tk.Text, tk.Entry, ttk.Entry, ttk.Combobox)):
            return  # normales Einfügen von Text nicht stören
        self.paste_image(quiet=True)

    def paste_image(self, quiet=False):
        try:
            from PIL import ImageGrab
            img = ImageGrab.grabclipboard()
        except Exception:
            img = None
        if isinstance(img, list) and img:
            self.set_image(img[0])
        elif img is not None and hasattr(img, "save"):
            d = cli.make_workdir()
            self.tmp_dirs.append(d)
            p = os.path.join(d, "zwischenablage.png")
            img.save(p)
            self.set_image(p)
        elif not quiet:
            ui.info(self.tk, "Kein Bild in der Zwischenablage",
                    "Tipp: Mit Windows-Taste + Umschalt + S einen Screenshot machen und dann hier einfügen.")

    def set_image(self, path):
        if Path(path).suffix.lower() not in sorter.IMG_EXT:
            ui.info(self.tk, "Bildformat", "Bitte ein Bild im Format PNG, JPG, GIF oder WEBP wählen.")
            return
        self.image_path = path
        self.photo = None
        try:
            from PIL import Image, ImageTk
            with Image.open(path) as im:
                im = im.convert("RGB")
                im.thumbnail((px(330), px(80)))
                self.photo = ImageTk.PhotoImage(im)
        except Exception:
            logging.exception("Bildvorschau")
        self.drop1.set_preview(self.photo, Path(path).name)
        self.img_remove.pack(side="left", padx=(px(6), 0))

    def clear_image(self):
        self.image_path = None
        self.photo = None
        self.drop1.clear()
        self.img_remove.pack_forget()

    # ---- Claude: Struktur erzeugen / ändern
    def busy_struct(self, on, text=""):
        for b in (self.gen_btn, self.change_btn):
            b.configure(state="disabled" if on else "normal")
        self.gen_status.config(text=text)
        if on:
            self.spinner.pack(side="left", before=self.gen_status)
            self.spinner.start()
        else:
            self.spinner.stop()
            self.spinner.pack_forget()

    def structure_call(self, prompt, image=None):
        """Läuft im Hintergrund. -> Liste neuer Knoten"""
        work = cli.make_workdir() if image else None
        try:
            if image:
                shutil.copy2(image, Path(work) / ("bild" + Path(image).suffix.lower()))
                prompt = prompt.replace("{BILD}", "bild" + Path(image).suffix.lower())
            out = cli.ask(prompt, STRUCT_SCHEMA, self.cfg.model_struct, read_dir=work, timeout=420)
        finally:
            if work:
                shutil.rmtree(work, ignore_errors=True)
        nodes = st.from_flat((o.get("pfad", ""), o.get("beschreibung", "")) for o in out.get("ordner", []))
        if not nodes:
            raise cli.ClaudeError("Claude hat keine Ordner erkannt. Bitte Bild/Beschreibung genauer angeben.")
        return nodes

    def generate(self):
        wish = self.wish.get("1.0", "end").strip()
        if not self.image_path and not wish:
            ui.info(self.tk, "Eingabe fehlt",
                    "Bitte ein Bild wählen oder kurz beschreiben, welche Ordner Sie brauchen.")
            return
        if self.nodes and not ui.confirm(self.tk, "Struktur ersetzen?", "Die aktuelle Struktur wird ersetzt.",
                                         ok="Ersetzen"):
            return
        if self.image_path:
            prompt = ("Du planst die Ordnerstruktur für eine Dokumentenablage.\n"
                      "Lies mit dem Read-Tool die Datei {BILD}. Sie zeigt die gewünschte Ordnerstruktur. Übernimm "
                      "sie so genau wie möglich (Namen, Hierarchie, Reihenfolge) und erfinde nichts Wesentliches "
                      "dazu.\n")
            if wish:
                prompt += f"Zusätzliche Wünsche des Nutzers: {wish}\n"
        else:
            prompt = ("Du planst die Ordnerstruktur für eine Dokumentenablage. Entwirf anhand dieser Beschreibung "
                      f"eine übersichtliche, praxistaugliche Struktur (8–15 Hauptordner, höchstens 4 Ebenen):\n{wish}\n")
        prompt += STRUCT_RULES
        self.busy_struct(True, "Claude arbeitet … (ca. 10–40 Sekunden)")
        self.bg(lambda: self.structure_call(prompt, self.image_path), self.struct_ok, self.struct_fail)

    def apply_change(self):
        wish = self.change_var.get().strip()
        if not wish or not self.nodes:
            return
        cur = "\n".join(f"{p} — {d}" if d else p for p, d in self.flat)
        prompt = (f"Das ist die aktuelle Ordnerstruktur einer Dokumentenablage (Pfad — Beschreibung):\n{cur}\n\n"
                  f"Ändere sie nach diesem Wunsch: {wish}\nÜbernimm alles Unveränderte unverändert. "
                  "Gib die komplette neue Struktur zurück.\n" + STRUCT_RULES)
        self.busy_struct(True, "Claude ändert die Struktur …")
        self.bg(lambda: self.structure_call(prompt), lambda n: (self.change_var.set(""), self.struct_ok(n)),
                self.struct_fail)

    def struct_ok(self, nodes):
        self.busy_struct(False)
        self.nodes = nodes
        self.changed()
        self.toast.show(f"Struktur fertig: {len(self.flat)} Ordner. Bitte prüfen und anpassen.", "success")

    def struct_fail(self, e):
        self.busy_struct(False)
        if isinstance(e, cli.ClaudeError) and e.kind == "auth":
            self.start_setup()
            return
        ui.error(self.tk, "Claude hat nicht geantwortet", str(e))

    def scan_existing(self):
        nodes = st.scan_dir(self.cfg.root_dir)
        if not nodes:
            ui.info(self.tk, "Keine Ordner gefunden",
                    f"Im Hauptordner {self.cfg.root} wurden keine Unterordner gefunden.")
            return
        if self.nodes and not ui.confirm(self.tk, "Struktur ersetzen?", "Die aktuelle Struktur wird ersetzt.",
                                         ok="Ersetzen"):
            return
        self.nodes = nodes
        self.changed()
        self.toast.show("Vorhandene Ordner übernommen. Tipp: Per Änderungswunsch lassen sich Beschreibungen "
                        "ergänzen.", "success", 7000)

    def create_folders(self):
        new, existing = st.plan(self.cfg.root_dir, self.nodes)
        if not new:
            self.toast.show("Alle Ordner existieren bereits.", "info")
            self.tabs.select(self.tab2)
            return
        sample = "\n".join("  " + p for p in new[:12]) + (f"\n  … und {len(new) - 12} weitere" if len(new) > 12 else "")
        if not ui.confirm(self.tk, "Ordner anlegen?",
                          f"In {self.cfg.root} werden {len(new)} neue Ordner angelegt ({existing} gibt es schon):\n\n"
                          f"{sample}", ok="Anlegen"):
            return
        self.cfg.root_dir.mkdir(parents=True, exist_ok=True)
        made, errors = st.create(self.cfg.root_dir, self.nodes)
        for d in st.SYSTEM_DIRS:
            (self.cfg.root_dir / d).mkdir(exist_ok=True)
        if errors:
            ui.error(self.tk, "Teilweise angelegt", f"{made} Ordner angelegt, {len(errors)} Fehler:\n" +
                     "\n".join(f"{p}: {e}" for p, e in errors[:5]))
        else:
            self.toast.show(f"{made} Ordner angelegt. Jetzt Dateien in den Dump-Ordner legen.", "success")
        self.tabs.select(self.tab2)

    # ---------------- Tab 2
    def build_tab2(self):
        t = self.tab2
        right = ui.ScrollFrame(t, width=350)
        right.pack(side="right", fill="y", padx=(px(16), 0))
        left = tk.Frame(t, bg=C["bg"])
        left.pack(side="left", fill="both", expand=True)

        # --- Status + Ablage
        hero = ui.Card(left)
        hero.pack(fill="x")
        hb = hero.body
        top = tk.Frame(hb, bg=C["bg"])
        top.pack(fill="x")
        holder = tk.Frame(top, bg=C["bg"], width=px(26), height=px(26))
        holder.pack(side="left")
        holder.pack_propagate(False)
        self.dot = tk.Canvas(holder, width=px(14), height=px(14), bg=C["bg"], highlightthickness=0, bd=0)
        self.dot.place(relx=0.5, rely=0.5, anchor="center")
        self.status_spinner = ui.Spinner(holder, 20)
        self.status_text = ui.Label(top, "Starte …", size=13, w="bold")
        self.status_text.pack(side="left", padx=(px(6), 0))
        self.watch_var = tk.BooleanVar(value=bool(self.cfg.watch))
        ui.Switch(top, "Automatisch sortieren", self.watch_var, self.toggle_watch).pack(side="right")
        self.status_detail = ui.Label(hb, "", muted=True, size=9, wrap=600)
        self.status_detail.pack(anchor="w", pady=(px(2), 0))
        self.status_sub = ui.Label(hb, "", muted=True)
        self.status_sub.pack(anchor="w", pady=(px(2), 0))
        self.drop2 = ui.DropZone(hb, "Dateien hier ablegen",
                                 "Dateien aus dem Explorer auf dieses Fenster ziehen – oder klicken und auswählen. "
                                 "Sie landen im Dump-Ordner und werden automatisch einsortiert.",
                                 command=self.choose_files, height=104)
        self.drop2.pack(fill="x", pady=(px(14), 0))
        r = tk.Frame(hb, bg=C["bg"])
        r.pack(fill="x", pady=(px(12), 0))
        ui.Button(r, "Dump-Ordner öffnen", lambda: self.open_path(self.cfg.dump_dir)).pack(side="left")
        ui.Button(r, "Ändern …", self.choose_dump, variant="outline").pack(side="left", padx=px(8))
        self.dump_label = ui.Label(hb, "", muted=True, size=9, wrap=640)
        self.dump_label.pack(anchor="w", pady=(px(8), 0))

        # --- Protokoll
        p = ui.Card(left, "Protokoll")
        p.pack(fill="both", expand=True, pady=(px(12), 0))
        pb = p.body
        btns = tk.Frame(pb, bg=C["bg"])
        btns.pack(side="bottom", fill="x", pady=(px(10), 0))
        self.log_actions = [
            ui.Button(btns, "Rückgängig", self.undo_selected, variant="outline", size="sm"),
            ui.Button(btns, "Von Hand zuordnen …", self.assign_selected, variant="outline", size="sm"),
            ui.Button(btns, "Im Explorer zeigen", self.show_file, variant="outline", size="sm"),
        ]
        for i, b in enumerate(self.log_actions):
            b.pack(side="left", padx=(0 if i == 0 else px(8), 0))
            b.configure(state="disabled")
        ui.Button(btns, "Jetzt prüfen", lambda: self.engine and self.engine.check_now(), variant="secondary",
                  size="sm").pack(side="right")
        self.reason_label = ui.Label(pb, "", muted=True, size=9, wrap=600)
        self.reason_label.pack(side="bottom", anchor="w", pady=(px(8), 0))
        frame, self.log_tree = ui.Tree(pb, columns=("zeit", "pfad", "konf", "status"), show="tree headings",
                                       selectmode="browse", height=6)
        for col, text, w, anchor in (("#0", "Datei", 210, "w"), ("zeit", "Zeit", 110, "w"),
                                     ("pfad", "Einsortiert nach", 200, "w"), ("konf", "Sicher", 60, "center"),
                                     ("status", "Status", 90, "w")):
            self.log_tree.heading(col, text=text, anchor="w" if anchor == "w" else "center")
            self.log_tree.column(col, width=px(w), anchor=anchor)
        self.log_tree.tag_configure("unklar", background=C["warn_bg"])
        self.log_tree.tag_configure("rückgängig", foreground=C["muted"])
        self.log_tree.tag_configure("abgelehnt", foreground=C["muted"])
        frame.pack(fill="both", expand=True)
        self.log_empty = ui.EmptyState(frame, "Noch nichts sortiert",
                                       "Sobald Dateien im Dump-Ordner landen, erscheinen sie hier – mit Ziel, "
                                       "Sicherheit und Begründung.")
        self.log_tree.bind("<<TreeviewSelect>>", lambda e: self.on_log_select())
        self.log_tree.bind("<Double-1>", lambda e: self.show_file())

        # --- Einstellungen
        s = ui.Card(right.inner, "Einstellungen")
        s.pack(fill="x", padx=(0, px(2)))
        sb = s.body
        ui.Label(sb, "Claude-Konto", size=9, w="medium").pack(anchor="w")
        self.acct_label = ui.Label(sb, "", muted=True, wrap=290)
        self.acct_label.pack(anchor="w", pady=(px(2), px(6)))
        rr = tk.Frame(sb, bg=C["bg"])
        rr.pack(fill="x")
        ui.Button(rr, "Verbindung testen", lambda: self.start_setup(), variant="outline", size="sm").pack(side="left")
        ui.Button(rr, "Neu anmelden", lambda: self.start_setup(force_login=True), variant="outline",
                  size="sm").pack(side="left", padx=px(6))
        ui.Separator(sb).pack(fill="x", pady=px(14))

        ui.Label(sb, "Was darf Claude zum Sortieren ansehen?", size=9, w="medium").pack(anchor="w", pady=(0, px(4)))
        self.content_var = tk.StringVar(value=key_for(CONTENT_MODES, self.cfg.content_mode))
        cb = ui.Select(sb, textvariable=self.content_var, values=list(CONTENT_MODES), state="readonly", width=30)
        cb.pack(fill="x")
        self.content_hint = ui.Label(sb, CONTENT_HINTS[self.cfg.content_mode], muted=True, size=9, wrap=290)
        self.content_hint.pack(anchor="w", pady=(px(4), 0))
        cb.bind("<<ComboboxSelected>>", self.on_content_mode)

        self.confirm_var = tk.BooleanVar(value=bool(self.cfg.confirm))
        ui.Switch(sb, "Vor jedem Einsortieren nachfragen", self.confirm_var,
                  lambda: self.cfg.set(confirm=self.confirm_var.get()), wrap=250).pack(anchor="w", pady=(px(14), 0))
        ui.Separator(sb).pack(fill="x", pady=px(14))

        adv = ui.Collapsible(sb, "Erweiterte Einstellungen")
        adv.pack(fill="x")
        ab = adv.body
        self.model_field(ab, "KI-Modell zum Sortieren", "model")
        self.model_field(ab, "KI-Modell für die Struktur-Erstellung", "model_struct")
        ui.Label(ab, "Eigenen Modellnamen eintippen und Enter drücken.", muted=True, size=9).pack(anchor="w",
                                                                                                  pady=(px(4), 0))
        ui.Label(ab, "Bei Unsicherheit", size=9, w="medium").pack(anchor="w", pady=(px(12), px(4)))
        self.level_var = tk.StringVar(value=min(LEVELS, key=lambda k: abs(LEVELS[k] - float(self.cfg.threshold))))
        cb2 = ui.Select(ab, textvariable=self.level_var, values=list(LEVELS), state="readonly", width=30)
        cb2.pack(fill="x")
        cb2.bind("<<ComboboxSelected>>", lambda e: self.cfg.set(threshold=LEVELS[self.level_var.get()]))
        self.rename_var = tk.BooleanVar(value=bool(self.cfg.rename))
        ui.Switch(ab, "Dateien umbenennen (JJJJ-MM-TT_Art_Thema)", self.rename_var,
                  lambda: self.cfg.set(rename=self.rename_var.get()), wrap=250).pack(anchor="w", pady=(px(14), px(4)))
        self.auto_var = tk.BooleanVar(value=self.autostart_enabled())
        ui.Switch(ab, "Mit Windows starten", self.auto_var, self.toggle_autostart).pack(anchor="w", pady=px(4))
        self.dark_var = tk.BooleanVar(value=self.cfg.theme != "light")
        ui.Switch(ab, "Dunkles Design", self.dark_var, self.toggle_theme).pack(anchor="w", pady=px(4))
        self.refresh_paths()
        self.set_status("off", "Starte …")

    def model_field(self, parent, label, key):
        ui.Label(parent, label, size=9, w="medium").pack(anchor="w", pady=(px(10), px(4)))
        var = tk.StringVar(value=label_for(self.cfg.values[key]))
        cb = ui.Select(parent, textvariable=var, values=list(MODEL_PRESETS), width=30)
        cb.pack(fill="x")
        handler = lambda e=None: self.on_model(key, var, cb)
        cb.bind("<<ComboboxSelected>>", handler)
        cb.bind("<Return>", handler)
        cb.bind("<FocusOut>", handler)

    def on_model(self, key, var, cb):
        text = var.get().strip()
        value = MODEL_PRESETS.get(text, text)
        old = self.cfg.values[key]
        if not value:
            var.set(label_for(old))
            return
        if value == old:
            return
        if value in MODEL_PRESETS.values():
            self.cfg.set(**{key: value})
            return
        cb.state(["disabled"])  # eigener Modellname: erst mit einer Testanfrage prüfen
        self.bg(lambda: cli.ping(value),
                lambda _: (cb.state(["!disabled"]), self.cfg.set(**{key: value}),
                           self.toast.show(f"Modell „{value}“ funktioniert und ist aktiv.", "success")),
                lambda e: (cb.state(["!disabled"]), var.set(label_for(old)),
                           ui.error(self.tk, "Modell nicht nutzbar", f"„{value}“ hat nicht funktioniert:\n{e}")))

    def on_content_mode(self, e=None):
        mode = CONTENT_MODES[self.content_var.get()]
        self.cfg.set(content_mode=mode)
        self.content_hint.config(text=CONTENT_HINTS[mode])

    def toggle_theme(self):
        self.cfg.set(theme="dark" if self.dark_var.get() else "light")
        self.toast.show("Das neue Design gilt ab dem nächsten Start von Ablage-KI.", "info", 6000)

    def toggle_watch(self):
        self.cfg.set(watch=self.watch_var.get())
        if self.engine:
            self.engine.check_now()

    def refresh_paths(self):
        self.dump_label.config(text=f"Dump-Ordner: {self.cfg.dump_dir}")

    def choose_dump(self):
        d = filedialog.askdirectory(title="Dump-Ordner wählen", initialdir=str(self.cfg.dump_dir))
        if d:
            self.cfg.set(dump=str(Path(d)))
            self.refresh_paths()
            if self.engine:
                self.engine.check_now()

    def open_path(self, p: Path):
        p.mkdir(parents=True, exist_ok=True)
        os.startfile(str(p))

    # ---- Dateien hinzufügen (Drag & Drop / Auswahl)
    def choose_files(self):
        files = filedialog.askopenfilenames(title="Dateien zum Einsortieren wählen")
        if files:
            self.add_to_dump([Path(f) for f in files])

    def on_drop(self, files):
        if not self.main.winfo_ismapped():
            return
        paths = [Path(f) for f in files]
        if self.tabs.current is self.tab1 and len(paths) == 1 and paths[0].suffix.lower() in sorter.IMG_EXT:
            self.set_image(str(paths[0]))
            self.toast.show("Bild übernommen.", "success")
            return
        self.add_to_dump(paths)

    def add_to_dump(self, paths):
        dump = self.cfg.dump_dir

        def work():
            dump.mkdir(parents=True, exist_ok=True)
            n = 0
            for p in paths:
                if p.is_dir():
                    shutil.copytree(p, sorter.unique_path(dump, p.name))
                elif p.is_file():
                    shutil.copy2(p, sorter.unique_path(dump, p.name))
                else:
                    continue
                n += 1
            return n

        def done(n):
            self.toast.show(f"{n} Element(e) in den Dump-Ordner gelegt – Claude sortiert gleich ein.", "success")
            self.tabs.select(self.tab2)
            if self.engine:
                self.engine.check_now()

        self.bg(work, done)

    # ---- Status
    def set_status(self, level, text):
        color = C[STATUS_COLORS.get(level, "muted")]
        self.dot.delete("all")
        r = px(5)
        self.dot.create_oval(px(7) - r, px(7) - r, px(7) + r, px(7) + r, fill=color, outline=color)
        head, _, detail = text.partition(" – ")
        self.status_text.config(text=head if len(head) < 60 else head[:57] + "…")
        self.status_detail.config(text=detail)
        if level == "busy":
            self.dot.place_forget()
            self.status_spinner.place(relx=0.5, rely=0.5, anchor="center")
            self.status_spinner.start()
        else:
            self.status_spinner.stop()
            self.status_spinner.place_forget()
            self.dot.place(relx=0.5, rely=0.5, anchor="center")

    def on_engine(self, kind, value):
        if kind == "status":
            self.set_status(*value)
        elif kind == "entry":
            self.refresh_log()
        elif kind == "auth":
            self.start_setup()
        elif kind == "ask":
            self.show_proposal(value)

    # ---- Rückfrage vor dem Einsortieren
    def show_proposal(self, p):
        dlg = tk.Toplevel(self.tk)
        dlg.title("Ablage-KI – Einsortieren?")
        dlg.configure(bg=C["bg"])
        dlg.resizable(False, False)
        outer = tk.Frame(dlg, bg=C["bg"])
        outer.pack(padx=px(24), pady=px(22))
        n, total = p["pos"]
        if total > 1:
            ui.Label(outer, f"Datei {n} von {total}", muted=True, size=9).pack(anchor="w")
        ui.Label(outer, "Diese Datei einsortieren?", size=13, w="bold").pack(anchor="w")
        ui.Label(outer, p["file"], size=11, w="medium", wrap=500).pack(anchor="w", pady=(px(8), px(10)))
        ui.Label(outer, "Vorgeschlagener Ordner", size=9, w="medium").pack(anchor="w", pady=(0, px(3)))
        var = tk.StringVar(value=p["target"])
        ui.Select(outer, textvariable=var, values=p["choices"], state="readonly", width=60).pack(fill="x")
        ui.Label(outer, f"Sicherheit {p['conf']:.0%} · {p['reason']}", muted=True, size=9, wrap=500).pack(
            anchor="w", pady=(px(8), 0))
        done = []

        def answer(v):
            if done:
                return
            done.append(1)
            p["reply"].put(v)
            dlg.destroy()

        def never_ask():
            self.cfg.set(confirm=False)
            self.confirm_var.set(False)
            answer(var.get())

        bar = tk.Frame(outer, bg=C["bg"])
        bar.pack(fill="x", pady=(px(18), 0))
        ui.Button(bar, "Einsortieren", lambda: answer(var.get())).pack(side="right")
        ui.Button(bar, "Nicht verschieben", lambda: answer(None), variant="outline").pack(side="right", padx=px(8))
        ui.Button(bar, "Nicht mehr fragen", never_ask, variant="ghost").pack(side="left")
        dlg.protocol("WM_DELETE_WINDOW", lambda: answer(None))
        dlg.bind("<Return>", lambda e: answer(var.get()))
        dlg.bind("<Escape>", lambda e: answer(None))
        ui.center(dlg, self.tk)
        ui.style_window(dlg)
        if self.tk.state() == "iconic":
            self.tk.deiconify()
        dlg.attributes("-topmost", True)
        dlg.lift()
        dlg.focus_force()
        try:
            self.tk.bell()
        except tk.TclError:
            pass

    # ---- Protokoll
    def refresh_log(self):
        sel = self.log_tree.selection()
        self.log_tree.delete(*self.log_tree.get_children())
        entries = self.protocol.entries
        for e in reversed(entries[-300:]):
            tags = (e["status"],) if e["status"] in ("unklar", "rückgängig", "abgelehnt") else ()
            self.log_tree.insert("", "end", iid=e["id"], text=e["datei"], tags=tags,
                                 values=(e["zeit"], e["pfad"], f"{float(e.get('konfidenz', 0)):.0%}", e["status"]))
        for s in sel:
            if self.log_tree.exists(s):
                self.log_tree.selection_set(s)
        self.log_empty.show(not entries)
        done = sum(1 for e in entries if e["status"] in ("sortiert", "manuell", "duplikat"))
        unklar = sum(1 for e in entries if e["status"] == "unklar")
        if not entries:
            sub = "Noch keine Datei verarbeitet."
        else:
            sub = f"{done} Dateien einsortiert" + (f" · {unklar} warten auf Ihre Zuordnung (Ordner „_Unklar“)"
                                                   if unklar else "")
        self.status_sub.config(text=sub)
        self.on_log_select()

    def sel_entry(self):
        sel = self.log_tree.selection()
        return self.protocol.get(sel[0]) if sel else None

    def on_log_select(self):
        e = self.sel_entry()
        self.reason_label.config(text=f"Begründung: {e['grund']}" if e else "")
        for b in self.log_actions:
            b.configure(state="normal" if e else "disabled")

    def show_file(self):
        e = self.sel_entry()
        if e and Path(e["nach"]).exists():
            os.startfile(str(Path(e["nach"]).parent))

    def undo_selected(self):
        e = self.sel_entry()
        if not e:
            return
        err = sorter.undo(self.protocol, e)
        if err:
            ui.info(self.tk, "Rückgängig nicht möglich", err)
        else:
            self.toast.show(f"„{e['datei']}“ liegt wieder am ursprünglichen Ort.", "success")
        self.refresh_log()

    def assign_selected(self):
        e = self.sel_entry()
        if not e:
            return
        target = self.pick_folder()
        if not target:
            return
        err = sorter.assign(self.protocol, e, self.cfg.root_dir, target)
        if err:
            ui.info(self.tk, "Zuordnen nicht möglich", err)
        else:
            self.toast.show(f"„{e['datei']}“ liegt jetzt in {target}.", "success")
        self.refresh_log()

    def pick_folder(self):
        dlg = tk.Toplevel(self.tk)
        dlg.title("Ablage-KI – Zielordner wählen")
        dlg.configure(bg=C["bg"])
        dlg.geometry(f"{px(480)}x{px(520)}")
        dlg.transient(self.tk)
        ui.Label(dlg, "Zielordner wählen", size=13, w="bold").pack(anchor="w", padx=px(20), pady=(px(18), px(8)))
        frame, tv = ui.Tree(dlg, show="tree", selectmode="browse")
        frame.pack(fill="both", expand=True, padx=px(20))
        tv.column("#0", width=px(420))
        for path, _ in self.flat:
            parent = path.rsplit("/", 1)[0] if "/" in path else ""
            tv.insert(parent, "end", iid=path, text=path.rsplit("/", 1)[-1], open=True)
        result = []

        def ok(*_):
            if tv.selection():
                result.append(tv.selection()[0])
                dlg.destroy()

        tv.bind("<Double-1>", ok)
        bar = tk.Frame(dlg, bg=C["bg"])
        bar.pack(fill="x", padx=px(20), pady=px(16))
        ui.Button(bar, "Hierher verschieben", ok).pack(side="right")
        ui.Button(bar, "Abbrechen", dlg.destroy, variant="outline").pack(side="right", padx=px(8))
        ui.center(dlg, self.tk)
        ui.style_window(dlg)
        try:
            dlg.wait_visibility()
            dlg.grab_set()
        except tk.TclError:
            pass
        self.tk.wait_window(dlg)
        return result[0] if result else None

    # ---- Autostart
    RUN_KEY = r"Software\Microsoft\Windows\CurrentVersion\Run"

    def autostart_enabled(self):
        try:
            import winreg
            with winreg.OpenKey(winreg.HKEY_CURRENT_USER, self.RUN_KEY) as k:
                winreg.QueryValueEx(k, APP_NAME)
            return True
        except OSError:
            return False

    def toggle_autostart(self):
        import winreg
        with winreg.OpenKey(winreg.HKEY_CURRENT_USER, self.RUN_KEY, 0, winreg.KEY_SET_VALUE) as k:
            if self.auto_var.get():
                if getattr(sys, "frozen", False):
                    cmd = f'"{sys.executable}" --minimiert'
                else:
                    pyw = Path(sys.executable).with_name("pythonw.exe")
                    cmd = f'"{pyw}" "{Path(__file__).resolve()}" --minimiert'
                winreg.SetValueEx(k, APP_NAME, 0, winreg.REG_SZ, cmd)
            else:
                try:
                    winreg.DeleteValue(k, APP_NAME)
                except OSError:
                    pass


def main():
    try:
        ctypes.windll.shcore.SetProcessDpiAwareness(1)
    except Exception:
        pass
    lock = socket.socket()
    try:
        lock.bind(("127.0.0.1", 47613))  # nur eine Instanz
    except OSError:
        r = tk.Tk()
        r.withdraw()
        ui.set_theme(Config.load().theme)
        ui.init(r)
        ui.info(r, "Ablage-KI", "Ablage-KI läuft bereits (siehe Taskleiste).")
        return
    root = tk.Tk()
    App(root, minimized="--minimiert" in sys.argv)
    root.mainloop()


if __name__ == "__main__":
    main()
