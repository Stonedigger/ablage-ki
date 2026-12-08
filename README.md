# Ablage-KI

Dokumente einfach in einen **Dump-Ordner** werfen – Claude sortiert sie automatisch in Ihre Ordnerstruktur ein. Die Ordnerstruktur lässt sich per Bild (Screenshot, Foto, Export) oder Beschreibung von Claude anlegen.

## Download und Start (Windows)

1. Unter **[Releases](../../releases/latest)** die Datei `AblageKI.exe` herunterladen.
2. Doppelklick. Windows zeigt beim ersten Mal evtl. „Der Computer wurde durch Windows geschützt“, weil die Datei nicht signiert ist: **Weitere Informationen → Trotzdem ausführen**.
3. Das Programm richtet sich selbst ein: Es installiert Claude (falls nötig), öffnet den Browser zur Anmeldung (dort nur bestätigen) und legt eine Desktop-Verknüpfung an.

Voraussetzung: ein Claude-Konto (Pro, Max, Team oder Enterprise). Bei Firmendokumenten vorher mit IT/Datenschutz klären, ob sie an Anthropic gesendet werden dürfen – oder in den Einstellungen „Nur Dateiname und Titel“ wählen, dann verlässt kein Inhalt den Rechner.

Die Oberfläche nutzt Microsoft WebView2 (bei Windows 10/11 in der Regel vorhanden, sonst installiert das Programm es beim Start selbst).

## Bedienung

1. Tab **1 – Struktur:** Bild hineinziehen, mit Strg+V aus der Zwischenablage einfügen oder per Klick auswählen und/oder einen Wunsch eintippen → „Struktur von Claude erstellen lassen“ → im Baum prüfen und anpassen (Ordner per Symbolleiste hinzufügen, umbenennen, beschreiben, verschieben, löschen) → „Ordner jetzt anlegen“.
2. Tab **2 – Sortieren:** Dateien auf das Fenster ziehen (oder direkt in den Dump-Ordner legen). Sie werden einsortiert; Unsicheres landet in `_Unklar`. Jede Aktion steht im Protokoll und lässt sich rückgängig machen. Rechts liegen die Einstellungen.

Einstellungen: was Claude ansehen darf (nur Dateiname · bei Unsicherheit auch Inhalt · immer Inhalt), Rückfrage vor jedem Einsortieren, Autostart, dunkles/helles Design; unter „Erweitert“ KI-Modell (Sortieren / Struktur), Unsicherheitsschwelle und Umbenennen.

Es wird nie etwas gelöscht, nur verschoben. Einstellungen und Protokoll liegen in `%APPDATA%\AblageKI`.

## Selbst bauen

Python 3.11+ und Node.js 20+, dann `build.bat` → `dist\AblageKI.exe` (Frontend wird gebaut und in die `.exe` eingepackt).

| Pfad | Inhalt |
|---|---|
| `app.py` | Fenster (pywebview/WebView2) und Backend-API für die Oberfläche |
| `web/` | Oberfläche: React + Tailwind + [shadcn/ui](https://ui.shadcn.com/), Geist-Schrift |
| `sorter.py` | Überwachung, Sortierlogik, Protokoll, Rückgängig |
| `claude_cli.py` | Anbindung an die Claude-CLI |
| `structure.py`, `config.py` | Ordnerbaum, Einstellungen |

Oberfläche entwickeln: `cd web && npm run dev` → im Browser `http://localhost:5173/?mock=1` (Mock-Backend, Zustände per `&state=setup|tab1|tab2|ask|empty`).
