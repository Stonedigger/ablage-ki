"""Kleines Widget-Set im Look von shadcn/ui (https://ui.shadcn.com/) für Tkinter.

Zinc-Palette (dunkel oder hell), 1-px-Rahmen, abgerundete Buttons/Switches, segmentierte Tabs, Dialoge im Card-Stil.
Alle Container sind tk.Frame mit explizitem Hintergrund, damit die Canvas-Widgets ihre Ecken passend füllen.
"""
import tkinter as tk
import tkinter.font as tkfont
from tkinter import ttk

LIGHT = {
    "bg": "#ffffff", "fg": "#09090b", "muted": "#71717a", "muted_bg": "#f4f4f5", "input_bg": "#ffffff",
    "border": "#e4e4e7", "ring": "#a1a1aa", "accent": "#f4f4f5",
    "primary": "#18181b", "primary_fg": "#fafafa", "primary_hover": "#3f3f46",
    "secondary": "#f4f4f5", "secondary_hover": "#e4e4e7",
    "destructive": "#dc2626", "destructive_hover": "#b91c1c",
    "success": "#16a34a", "warning": "#d97706", "info": "#2563eb", "switch_off": "#d4d4d8",
    "disabled_fg": "#a1a1aa", "thumb_on": "#ffffff", "thumb_off": "#ffffff", "warn_bg": "#fefce8",
}
DARK = {
    "bg": "#09090b", "fg": "#fafafa", "muted": "#a1a1aa", "muted_bg": "#27272a", "input_bg": "#18181b",
    "border": "#27272a", "ring": "#71717a", "accent": "#27272a",
    "primary": "#fafafa", "primary_fg": "#18181b", "primary_hover": "#d4d4d8",
    "secondary": "#27272a", "secondary_hover": "#3f3f46",
    "destructive": "#dc2626", "destructive_hover": "#b91c1c",
    "success": "#16a34a", "warning": "#d97706", "info": "#2563eb", "switch_off": "#3f3f46",
    "disabled_fg": "#52525b", "thumb_on": "#18181b", "thumb_off": "#fafafa", "warn_bg": "#2a2108",
}
C = dict(DARK)  # Standard: dunkel; wird in-place verändert, damit `from ui_kit import C` gültig bleibt
THEME = "dark"


def set_theme(name: str) -> None:
    """Vor dem Aufbau der Oberfläche aufrufen."""
    global THEME
    THEME = "light" if name == "light" else "dark"
    C.update(LIGHT if THEME == "light" else DARK)


def style_window(win) -> None:
    """Dunkle Titelleiste unter Windows 10/11 (im hellen Design nichts)."""
    if THEME != "dark":
        return
    try:
        import ctypes
        win.update_idletasks()
        hwnd = ctypes.windll.user32.GetParent(win.winfo_id()) or win.winfo_id()
        one = ctypes.c_int(1)
        for attr in (20, 19):  # DWMWA_USE_IMMERSIVE_DARK_MODE (neu / alt)
            if ctypes.windll.dwmapi.DwmSetWindowAttribute(hwnd, attr, ctypes.byref(one), 4) == 0:
                break
    except Exception:
        pass


FONT = "Segoe UI"
FONT_MED = "Segoe UI Semibold"
SCALE = 1.0


def px(n: float) -> int:
    return int(round(n * SCALE))


def font(size: int = 10, w: str = "normal"):
    if w == "medium":
        return (FONT_MED, size)
    if w == "bold":
        return (FONT_MED, size, "bold")
    return (FONT, size)


def round_rect(cv: tk.Canvas, x1, y1, x2, y2, r, **kw):
    pts = [x1 + r, y1, x2 - r, y1, x2, y1, x2, y1 + r, x2, y2 - r, x2, y2,
           x2 - r, y2, x1 + r, y2, x1, y2, x1, y2 - r, x1, y1 + r, x1, y1]
    return cv.create_polygon(pts, smooth=True, **kw)


