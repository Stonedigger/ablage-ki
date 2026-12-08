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
    return tk.Label(parent, text=text, bg=parent.cget("bg"), fg=fg or (C["muted"] if muted else C["fg"]),
                    font=font(size, w), wraplength=px(wrap) if wrap else 0, justify="left", anchor="w", **kw)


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
        self._state, self._hover, self._down, self._minw = "normal", False, False, width
        self._pbg = parent.cget("bg")
        self._font = tkfont.Font(font=font(10 if size != "sm" else 9, "medium"))
        super().__init__(parent, bg=self._pbg, highlightthickness=0, bd=0, cursor="hand2")
        self._layout()
        self.bind("<Enter>", lambda e: self._set(hover=True))
        self.bind("<Leave>", lambda e: self._set(hover=False, down=False))
        self.bind("<ButtonPress-1>", lambda e: self._set(down=True))
        self.bind("<ButtonRelease-1>", self._release)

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
        bg, fg, hover, border = self._variant_style()
        if self._state == "disabled":
            bg, fg, border = (C["muted_bg"] if self._variant != "tab" else self._pbg), C["disabled_fg"], C["muted_bg"]
        elif self._hover or self._down:
            bg = hover
            if self._variant == "tab":
                fg = C["fg"]
        round_rect(self, 1, 1, self._bw - 1, self._bh - 1, px(6), fill=bg, outline=border)
        self.create_text(self._bw / 2, self._bh / 2, text=self._text, font=self._font, fill=fg)

    def _set(self, hover=None, down=None):
        if hover is not None:
            self._hover = hover
        if down is not None:
            self._down = down
        self._draw()

    def _release(self, e):
        was_down = self._down
        self._set(down=False)
        if was_down and self._state == "normal" and 0 <= e.x <= self._bw and 0 <= e.y <= self._bh and self._cmd:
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
            super().configure(cursor="hand2" if self._state == "normal" else "arrow")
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
