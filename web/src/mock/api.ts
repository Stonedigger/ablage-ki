/**
 * Dev-Mock für `window.pywebview.api` – nur aktiv, wenn pywebview fehlt
 * (Vite-Dev-Server bzw. ?mock=1). Zustände: ?state=setup|setup-error|tab1|tab2|ask|empty
 */
import { setDevTab } from '@/lib/api'
import { emit } from '@/lib/events'
import type { Config, Entry, Img, Node } from '@/lib/types'

const wait = (ms: number) => new Promise<void>((r) => setTimeout(r, ms))
const node = (name: string, desc = '', children: Node[] = []): Node => ({ name, desc, children })

const sampleTree = (): Node[] => [
  node('Projekte', 'Aufträge und Projektunterlagen nach Jahr', [
    node('2025', 'Laufende Projekte', [
      node('Angebote', 'Angebote und Kostenvoranschläge'),
      node('Pläne', 'Zeichnungen, Grundrisse, CAD-Exporte'),
      node('Korrespondenz', 'Schriftverkehr mit Auftraggebern'),
    ]),
    node('2024', 'Abgeschlossene Projekte', [
      node('Abnahmeprotokolle', 'Abnahmen und Mängellisten'),
      node('Schlussrechnungen'),
    ]),
  ]),
  node('Personal', 'Alles rund um Mitarbeitende', [
    node('Bewerbungen', 'Lebensläufe und Anschreiben'),
    node('Verträge', 'Arbeitsverträge und Nachträge'),
    node('Krankmeldungen'),
  ]),
  node('Buchhaltung', 'Belege und Steuerunterlagen', [
    node('Eingangsrechnungen', 'Rechnungen von Lieferanten'),
    node('Ausgangsrechnungen', 'Eigene Rechnungen an Kunden'),
    node('Steuer', 'Umsatzsteuer, Bescheide, Steuerberater'),
  ]),
  node('Privat', 'Nicht geschäftliche Dokumente'),
]

const flatPaths = (nodes: Node[], prefix = ''): string[] =>
  nodes.flatMap((n) => {
    const p = prefix ? `${prefix}/${n.name}` : n.name
    return [p, ...flatPaths(n.children, p)]
  })

const clone = <T,>(v: T): T => JSON.parse(JSON.stringify(v))

function sampleLog(): Entry[] {
  const e = (
    i: number,
    zeit: string,
    datei: string,
    nach: string,
    pfad: string,
    konfidenz: number,
    grund: string,
    status: Entry['status'],
  ): Entry => ({ id: `e${i}`, zeit, datei, von: 'Dump', nach, pfad, konfidenz, grund, status })
  return [
    e(1, '08.12.2026 08:14', 'Rechnung_Elektro-Meier_4711.pdf', 'Eingangsrechnungen', 'Buchhaltung/Eingangsrechnungen', 0.97, 'Rechnung eines Lieferanten mit Rechnungsnummer und Zahlungsziel.', 'sortiert'),
    e(2, '08.12.2026 08:15', 'Grundriss_EG_v3.dwg', 'Pläne', 'Projekte/2025/Pläne', 0.91, 'CAD-Zeichnung eines Grundrisses, passt zu laufenden Projekten.', 'sortiert'),
    e(3, '08.12.2026 09:02', 'scan0042.pdf', '_Unklar', '_Unklar', 0.41, 'Dateiname ohne Aussage; Inhalt nicht eindeutig einer Kategorie zuzuordnen.', 'unklar'),
    e(4, '08.12.2026 09:30', 'Arbeitsvertrag_Schulz_Entwurf.docx', 'Verträge', 'Personal/Verträge', 0.88, 'Entwurf eines Arbeitsvertrags.', 'sortiert'),
    e(5, '08.12.2026 10:11', 'Rechnung_Elektro-Meier_4711 (1).pdf', 'Eingangsrechnungen', 'Buchhaltung/Eingangsrechnungen', 0.97, 'Inhaltsgleich mit einer bereits abgelegten Datei.', 'duplikat'),
    e(6, '08.12.2026 11:47', 'Urlaubsfoto_Kroatien.jpg', 'Privat', 'Privat', 0.83, 'Privates Foto, kein Geschäftsbezug erkennbar.', 'manuell'),
    e(7, '08.12.2026 12:20', 'Angebot_Neubau_Weber.pdf', 'Angebote', 'Projekte/2025/Angebote', 0.64, 'Könnte ein Angebot oder eine Korrespondenz sein.', 'rückgängig'),
    e(8, '08.12.2026 13:05', 'Steuerbescheid_2025.pdf', '–', '', 0.78, 'Nach Rückfrage nicht verschoben.', 'abgelehnt'),
    e(9, '08.12.2026 14:32', 'Krankmeldung_Becker_Dezember.pdf', 'Krankmeldungen', 'Personal/Krankmeldungen', 0.95, 'Krankmeldung einer Mitarbeiterin.', 'sortiert'),
  ]
}