def init(root: tk.Tk) -> None:
    global SCALE
    SCALE = max(1.0, root.winfo_fpixels("1i") / 96.0)
    root.configure(bg=C["bg"])
    root.option_add("*TCombobox*Listbox.font", font(10))
    root.option_add("*TCombobox*Listbox.background", C["bg"])
    root.option_add("*TCombobox*Listbox.foreground", C["fg"])
    root.option_add("*TCombobox*Listbox.selectBackground", C["accent"])
    root.option_add("*TCombobox*Listbox.selectForeground", C["fg"])
    s = ttk.Style(root)
    s.theme_use("clam")
    s.configure("Z.TEntry", fieldbackground=C["input_bg"], foreground=C["fg"], bordercolor=C["border"],
                lightcolor=C["input_bg"], darkcolor=C["input_bg"], insertcolor=C["fg"], padding=(px(8), px(7)),
                font=font(10))
    s.map("Z.TEntry", bordercolor=[("focus", C["ring"])], lightcolor=[("focus", C["ring"])],
          darkcolor=[("focus", C["ring"])], fieldbackground=[("readonly", C["muted_bg"])])
    s.configure("Z.TCombobox", fieldbackground=C["input_bg"], background=C["input_bg"], foreground=C["fg"],
                bordercolor=C["border"], lightcolor=C["input_bg"], darkcolor=C["input_bg"], arrowcolor=C["muted"],
                selectbackground=C["input_bg"], selectforeground=C["fg"], padding=(px(8), px(6)),
                arrowsize=px(14))
    s.map("Z.TCombobox", fieldbackground=[("readonly", C["input_bg"])],
          selectbackground=[("readonly", C["input_bg"])], selectforeground=[("readonly", C["fg"])],
          bordercolor=[("focus", C["ring"])], background=[("active", C["accent"]), ("!active", C["input_bg"])])
    s.configure("Z.Treeview", background=C["bg"], fieldbackground=C["bg"], foreground=C["fg"],
                rowheight=px(32), borderwidth=0, font=font(10))
    s.layout("Z.Treeview", [("Treeview.treearea", {"sticky": "nswe"})])
    s.map("Z.Treeview", background=[("selected", C["muted_bg"])], foreground=[("selected", C["fg"])])
    s.configure("Z.Treeview.Heading", background=C["bg"], foreground=C["muted"], relief="flat", borderwidth=0,
                font=font(9, "medium"), padding=(px(8), px(8)), bordercolor=C["bg"], lightcolor=C["bg"],
                darkcolor=C["bg"])
    s.map("Z.Treeview.Heading", background=[("active", C["bg"])])
    s.layout("Z.Vertical.TScrollbar", [("Vertical.Scrollbar.trough", {
        "sticky": "ns", "children": [("Vertical.Scrollbar.thumb", {"expand": "1", "sticky": "nswe"})]})])
    s.configure("Z.Vertical.TScrollbar", background=C["switch_off"], troughcolor=C["bg"], bordercolor=C["bg"],
                lightcolor=C["switch_off"], darkcolor=C["switch_off"], gripcount=0, width=px(10))
    s.map("Z.Vertical.TScrollbar", background=[("active", C["ring"])])


# ------------------------------------------------------------------ einfache Widgets

def Label(parent, text="", muted=False, size=10, w="normal", wrap=0, fg=None, **kw) -> tk.Label:
    kw.setdefault("justify", "left")
    kw.setdefault("anchor", "w")
    return tk.Label(parent, text=text, bg=parent.cget("bg"), fg=fg or (C["muted"] if muted else C["fg"]),
                    font=font(size, w), wraplength=px(wrap) if wrap else 0, **kw)


def Entry(parent, **kw) -> ttk.Entry:
    return ttk.Entry(parent, style="Z.TEntry", font=font(10), **kw)


def Select(parent, **kw) -> ttk.Combobox:
    return ttk.Combobox(parent, style="Z.TCombobox", font=font(10), **kw)


