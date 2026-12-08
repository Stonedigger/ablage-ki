import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react'
import { toast } from 'sonner'
import { useBus } from '@/hooks/use-bus'
import { api, getDevTab, isFail, type ConfigKey } from '@/lib/api'
import { IMAGE_EXT } from '@/lib/options'
import { countNodes, fromApi, toApi, type TNode } from '@/lib/tree'
import type {
  Config,
  Entry,
  Img,
  SetupStepState,
  StatusEvent,
} from '@/lib/types'

export type TabId = 'tab1' | 'tab2'

export type SetupState = {
  active: boolean
  steps: { state: SetupStepState; text: string }[]
  url: string | null
  error: string | null
}

const freshSetup = (): SetupState => ({
  active: true,
  steps: [
    { state: 'wait', text: '' },
    { state: 'wait', text: '' },
    { state: 'wait', text: '' },
  ],
  url: null,
  error: null,
})

type AppContextValue = {
  booted: boolean
  bootError: string | null
  retryBoot: () => void
  config: Config
  setConfigValue: <K extends ConfigKey>(key: K, value: Config[K]) => Promise<boolean>
  replaceConfig: (config: Config) => void
  version: string
  account: string | null
  autostart: boolean
  setAutostart: (on: boolean) => Promise<void>
  tree: TNode[]
  /** Neue Struktur setzen und speichern. */
  commitTree: (next: TNode[]) => void
  log: Entry[]
  status: StatusEvent
  setup: SetupState
  startSetup: (force: boolean) => Promise<void>
  tab: TabId
  setTab: (tab: TabId) => void
  struct: { busy: boolean; text: string }
  image: Img | null
  setImage: (img: Img | null) => void
  wish: string
  setWish: (wish: string) => void
}

const AppContext = createContext<AppContextValue | null>(null)

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext)
  if (!ctx) throw new Error('useApp außerhalb von AppProvider')
  return ctx
}

const EMPTY_CONFIG: Config = {
  root: '',
  dump: '',
  model: 'sonnet',
  model_struct: 'sonnet',
  content_mode: 'name',
  confirm: false,
  theme: 'dark',
  threshold: 0.8,
  rename: false,
  watch: true,
}

