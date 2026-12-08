export type Node = { name: string; desc: string; children: Node[] }

export type EntryStatus =
  | 'sortiert'
  | 'unklar'
  | 'duplikat'
  | 'manuell'
  | 'rückgängig'
  | 'abgelehnt'

export type Entry = {
  id: string
  zeit: string
  datei: string
  von: string
  nach: string
  pfad: string
  konfidenz: number
  grund: string
  status: EntryStatus
}

export type ContentMode = 'name' | 'auto' | 'always'

export type Config = {
  root: string
  dump: string
  model: string
  model_struct: string
  content_mode: ContentMode
  confirm: boolean
  theme: 'dark' | 'light'
  threshold: number
  rename: boolean
  watch: boolean
}

export type Img = { path: string; name: string; preview: string }

export type Fail = { ok: false; error: string }
export type Ok = { ok: true }

export type InitData = {
  config: Config
  nodes: Node[]
  log: Entry[]
  account: string | null
  version: string
  autostart: boolean
}

export type StatusLevel = 'ok' | 'busy' | 'warn' | 'error' | 'off'
export type StatusEvent = { level: StatusLevel; text: string }

export type SetupStepState = 'wait' | 'run' | 'ok' | 'err'

export type AskEvent = {
  id: string
  file: string
  target: string
  conf: number
  reason: string
  pos: [number, number]
  choices: string[]
}

/** Events Backend -> Frontend (siehe Vertrag). */
export type EventMap = {
  status: StatusEvent
  log: { entries: Entry[] }
  config: { config: Config }
  ask: AskEvent
  toast: { kind: 'success' | 'error' | 'info'; text: string }
  files_dropped: { paths: string[] }
  close_request: Record<string, never>
  auth: Record<string, never>
  setup_step: { i: 0 | 1 | 2; state: SetupStepState; text: string }
  setup_url: { url: string }
  setup_done: { email: string }
  setup_failed: { message: string }
  struct_busy: { on: boolean; text: string }
  struct_result: { nodes: Node[] }
  struct_error: { message: string; auth: boolean }
}

export type EventType = keyof EventMap