def TextArea(parent, height=3) -> tk.Text:
    return tk.Text(parent, height=height, wrap="word", font=font(10), bg=C["input_bg"], fg=C["fg"], relief="flat", bd=0,
                   highlightthickness=1, highlightbackground=C["border"], highlightcolor=C["ring"],
                   insertbackground=C["fg"], padx=px(8), pady=px(6))


def Tree(parent, **kw):
    """Treeview mit Rahmen + Scrollbar. -> (frame, tree)"""
    frame = tk.Frame(parent, bg=C["bg"], highlightbackground=C["border"], highlightthickness=1)
    tree = ttk.Treeview(frame, style="Z.Treeview", **kw)
    sb = ttk.Scrollbar(frame, style="Z.Vertical.TScrollbar", orient="vertical", command=tree.yview)
    tree.configure(yscrollcommand=sb.set)
    tree.pack(side="left", fill="both", expand=True)
    sb.pack(side="right", fill="y")
    return frame, tree


def Separator(parent) -> tk.Frame:
    return tk.Frame(parent, bg=C["border"], height=1)


class Card(tk.Frame):
    def __init__(self, parent, title=None, desc=None, pad=16):
        super().__init__(parent, bg=C["bg"], highlightbackground=C["border"], highlightcolor=C["border"],
                         highlightthickness=1)
        self.pad = pad
        if title:
            Label(self, title, size=11, w="bold").pack(anchor="w", padx=px(pad), pady=(px(pad), 0))
        if desc:
            d = Label(self, desc, muted=True, size=9)
            d.pack(anchor="w", padx=px(pad), pady=(px(2), 0))
            self.bind("<Configure>", lambda e: d.config(wraplength=max(120, e.width - 2 * px(pad))))
        self.body = tk.Frame(self, bg=C["bg"])
        self.body.pack(fill="both", expand=True, padx=px(pad), pady=px(pad))


