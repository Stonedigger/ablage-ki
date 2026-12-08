# Ablage-KI

Dokumente einfach in einen **Dump-Ordner** werfen – Claude sortiert sie automatisch in Ihre Ordnerstruktur ein. Die Ordnerstruktur lässt sich per Bild (Screenshot, Foto, Export) oder Beschreibung von Claude anlegen.

## Download und Start (Windows)

1. Unter **[Releases](../../releases/latest)** die Datei `AblageKI.exe` herunterladen.
2. Doppelklick. Windows zeigt beim ersten Mal evtl. „Der Computer wurde durch Windows geschützt“, weil die Datei nicht signiert ist: **Weitere Informationen → Trotzdem ausführen**.
3. Das Programm richtet sich selbst ein: Es installiert Claude (falls nötig), öffnet den Browser zur Anmeldung (dort nur bestätigen) und legt eine Desktop-Verknüpfung an.

Voraussetzung: ein Claude-Konto (Pro, Max, Team oder Enterprise). Bei Firmendokumenten vorher mit IT/Datenschutz klären, ob sie an Anthropic gesendet werden dürfen – oder in den Einstellungen „Nur Dateiname und Titel“ wählen, dann verlässt kein Inhalt den Rechner.

## Bedienung

1. Tab **1 – Ordnerstruktur erstellen:** Bild hineinziehen, mit Strg+V aus der Zwischenablage einfügen oder auswählen und/oder einen Wunsch eintippen → „Struktur von Claude erstellen lassen“ → im Baum prüfen und anpassen → „Ordner jetzt anlegen“.
2. Tab **2 – Sortieren & Einstellungen:** Dateien auf das Fenster ziehen (oder direkt in den Dump-Ordner legen). Sie werden einsortiert; Unsicheres landet in `_Unklar`. Jede Aktion steht im Protokoll und lässt sich rückgängig machen.

Einstellungen: was Claude ansehen darf (nur Dateiname · Dateiname + bei Unsicherheit Inhalt · immer Inhalt), Rückfrage vor jedem Einsortieren; unter „Erweitert“ KI-Modell (Sortieren / Struktur), Unsicherheitsschwelle, Umbenennen, Autostart, dunkles/helles Design.

Es wird nie etwas gelöscht, nur verschoben. Einstellungen und Protokoll liegen in `%APPDATA%\AblageKI`.

## Selbst bauen

Python 3.11+ und `build.bat` → `dist\AblageKI.exe`.

| Datei | Inhalt |
|---|---|
| `app.py` | Oberfläche |
| `ui_kit.py` | Widgets im Stil von shadcn/ui (dunkel/hell) |
| `sorter.py` | Überwachung, Sortierlogik, Protokoll, Rückgängig |
| `claude_cli.py` | Anbindung an die Claude-CLI |
| `structure.py`, `config.py` | Ordnerbaum, Einstellungen |
