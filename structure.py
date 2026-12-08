"""Ordnerstruktur als Baum: Datenmodell, Konvertierung, Anlegen."""
import re
from dataclasses import dataclass, field
from pathlib import Path

_BAD = re.compile(r'[<>:"/\\|?*\x00-\x1f]')
_RESERVED = {"CON", "PRN", "AUX", "NUL", *(f"COM{i}" for i in range(1, 10)), *(f"LPT{i}" for i in range(1, 10))}

# Ordner mit _ am Anfang gehören dem Programm (_Dump, _Unklar, _Duplikate)
SYSTEM_DIRS = ("_Dump", "_Unklar", "_Duplikate")


@dataclass
class Node:
    name: str
    desc: str = ""
    children: list = field(default_factory=list)


def clean_name(name: str, maxlen: int = 60) -> str:
    n = _BAD.sub("-", str(name)).strip().lstrip("_. ")
    n = re.sub(r"\s+", " ", n)[:maxlen].rstrip(". ")
    if n.upper() in _RESERVED:
        n += "_"
    return n


def safe_filename(stem: str, maxlen: int = 120) -> str:
    n = _BAD.sub("-", str(stem)).strip()
    n = re.sub(r"\s+", " ", n)[:maxlen].strip(". ")
    return n


def from_flat(items) -> list:
    """items: Iterable[(pfad, beschreibung)] -> Wurzelknoten. Pfadtrenner / oder \\."""
    roots: list = []
    for path, desc in items:
        parts = [clean_name(p) for p in re.split(r"[\\/]", str(path)) if p.strip()]
        parts = [p for p in parts if p]
        if not parts:
            continue
        level, node = roots, None
        for p in parts:
            node = next((n for n in level if n.name.lower() == p.lower()), None)
            if node is None:
                node = Node(p)
                level.append(node)
            level = node.children
        if desc and str(desc).strip():
            node.desc = str(desc).strip()
    return roots


def flatten(nodes, prefix: str = "") -> list:
    """-> [(pfad, beschreibung)] in Reihenfolge, Eltern vor Kindern."""
    out = []
    for n in nodes:
        p = f"{prefix}/{n.name}" if prefix else n.name
        out.append((p, n.desc))
        out.extend(flatten(n.children, p))
    return out


def to_dict(nodes) -> list:
    return [{"name": n.name, "desc": n.desc, "children": to_dict(n.children)} for n in nodes]


def from_dict(data) -> list:
    return [Node(d["name"], d.get("desc", ""), from_dict(d.get("children", []))) for d in data]


def scan_dir(root: Path, depth: int = 6) -> list:
    """Vorhandene Ordner unter root einlesen (ohne _/.-Ordner)."""
    if depth <= 0 or not root.is_dir():
        return []
    nodes = []
    try:
        subs = sorted(p for p in root.iterdir() if p.is_dir())
    except OSError:
        return []
    for p in subs:
        if p.name.startswith(("_", ".")):
            continue
        nodes.append(Node(p.name, "", scan_dir(p, depth - 1)))
    return nodes


def plan(root: Path, nodes) -> tuple:
    """-> (neue_pfade, anzahl_vorhanden)"""
    new, existing = [], 0
    for path, _ in flatten(nodes):
        if (root / path).is_dir():
            existing += 1
        else:
            new.append(path)
    return new, existing


def create(root: Path, nodes) -> tuple:
    """Legt fehlende Ordner an. -> (angelegt, fehler[(pfad, text)])"""
    made, errors = 0, []
    for path, _ in flatten(nodes):
        d = root / path
        if d.is_dir():
            continue
        try:
            d.mkdir(parents=True, exist_ok=True)
            made += 1
        except OSError as e:
            errors.append((path, str(e)))
    return made, errors
