import type {
  Config,
  Fail,
  Img,
  InitData,
  Node,
  Ok,
} from './types'

type Backend = Record<string, (...args: never[]) => Promise<unknown>>

const params = new URLSearchParams(window.location.search)
const MOCK_WAIT_MS = 400

let devTab: 'tab1' | 'tab2' | null = null
/** Nur im Mock gesetzt: erzwingt den Start-Tab (?state=tab1). */
export const getDevTab = () => devTab
export const setDevTab = (tab: 'tab1' | 'tab2' | null) => {
  devTab = tab
}

let backend: Promise<Backend> | null = null

function loadBackend(): Promise<Backend> {
  if (window.pywebview?.api) return Promise.resolve(window.pywebview.api as Backend)
  return new Promise<Backend>((resolve) => {
    const onReady = () => resolve(window.pywebview!.api as Backend)
    window.addEventListener('pywebviewready', onReady, { once: true })
    // Mock nur ohne pywebview: im Dev-Server oder explizit per ?mock=1.
    if (import.meta.env.DEV || params.get('mock') === '1') {
      setTimeout(async () => {
        if (window.pywebview?.api) return
        window.removeEventListener('pywebviewready', onReady)
        const { installMock } = await import('@/mock/api')
        resolve(installMock(params.get('state')) as Backend)
      }, MOCK_WAIT_MS)
    }
  })
}

async function call<T>(method: string, ...args: unknown[]): Promise<T | Fail> {
  try {
    backend ??= loadBackend()
    const api = await backend
    const fn = api[method] as ((...a: unknown[]) => Promise<T>) | undefined
    if (!fn) return { ok: false, error: `Methode „${method}“ fehlt im Backend.` }
    return await fn.apply(api, args)
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : String(err) }
  }
}

export function isFail(x: unknown): x is Fail {
  return (
    typeof x === 'object' &&
    x !== null &&
    (x as { ok?: unknown }).ok === false
  )
}

export type PlanResult = { new: string[]; existing: number }
export type CreateResult = { made: number; errors: [string, string][] }
export type ConfigKey = keyof Config

export const api = {
  init: () => call<InitData>('init'),
  start_setup: (force: boolean) => call<Ok>('start_setup', force),
  set_config: <K extends ConfigKey>(key: K, value: Config[K]) =>
    call<{ ok: true; config: Config }>('set_config', key, value),
  validate_model: (model: string) => call<Ok>('validate_model', model),
  set_autostart: (on: boolean) => call<Ok>('set_autostart', on),
  save_structure: (nodes: Node[]) =>
    call<{ ok: true; count: number }>('save_structure', nodes),
  choose_image: () => call<Img | null>('choose_image'),
  image_from_path: (path: string) => call<Img>('image_from_path', path),
  image_from_data: (name: string, dataUrl: string) =>
    call<Img>('image_from_data', name, dataUrl),
  generate_structure: (wish: string, imagePath: string | null) =>
    call<Ok>('generate_structure', wish, imagePath),
  change_structure: (nodes: Node[], wish: string) =>
    call<Ok>('change_structure', nodes, wish),
  scan_existing: () => call<{ ok: true; nodes: Node[] }>('scan_existing'),
  plan_folders: () => call<PlanResult>('plan_folders'),
  create_folders: () => call<CreateResult>('create_folders'),
  choose_root: () => call<Config | null>('choose_root'),
  choose_dump: () => call<Config | null>('choose_dump'),
  open_path: (which: 'dump' | 'root') => call<Ok>('open_path', which),
  choose_files: () => call<{ ok: true; count: number }>('choose_files'),
  add_to_dump: (paths: string[]) =>
    call<{ ok: true; count: number }>('add_to_dump', paths),
  log_undo: (id: string) => call<Ok>('log_undo', id),
  log_assign: (id: string, path: string) => call<Ok>('log_assign', id, path),
  log_show: (id: string) => call<Ok>('log_show', id),
  check_now: () => call<Ok>('check_now'),
  answer_proposal: (id: string, value: string | null) =>
    call<Ok>('answer_proposal', id, value),
  proposal_never_ask: (id: string, value: string | null) =>
    call<Ok>('proposal_never_ask', id, value),
  close_action: (action: 'background' | 'quit' | 'cancel') =>
    call<Ok>('close_action', action),
}
