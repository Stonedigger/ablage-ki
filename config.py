"""Einstellungen und Speicherorte."""
import json
import os
from pathlib import Path

APP_NAME = "AblageKI"


def data_dir() -> Path:
    p = Path(os.environ.get("APPDATA") or Path.home()) / APP_NAME
    p.mkdir(parents=True, exist_ok=True)
    return p


DEFAULTS = {
    "root": str(Path.home() / "Documents" / "Ablage"),
    "dump": "",  # leer = <root>/_Dump
    "model": "haiku",  # Modell zum Sortieren (Alias oder volle Modell-ID)
    "model_struct": "sonnet",  # Modell für die Struktur-Erstellung
    "content_mode": "auto",  # name = nur Dateiname | auto = bei Unsicherheit auch Inhalt | always = immer Inhalt
    "confirm": True,  # vor jedem Einsortieren nachfragen
    "theme": "dark",  # dark | light (wirkt beim nächsten Start)
    "threshold": 0.8,  # darunter -> _Unklar
    "rename": False,
    "watch": True,
}


class Config:
    def __init__(self, values: dict):
        self.values = values

    @classmethod
    def load(cls) -> "Config":
        values = dict(DEFAULTS)
        try:
            values.update(json.loads((data_dir() / "config.json").read_text(encoding="utf-8")))
        except (OSError, ValueError):
            pass
        return cls(values)

    def save(self) -> None:
        (data_dir() / "config.json").write_text(
            json.dumps(self.values, indent=2, ensure_ascii=False), encoding="utf-8"
        )

    def __getattr__(self, name):
        try:
            return self.__dict__["values"][name]
        except KeyError:
            raise AttributeError(name) from None

    def set(self, **kw) -> None:
        self.values.update(kw)
        self.save()

    @property
    def root_dir(self) -> Path:
        return Path(self.values["root"])

    @property
    def dump_dir(self) -> Path:
        d = self.values["dump"]
        return Path(d) if d else self.root_dir / "_Dump"