function previewFor(name: string): Img {
  const lines = ['Projekte', '  2025', '    Angebote', '    Pläne', '  2024', 'Personal', '  Verträge', 'Buchhaltung', '  Steuer']
  const text = lines
    .map((l, i) => `<text x="${24 + (l.length - l.trimStart().length) * 9}" y="${40 + i * 30}" font-family="Segoe UI, sans-serif" font-size="18" fill="#3f3f46">📁 ${l.trim()}</text>`)
    .join('')
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="600" height="320"><rect width="600" height="320" fill="#fafafa"/>${text}</svg>`
  return { path: `C:\\Users\\Demo\\Bilder\\${name}`, name, preview: `data:image/svg+xml;utf8,${encodeURIComponent(svg)}` }
}

export function installMock(state: string | null) {
  const mode = state ?? 'tab2'
  console.info(`[ablage] Mock-Backend aktiv (state=${mode})`)

  const cfg: Config = {
    root: 'C:\\Users\\Demo\\Documents\\Ablage',
    dump: 'C:\\Users\\Demo\\Documents\\Ablage\\_Dump',
    model: 'sonnet',
    model_struct: 'opus',
    content_mode: 'auto',
    confirm: false,
    theme: 'dark',
    threshold: 0.8,
    rename: false,
    watch: true,
  }
  let nodes: Node[] = mode === 'empty' || mode === 'setup' || mode === 'setup-error' ? [] : sampleTree()
  if (mode === 'setup' || mode === 'setup-error') nodes = sampleTree()
  let log: Entry[] = mode === 'empty' || mode === 'tab1' ? [] : sampleLog()
  let autostart = false
  let setupRuns = 0
  setDevTab(mode === 'tab1' || mode === 'empty' ? 'tab1' : mode === 'setup' || mode === 'setup-error' ? null : 'tab2')

  const status = (level: string, text: string) => emit('status', { level, text })
  const pushLog = () => emit('log', { entries: clone(log) })
  let seq = 100

  const addEntries = (names: string[]) => {
    for (const name of names) {
      log = [
        ...log,
        {
          id: `e${++seq}`,
          zeit: new Date().toLocaleString('de-DE', { dateStyle: 'short', timeStyle: 'short' }).replace(',', ''),
          datei: name,
          von: 'Dump',
          nach: 'Eingangsrechnungen',
          pfad: 'Buchhaltung/Eingangsrechnungen',
          konfidenz: 0.9,
          grund: 'Beispieleintrag aus dem Mock.',
          status: 'sortiert',
        },
      ]
    }
    pushLog()
  }

  const askSamples = () => [
    {
      id: 'a1',
      file: 'Rechnung_Stadtwerke_Dezember_2026.pdf',
      target: 'Buchhaltung/Eingangsrechnungen',
      conf: 0.74,
      reason: 'Rechnung eines Versorgers, aber auch als Nebenkosten ablegbar.',
      pos: [0, 0] as [number, number],
      choices: flatPaths(sampleTree()),
    },
    {
      id: 'a2',
      file: 'Protokoll_Besprechung.docx',
      target: 'Projekte/2025/Korrespondenz',
      conf: 0.58,
      reason: 'Besprechungsprotokoll ohne klaren Projektbezug.',
      pos: [0, 0] as [number, number],
      choices: flatPaths(sampleTree()),
    },
  ]

  async function runSetup() {
    const run = ++setupRuns
    const step = (i: number, s: string, text: string) => emit('setup_step', { i, state: s, text })
    step(0, 'run', 'Wird gesucht …')
    await wait(700)
    step(0, 'ok', 'Claude-Programm 2.1.4 gefunden')
    step(1, 'run', 'Browser wird geöffnet …')
    await wait(800)
    if (mode === 'setup' && run === 1) {
      emit('setup_url', { url: 'https://claude.ai/oauth/authorize?code=true&client_id=9d1c250a-e61b&response_type=code&state=Zk3p' })
      return
    }
    if (mode === 'setup-error' && run === 1) {
      step(1, 'err', 'Anmeldung abgebrochen')
      emit('setup_failed', { message: 'Die Anmeldung wurde nicht abgeschlossen. Bitte versuchen Sie es erneut.' })
      return
    }
    await wait(700)
    step(1, 'ok', 'Angemeldet')
    step(2, 'run', 'Testanfrage läuft …')
    await wait(700)
    step(2, 'ok', 'Verbindung steht')
    emit('setup_done', { email: 'pascal@beispiel.de' })
    status('ok', 'Bereit – überwacht den Dump-Ordner')
    if (mode === 'ask') {
      setTimeout(() => askSamples().forEach((a) => emit('ask', a)), 1200)
    }
  }

  const api = {
    async init() {
      setTimeout(() => status('ok', 'Bereit – überwacht den Dump-Ordner'), 0)
      return { config: clone(cfg), nodes: clone(nodes), log: clone(log), account: mode === 'setup' ? null : 'pascal@beispiel.de', version: '2.0.0-mock', autostart }
    },
    async start_setup() {
      void runSetup()
      return { ok: true }
    },
    async set_config(key: keyof Config, value: never) {
      ;(cfg as Record<string, unknown>)[key] = value
      return { ok: true, config: clone(cfg) }
    },
    async validate_model(model: string) {
      await wait(2200)
      return /^claude/i.test(model) ? { ok: true } : { ok: false, error: `Das Modell „${model}“ wurde von Claude nicht gefunden.` }
    },
    async set_autostart(on: boolean) {
      autostart = on
      return { ok: true }
    },
    async save_structure(n: Node[]) {
      nodes = clone(n)
      return { ok: true, count: flatPaths(n).length }
    },
    async choose_image() {
      await wait(300)
      return previewFor('ordnerstruktur.png')
    },
    async image_from_path(path: string) {
      return previewFor(path.split(/[\\/]/).pop() ?? 'bild.png')
    },
    async image_from_data(name: string) {
      return previewFor(name)
    },
    async generate_structure() {
      emit('struct_busy', { on: true, text: 'Claude liest die Vorlage …' })
      setTimeout(() => emit('struct_busy', { on: true, text: 'Claude baut die Ordner …' }), 1500)
      setTimeout(() => {
        emit('struct_busy', { on: false, text: '' })
        emit('struct_result', { nodes: sampleTree() })
      }, 3500)
      return { ok: true }
    },
    async change_structure(n: Node[], wish: string) {
      emit('struct_busy', { on: true, text: 'Claude passt die Struktur an …' })
      setTimeout(() => {
        emit('struct_busy', { on: false, text: '' })
        emit('struct_result', { nodes: [...clone(n), node(wish.slice(0, 40), 'Auf Wunsch ergänzt')] })
      }, 2200)
      return { ok: true }
    },
    async scan_existing() {
      await wait(500)
      return { ok: true, nodes: sampleTree().slice(0, 3) }
    },
    async plan_folders() {
      await wait(250)
      const all = flatPaths(nodes)
      return { new: all.slice(3), existing: Math.min(3, all.length) }
    },
    async create_folders() {
      await wait(700)
      return { made: Math.max(0, flatPaths(nodes).length - 3), errors: [] as [string, string][] }
    },
    async choose_root() {
      return { ...cfg, root: 'D:\\Dokumente\\Ablage' } as Config
    },
    async choose_dump() {
      cfg.dump = 'D:\\Dokumente\\Eingang'
      return clone(cfg)
    },
    async open_path() {
      return { ok: true }
    },
    async choose_files() {
      await wait(400)
      setTimeout(() => addEntries(['Neue_Rechnung.pdf', 'Vertrag_Entwurf.docx']), 1200)
      return { ok: true, count: 2 }
    },
    async add_to_dump(paths: string[]) {
      setTimeout(() => addEntries(paths.map((p) => p.split(/[\\/]/).pop() ?? p)), 1200)
      return { ok: true, count: paths.length }
    },
    async log_undo(id: string) {
      log = log.map((e) => (e.id === id ? { ...e, status: 'rückgängig' as const } : e))
      pushLog()
      return { ok: true }
    },
    async log_assign(id: string, path: string) {
      log = log.map((e) =>
        e.id === id ? { ...e, status: 'manuell' as const, pfad: path, nach: path.split('/').pop() ?? path, konfidenz: 1 } : e,
      )
      pushLog()
      return { ok: true }
    },
    async log_show() {
      return { ok: true }
    },
    async check_now() {
      status('busy', 'Prüft den Dump-Ordner – 2 Dateien werden gelesen')
      setTimeout(() => {
        status('ok', 'Bereit – überwacht den Dump-Ordner')
        addEntries(['Lieferschein_1182.pdf'])
      }, 2000)
      return { ok: true }
    },
    async answer_proposal() {
      return { ok: true }
    },
    async proposal_never_ask() {
      cfg.confirm = false
      emit('config', { config: clone(cfg) })
      return { ok: true }
    },
    async close_action() {
      return { ok: true }
    },
  }

  // Zum manuellen Auslösen von Backend-Events in der Konsole: __mock.ask(), __mock.close() …
  ;(window as unknown as { __mock: unknown }).__mock = {
    ask: () => askSamples().forEach((a) => emit('ask', a)),
    close: () => emit('close_request', {}),
    toast: (kind: string, text: string) => emit('toast', { kind, text }),
    status,
  }
  if (mode === 'ask') cfg.confirm = true
  return api
}