class Badge(tk.Canvas):
    """Kleine Pille mit Punkt, z. B. für den Status."""

    def __init__(self, parent, text="", color=None):
        self._font = tkfont.Font(font=font(10, "medium"))
        super().__init__(parent, bg=parent.cget("bg"), highlightthickness=0, bd=0)
        self.set(text, color or C["muted"])

    def set(self, text: str, color: str) -> None:
        w = self._font.measure(text) + px(40)
        h = px(30)
        self.configure(width=w, height=h)
        self.delete("all")
        round_rect(self, 1, 1, w - 1, h - 1, h // 2, fill=C["bg"], outline=C["border"])
        r = px(4)
        self.create_oval(px(14) - r, h / 2 - r, px(14) + r, h / 2 + r, fill=color, outline=color)
        self.create_text(px(26), h / 2, text=text, anchor="w", font=self._font, fill=C["fg"])


# ------------------------------------------------------------------ Button

class Button(tk.Canvas):
    PAD = {"sm": 12, "md": 16, "lg": 24}
    HEIGHT = {"sm": 28, "md": 36, "lg": 44}

    def __init__(self, parent, text="", command=None, variant="default", size="md", width=None):
        self._text, self._cmd, self._variant, self._size = text, command, variant, size
        self._state, self._hover, self._down, self._minw, self._focus = "normal", False, False, width, False
        self._pbg = parent.cget("bg")
        self._font = tkfont.Font(font=font(10 if size != "sm" else 9, "medium"))
        super().__init__(parent, bg=self._pbg, highlightthickness=0, bd=0, cursor="hand2", takefocus=True)
        self._layout()
        self.bind("<Enter>", lambda e: self._set(hover=True))
        self.bind("<Leave>", lambda e: self._set(hover=False, down=False))
        self.bind("<ButtonPress-1>", lambda e: self._set(down=True))
        self.bind("<ButtonRelease-1>", self._release)
        self.bind("<FocusIn>", lambda e: self._set(focus=True))
        self.bind("<FocusOut>", lambda e: self._set(focus=False))
        self.bind("<space>", lambda e: self.invoke())
        self.bind("<Return>", lambda e: self.invoke())
        self.bind("<Configure>", lambda e: self._draw())

    def _variant_style(self):
        v = self._variant
        if v == "default":
            return C["primary"], C["primary_fg"], C["primary_hover"], C["primary"]
        if v == "destructive":
            return C["destructive"], "#ffffff", C["destructive_hover"], C["destructive"]
        if v == "secondary":
            return C["secondary"], C["fg"], C["secondary_hover"], C["secondary"]
        if v == "outline":
            return C["bg"], C["fg"], C["accent"], C["border"]
        if v == "tab_active":
            return C["bg"], C["fg"], C["bg"], C["border"]
        if v == "tab":
            return self._pbg, C["muted"], self._pbg, self._pbg
        return self._pbg, C["fg"], C["accent"], self._pbg  # ghost

    def _layout(self):
        self._bw = max(self._font.measure(self._text) + px(self.PAD[self._size] * 2), px(self._minw or 0))
        self._bh = px(self.HEIGHT[self._size])
        super().configure(width=self._bw, height=self._bh)
        self._draw()

    def _draw(self):
        self.delete("all")
        w = max(self._bw, self.winfo_width())  # darf per pack(fill="x") breiter werden
        bg, fg, hover, border = self._variant_style()
        if self._state == "disabled":
            bg, fg, border = (C["muted_bg"] if self._variant != "tab" else self._pbg), C["disabled_fg"], C["muted_bg"]
        elif self._hover or self._down:
            bg = hover
            if self._variant == "tab":
                fg = C["fg"]
        if self._focus and self._state == "normal":
            round_rect(self, 1, 1, w - 1, self._bh - 1, px(7), fill="", outline=C["ring"], width=2)
            round_rect(self, 3, 3, w - 3, self._bh - 3, px(5), fill=bg, outline=border)
        else:
            round_rect(self, 1, 1, w - 1, self._bh - 1, px(6), fill=bg, outline=border)
        self.create_text(w / 2, self._bh / 2, text=self._text, font=self._font, fill=fg)

    def _set(self, hover=None, down=None, focus=None):
        if hover is not None:
            self._hover = hover
        if down is not None:
            self._down = down
        if focus is not None:
            self._focus = focus
        self._draw()

    def _release(self, e):
        was_down = self._down
        self._set(down=False)
        if was_down and 0 <= e.x <= max(self._bw, self.winfo_width()) and 0 <= e.y <= self._bh:
            self.invoke()

    def invoke(self):
        if self._state == "normal" and self._cmd:
            self._cmd()

    def configure(self, cnf=None, **kw):
        relayout = False
        if "text" in kw:
            self._text = kw.pop("text")
            relayout = True
        if "variant" in kw:
            self._variant = kw.pop("variant")
            relayout = True
        if "command" in kw:
            self._cmd = kw.pop("command")
        if "state" in kw:
            self._state = kw.pop("state")
            super().configure(cursor="hand2" if self._state == "normal" else "arrow",
                              takefocus=self._state == "normal")
            relayout = True
        if cnf or kw:
            super().configure(cnf, **kw)
        if relayout:
            self._layout()

    config = configure


# ------------------------------------------------------------------ Switch

class Switch(tk.Frame):
    def __init__(self, parent, text, variable: tk.BooleanVar, command=None, wrap=0):
        super().__init__(parent, bg=parent.cget("bg"))
        self.var, self.cmd = variable, command
        self.w, self.h = px(38), px(22)
        self.cv = tk.Canvas(self, width=self.w, height=self.h, bg=self.cget("bg"), highlightthickness=0, bd=0,
                            cursor="hand2")
        self.cv.pack(side="left")
        self.lbl = Label(self, text, wrap=wrap, cursor="hand2")
        self.lbl.pack(side="left", padx=(px(10), 0))
        for w in (self.cv, self.lbl):
            w.bind("<Button-1>", lambda e: self.toggle())
        self.var.trace_add("write", lambda *a: self.draw())
        self.draw()

    def draw(self):
        on = bool(self.var.get())
        self.cv.delete("all")
        round_rect(self.cv, 1, 1, self.w - 1, self.h - 1, self.h // 2,
                   fill=C["primary"] if on else C["switch_off"], outline=C["primary"] if on else C["switch_off"])
        d = self.h - px(6)
        x = self.w - px(3) - d if on else px(3)
        self.cv.create_oval(x, px(3), x + d, px(3) + d, fill=C["thumb_on" if on else "thumb_off"],
                            outline=C["thumb_on" if on else "thumb_off"])

    def toggle(self):
        self.var.set(not self.var.get())
        if self.cmd:
            self.cmd()


# ------------------------------------------------------------------ Tabs (segmentiert)

class Tabs(tk.Frame):
    def __init__(self, parent):
        super().__init__(parent, bg=C["bg"])
        self.bar = tk.Frame(self, bg=C["muted_bg"], padx=px(4), pady=px(4))
        self.bar.pack(anchor="w")
        self.area = tk.Frame(self, bg=C["bg"])
        self.area.pack(fill="both", expand=True, pady=(px(14), 0))
        self.items: list = []
        self.current = None

    def add(self, text: str) -> tk.Frame:
        frame = tk.Frame(self.area, bg=C["bg"])
        btn = Button(self.bar, text, command=lambda: self.select(frame), variant="tab")
        btn.pack(side="left", padx=px(1))
        self.items.append((frame, btn))
        if self.current is None:
            self.select(frame)
        return frame

    def select(self, frame: tk.Frame) -> None:
        self.current = frame
        for fr, b in self.items:
            if fr is frame:
                fr.pack(fill="both", expand=True)
                b.configure(variant="tab_active")
            else:
                fr.pack_forget()
                b.configure(variant="tab")


# ------------------------------------------------------------------ Dialoge

def center(win: tk.Toplevel, parent) -> None:
    win.update_idletasks()
    w, h = win.winfo_reqwidth(), win.winfo_reqheight()
    try:
        if parent.state() == "iconic":
            raise tk.TclError
        x = parent.winfo_rootx() + (parent.winfo_width() - w) // 2
        y = parent.winfo_rooty() + (parent.winfo_height() - h) // 3
    except tk.TclError:
        x = (win.winfo_screenwidth() - w) // 2
        y = (win.winfo_screenheight() - h) // 3
    win.geometry(f"+{max(0, x)}+{max(0, y)}")


def ask_buttons(parent, title, message, buttons, cancel_value=None, body=None, width=440):
    """Modaler Dialog. buttons: [(Text, Variante, Wert)] von links nach rechts. Wert darf aufrufbar sein."""
    dlg = tk.Toplevel(parent)
    dlg.title("Ablage-KI")
    dlg.configure(bg=C["bg"])
    dlg.resizable(False, False)
    try:
        dlg.transient(parent)
    except tk.TclError:
        pass
    outer = tk.Frame(dlg, bg=C["bg"])
    outer.pack(padx=px(24), pady=px(22))
    Label(outer, title, size=13, w="bold", wrap=width).pack(anchor="w")
    if message:
        Label(outer, message, muted=True, wrap=width).pack(anchor="w", pady=(px(6), 0))
    result = [cancel_value]

    def pick(v):
        result[0] = v() if callable(v) else v
        dlg.destroy()

    if body:
        holder = tk.Frame(outer, bg=C["bg"])
        holder.pack(fill="x", pady=(px(12), 0))
        body(holder, lambda: [pick(b[2]) for b in buttons[-1:]])
    bar = tk.Frame(outer, bg=C["bg"])
    bar.pack(fill="x", pady=(px(18), 0))
    for text, variant, value in reversed(buttons):
        Button(bar, text, command=lambda v=value: pick(v), variant=variant).pack(side="right", padx=(px(8), 0))
    dlg.protocol("WM_DELETE_WINDOW", lambda: pick(cancel_value))
    dlg.bind("<Escape>", lambda e: pick(cancel_value))
    center(dlg, parent)
    style_window(dlg)
    dlg.deiconify()
    dlg.lift()
    dlg.focus_force()
    try:
        dlg.wait_visibility()
        dlg.grab_set()
    except tk.TclError:
        pass
    parent.wait_window(dlg)
    return result[0]


def confirm(parent, title, message, ok="OK", cancel="Abbrechen", danger=False) -> bool:
    return bool(ask_buttons(parent, title, message,
                            [(cancel, "outline", False), (ok, "destructive" if danger else "default", True)],
                            cancel_value=False))


def info(parent, title, message, ok="OK") -> None:
    ask_buttons(parent, title, message, [(ok, "default", True)])


def error(parent, title, message, ok="OK") -> None:
    ask_buttons(parent, title, message, [(ok, "default", True)])


def prompt(parent, title, label, initial="", ok="OK"):
    box = {}

    def body(holder, submit):
        Label(holder, label, muted=True).pack(anchor="w", pady=(0, px(4)))
        e = Entry(holder, width=44)
        e.insert(0, initial)
        e.pack(fill="x")
        e.focus_set()
        e.select_range(0, "end")
        e.bind("<Return>", lambda ev: submit())
        box["e"] = e

    return ask_buttons(parent, title, "", [("Abbrechen", "outline", None), (ok, "default", lambda: box["e"].get())],
                       cancel_value=None, body=body)


# ------------------------------------------------------------------ Feedback & Struktur

class Spinner(tk.Canvas):
    """Kleiner Lade-Kreis. start()/stop()."""

    def __init__(self, parent, size=18):
        self._s = px(size)
        super().__init__(parent, width=self._s, height=self._s, bg=parent.cget("bg"), highlightthickness=0, bd=0)
        self._job, self._angle = None, 0

    def start(self):
        if self._job is None:
            self._tick()

    def stop(self):
        if self._job is not None:
            self.after_cancel(self._job)
            self._job = None
        self.delete("all")

    def _tick(self):
        s, pad = self._s, px(2)
        self.delete("all")
        self.create_oval(pad, pad, s - pad, s - pad, outline=C["border"], width=px(2))
        self.create_arc(pad, pad, s - pad, s - pad, start=self._angle, extent=100, style="arc",
                        outline=C["fg"], width=px(2))
        self._angle = (self._angle - 28) % 360
        self._job = self.after(60, self._tick)


class Toast:
    """Kurze Hinweis-Einblendung unten rechts (statt Dialog, wenn nichts entschieden werden muss)."""

    def __init__(self, root):
        self.root, self.frame, self.job = root, None, None

    def hide(self):
        if self.job:
            self.root.after_cancel(self.job)
            self.job = None
        if self.frame is not None:
            self.frame.destroy()
            self.frame = None

    def show(self, text: str, kind: str = "info", ms: int = 4500):
        self.hide()
        color = {"success": C["success"], "error": C["destructive"], "warn": C["warning"]}.get(kind, C["info"])
        f = tk.Frame(self.root, bg=C["bg"], highlightbackground=C["border"], highlightthickness=1)
        tk.Label(f, text="●", fg=color, bg=C["bg"], font=font(10)).pack(side="left", padx=(px(14), px(6)), pady=px(12))
        tk.Label(f, text=text, fg=C["fg"], bg=C["bg"], font=font(10, "medium"), justify="left",
                 wraplength=px(420)).pack(side="left", padx=(0, px(16)))
        f.place(relx=1.0, rely=0.0, x=-px(28), y=px(22), anchor="ne")
        f.lift()
        f.bind("<Button-1>", lambda e: self.hide())
        self.frame = f
        self.job = self.root.after(ms, self.hide)


class DropZone(tk.Canvas):
    """Gestrichelte Fläche: Klick öffnet die Auswahl; zeigt optional eine Bildvorschau."""

    def __init__(self, parent, title: str, subtitle: str = "", command=None, height: int = 140):
        super().__init__(parent, bg=parent.cget("bg"), highlightthickness=0, bd=0, height=px(height),
                         cursor="hand2", takefocus=True)
        self.title, self.subtitle, self.command = title, subtitle, command
        self.photo, self.caption, self._hover, self._focus = None, "", False, False
        self.bind("<Configure>", lambda e: self._draw())
        self.bind("<Enter>", lambda e: self._set(hover=True))
        self.bind("<Leave>", lambda e: self._set(hover=False))
        self.bind("<FocusIn>", lambda e: self._set(focus=True))
        self.bind("<FocusOut>", lambda e: self._set(focus=False))
        self.bind("<Button-1>", lambda e: self.command and self.command())
        self.bind("<Return>", lambda e: self.command and self.command())
        self.bind("<space>", lambda e: self.command and self.command())

    def _set(self, hover=None, focus=None):
        if hover is not None:
            self._hover = hover
        if focus is not None:
            self._focus = focus
        self._draw()

    def set_preview(self, photo, caption: str) -> None:
        self.photo, self.caption = photo, caption
        self._draw()

    def clear(self) -> None:
        self.set_preview(None, "")

    def _draw(self):
        self.delete("all")
        w, h = self.winfo_width(), self.winfo_height()
        if w < 10:
            return
        active = self._hover or self._focus
        round_rect(self, 2, 2, w - 2, h - 2, px(8), fill=C["muted_bg"] if active else C["bg"],
                   outline=C["ring"] if active else C["border"], dash=(px(5), px(4)))
        if self.photo is not None:
            self.create_image(w / 2, (h - px(18)) / 2 + px(4), image=self.photo)
            self.create_text(w / 2, h - px(14), text=self.caption, fill=C["muted"], font=font(9))
        else:
            ty = h / 2 - px(8) if self.subtitle else h / 2
            self.create_text(w / 2, ty - (px(14) if self.subtitle else 0), text=self.title, fill=C["fg"],
                             font=font(10, "medium"))
            if self.subtitle:
                self.create_text(w / 2, ty, text=self.subtitle, fill=C["muted"], font=font(9), anchor="n",
                                 width=w - px(40), justify="center")


class Collapsible(tk.Frame):
    """Zuklappbarer Bereich ('Erweiterte Einstellungen'). Inhalt in .body"""

    def __init__(self, parent, title: str, opened: bool = False):
        super().__init__(parent, bg=parent.cget("bg"))
        self.title, self.opened = title, opened
        self.head = Label(self, "", w="medium", cursor="hand2")
        self.head.pack(fill="x", pady=px(4))
        self.head.bind("<Button-1>", lambda e: self.toggle())
        self.body = tk.Frame(self, bg=self.cget("bg"))
        self._apply()

    def _apply(self):
        self.head.config(text=("▾  " if self.opened else "▸  ") + self.title)
        if self.opened:
            self.body.pack(fill="x")
        else:
            self.body.pack_forget()

    def toggle(self):
        self.opened = not self.opened
        self._apply()


class ScrollFrame(tk.Frame):
    """Senkrecht scrollbarer Bereich; Scrollbar erscheint nur, wenn nötig. Inhalt in .inner"""

    def __init__(self, parent, width: int):
        super().__init__(parent, bg=parent.cget("bg"))
        bg = self.cget("bg")
        self.cv = tk.Canvas(self, bg=bg, highlightthickness=0, bd=0, width=px(width))
        self.sb = ttk.Scrollbar(self, style="Z.Vertical.TScrollbar", orient="vertical", command=self.cv.yview)
        self.cv.configure(yscrollcommand=self._set)
        self.cv.pack(side="left", fill="both", expand=True)
        self.inner = tk.Frame(self.cv, bg=bg)
        self.win = self.cv.create_window(0, 0, window=self.inner, anchor="nw")
        self.inner.bind("<Configure>", lambda e: self.cv.configure(scrollregion=self.cv.bbox("all")))
        self.cv.bind("<Configure>", lambda e: self.cv.itemconfigure(self.win, width=e.width))
        self.cv.bind("<Enter>", lambda e: self.cv.bind_all("<MouseWheel>", self._wheel))
        self.cv.bind("<Leave>", lambda e: self.cv.unbind_all("<MouseWheel>"))
        self._bar = False

    def _set(self, lo, hi):
        need = not (float(lo) <= 0.0 and float(hi) >= 1.0)
        if need != self._bar:
            self._bar = need
            if need:
                self.sb.pack(side="right", fill="y")
            else:
                self.sb.pack_forget()
        self.sb.set(lo, hi)

    def _wheel(self, e):
        if self._bar:
            self.cv.yview_scroll(int(-e.delta / 120), "units")


class EmptyState(tk.Frame):
    """Hinweis, der mittig über einer leeren Liste liegt: show(True/False)."""

    def __init__(self, parent, title: str, desc: str):
        super().__init__(parent, bg=parent.cget("bg"))
        Label(self, title, size=11, w="medium").pack()
        Label(self, desc, muted=True, size=9, wrap=360, justify="center").pack(pady=(px(4), 0))

    def show(self, on: bool) -> None:
        if on:
            self.place(relx=0.5, rely=0.45, anchor="center")
            self.lift()
        else:
            self.place_forget()


# ------------------------------------------------------------------ Dateien auf das Fenster ziehen

def enable_file_drop(widget, callback) -> None:
    """Windows: Dateien aus dem Explorer auf das Fenster ziehen. callback(list[str]) läuft im Tk-Thread."""
    import ctypes
    from ctypes import wintypes
    user32, shell32 = ctypes.windll.user32, ctypes.windll.shell32
    lresult = ctypes.c_ssize_t
    wndproc = ctypes.WINFUNCTYPE(lresult, wintypes.HWND, wintypes.UINT, wintypes.WPARAM, wintypes.LPARAM)
    user32.SetWindowLongPtrW.restype = ctypes.c_void_p
    user32.SetWindowLongPtrW.argtypes = [wintypes.HWND, ctypes.c_int, ctypes.c_void_p]
    user32.CallWindowProcW.restype = lresult
    user32.CallWindowProcW.argtypes = [ctypes.c_void_p, wintypes.HWND, wintypes.UINT, wintypes.WPARAM, wintypes.LPARAM]
    shell32.DragQueryFileW.restype = wintypes.UINT
    shell32.DragQueryFileW.argtypes = [ctypes.c_void_p, wintypes.UINT, wintypes.LPWSTR, wintypes.UINT]
    shell32.DragFinish.argtypes = [ctypes.c_void_p]
    hwnd = widget.winfo_id()
    old = [None]

    def proc(h, msg, wp, lp):
        if msg == 0x233:  # WM_DROPFILES
            files = []
            try:
                for i in range(shell32.DragQueryFileW(wp, 0xFFFFFFFF, None, 0)):
                    n = shell32.DragQueryFileW(wp, i, None, 0)
                    buf = ctypes.create_unicode_buffer(n + 1)
                    shell32.DragQueryFileW(wp, i, buf, n + 1)
                    files.append(buf.value)
            finally:
                shell32.DragFinish(wp)
            if files:
                widget.after(0, callback, files)
            return 0
        return user32.CallWindowProcW(old[0], h, msg, wp, lp)

    widget._drop_proc = wndproc(proc)  # Referenz halten, sonst wird der Callback eingesammelt
    shell32.DragAcceptFiles(hwnd, True)
    old[0] = user32.SetWindowLongPtrW(hwnd, -4, ctypes.cast(widget._drop_proc, ctypes.c_void_p).value)