export function AppProvider({ children }: { children: ReactNode }) {
  const [booted, setBooted] = useState(false)
  const [bootError, setBootError] = useState<string | null>(null)
  const [config, setConfig] = useState<Config>(EMPTY_CONFIG)
  const [version, setVersion] = useState('')
  const [account, setAccount] = useState<string | null>(null)
  const [autostart, setAutostartState] = useState(false)
  const [tree, setTree] = useState<TNode[]>([])
  const [log, setLog] = useState<Entry[]>([])
  const [status, setStatus] = useState<StatusEvent>({
    level: 'busy',
    text: 'Wird gestartet …',
  })
  const [setup, setSetup] = useState<SetupState>(freshSetup)
  const [tab, setTabState] = useState<TabId>('tab1')
  const [struct, setStruct] = useState({ busy: false, text: '' })
  const [image, setImage] = useState<Img | null>(null)
  const [wish, setWish] = useState('')

  const tabRef = useRef(tab)
  const entered = useRef(false)
  const treeRef = useRef(tree)
  const bootStarted = useRef(false)

  const setTab = useCallback((next: TabId) => {
    tabRef.current = next
    setTabState(next)
  }, [])

  // ---- Theme (live) -------------------------------------------------------
  useEffect(() => {
    const root = document.documentElement
    root.classList.toggle('dark', config.theme === 'dark')
    root.style.colorScheme = config.theme
  }, [config.theme])

  // ---- Struktur speichern (geordnet, bei jeder Änderung) ------------------
  const saveChain = useRef<Promise<unknown>>(Promise.resolve())
  const commitTree = useCallback((next: TNode[]) => {
    treeRef.current = next
    setTree(next)
    const payload = toApi(next)
    saveChain.current = saveChain.current.then(async () => {
      const r = await api.save_structure(payload)
      if (isFail(r)) toast.error(`Struktur konnte nicht gespeichert werden: ${r.error}`)
    })
  }, [])

  // ---- Einrichtung --------------------------------------------------------
  const startSetup = useCallback(async (force: boolean) => {
    setSetup(freshSetup())
    const r = await api.start_setup(force)
    if (isFail(r)) setSetup((s) => ({ ...s, error: r.error }))
  }, [])

  const boot = useCallback(async () => {
    setBootError(null)
    const r = await api.init()
    if (isFail(r)) {
      setBootError(r.error)
      return
    }
    setConfig(r.config)
    const nodes = fromApi(r.nodes)
    treeRef.current = nodes
    setTree(nodes)
    setLog(r.log)
    setAccount(r.account)
    setVersion(r.version)
    setAutostartState(r.autostart)
    setBooted(true)
    void startSetup(false)
  }, [startSetup])

  useEffect(() => {
    if (bootStarted.current) return
    bootStarted.current = true
    void boot()
  }, [boot])

  const retryBoot = useCallback(() => {
    void boot()
  }, [boot])

  useBus('setup_step', ({ i, state, text }) =>
    setSetup((s) => ({
      ...s,
      steps: s.steps.map((st, idx) => (idx === i ? { state, text } : st)),
    })),
  )
  useBus('setup_url', ({ url }) => setSetup((s) => ({ ...s, url })))
  useBus('setup_failed', ({ message }) =>
    setSetup((s) => ({ ...s, active: true, error: message })),
  )
  useBus('setup_done', ({ email }) => {
    setAccount(email || null)
    setSetup((s) => ({ ...s, active: false, error: null }))
    if (!entered.current) {
      entered.current = true
      setTab(getDevTab() ?? (treeRef.current.length > 0 ? 'tab2' : 'tab1'))
    }
  })
  useBus('auth', () => {
    void startSetup(false)
  })

  // ---- Einfache Zustands-Events -------------------------------------------
  useBus('status', (s) => setStatus(s))
  useBus('log', ({ entries }) => setLog(entries))
  useBus('config', ({ config: c }) => setConfig(c))
  useBus('toast', ({ kind, text }) => {
    if (kind === 'success') toast.success(text)
    else if (kind === 'error') toast.error(text)
    else toast.info(text)
  })

  // ---- Struktur-Erstellung ------------------------------------------------
  useBus('struct_busy', ({ on, text }) => setStruct({ busy: on, text }))
  useBus('struct_result', ({ nodes }) => {
    const next = fromApi(nodes)
    commitTree(next)
    setStruct({ busy: false, text: '' })
    toast.success(
      `Struktur fertig: ${countNodes(next)} Ordner. Bitte prüfen und anpassen.`,
    )
  })
  useBus('struct_error', ({ message, auth }) => {
    setStruct({ busy: false, text: '' })
    toast.error(message || 'Die Struktur konnte nicht erstellt werden.', {
      action: auth
        ? { label: 'Verbindung prüfen', onClick: () => void startSetup(false) }
        : undefined,
    })
  })

  // ---- Dateien aus dem Explorer -------------------------------------------
  useBus('files_dropped', async ({ paths }) => {
    if (setup.active || paths.length === 0) return
    if (tabRef.current === 'tab1' && paths.length === 1 && IMAGE_EXT.test(paths[0])) {
      const r = await api.image_from_path(paths[0])
      if (isFail(r)) toast.error(r.error)
      else setImage(r)
      return
    }
    const r = await api.add_to_dump(paths)
    if (isFail(r)) {
      toast.error(r.error)
      return
    }
    toast.success(
      r.count === 1
        ? '1 Datei im Dump-Ordner abgelegt.'
        : `${r.count} Dateien im Dump-Ordner abgelegt.`,
    )
    setTab('tab2')
  })

  // ---- Einstellungen ------------------------------------------------------
  const setConfigValue = useCallback(
    async <K extends ConfigKey>(key: K, value: Config[K]) => {
      let previous: Config[K] | undefined
      setConfig((c) => {
        previous = c[key]
        return { ...c, [key]: value }
      })
      const r = await api.set_config(key, value)
      if (isFail(r)) {
        setConfig((c) => ({ ...c, [key]: previous as Config[K] }))
        toast.error(`Einstellung konnte nicht gespeichert werden: ${r.error}`)
        return false
      }
      setConfig(r.config)
      return true
    },
    [],
  )

  const setAutostart = useCallback(async (on: boolean) => {
    setAutostartState(on)
    const r = await api.set_autostart(on)
    if (isFail(r)) {
      setAutostartState(!on)
      toast.error(`Autostart konnte nicht geändert werden: ${r.error}`)
    }
  }, [])

  const value = useMemo<AppContextValue>(
    () => ({
      booted,
      bootError,
      retryBoot,
      config,
      setConfigValue,
      replaceConfig: setConfig,
      version,
      account,
      autostart,
      setAutostart,
      tree,
      commitTree,
      log,
      status,
      setup,
      startSetup,
      tab,
      setTab,
      struct,
      image,
      setImage,
      wish,
      setWish,
    }),
    [
      booted, bootError, retryBoot, config, setConfigValue, version, account,
      autostart, setAutostart, tree, commitTree, log, status, setup, startSetup,
      tab, setTab, struct, image, wish,
    ],
  )

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>
}
