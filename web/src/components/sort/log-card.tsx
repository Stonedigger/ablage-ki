import { useEffect, useMemo, useState, type KeyboardEvent } from 'react'
import {
  FolderInputIcon,
  InboxIcon,
  RefreshCwIcon,
  SearchIcon,
  Undo2Icon,
} from 'lucide-react'
import { toast } from 'sonner'
import { Hint } from '@/components/hint'
import { Spinner } from '@/components/spinner'
import { Button } from '@/components/ui/button'
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'
import { ScrollArea } from '@/components/ui/scroll-area'
import {
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { api, isFail } from '@/lib/api'
import { formatPercent } from '@/lib/options'
import type { Entry, EntryStatus } from '@/lib/types'
import { cn } from '@/lib/utils'
import { useApp } from '@/state/app'
import { AssignDialog } from './assign-dialog'

const STATUS: Record<EntryStatus, { label: string; dot: string; muted?: boolean; warn?: boolean }> = {
  sortiert: { label: 'Sortiert', dot: 'bg-success' },
  manuell: { label: 'Manuell', dot: 'bg-success' },
  unklar: { label: 'Unklar', dot: 'bg-warning', warn: true },
  duplikat: { label: 'Duplikat', dot: 'bg-muted-foreground/60' },
  rückgängig: { label: 'Rückgängig', dot: 'bg-muted-foreground/30', muted: true },
  abgelehnt: { label: 'Abgelehnt', dot: 'bg-muted-foreground/30', muted: true },
}

const COLS = ['w-auto', 'w-[132px]', 'w-[24%]', 'w-[64px]', 'w-[112px]']

type Pending = 'undo' | 'show' | 'check' | null

export function LogCard() {
  const { log } = useApp()
  const rows = useMemo(() => [...log].reverse(), [log])
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [pending, setPending] = useState<Pending>(null)
  const [assigning, setAssigning] = useState<Entry | null>(null)

  const selected = rows.find((r) => r.id === selectedId) ?? null
  useEffect(() => {
    if (selectedId && !rows.some((r) => r.id === selectedId)) setSelectedId(null)
  }, [rows, selectedId])

  async function run(kind: Exclude<Pending, null>, fn: () => Promise<void>) {
    setPending(kind)
    try {
      await fn()
    } finally {
      setPending(null)
    }
  }

  const undo = () =>
    selected &&
    run('undo', async () => {
      const r = await api.log_undo(selected.id)
      if (isFail(r)) toast.error(r.error)
      else toast.success(`„${selected.datei}“ liegt wieder am ursprünglichen Ort.`)
    })

  const show = () =>
    selected &&
    run('show', async () => {
      const r = await api.log_show(selected.id)
      if (isFail(r)) toast.error(r.error)
    })

  const check = () =>
    run('check', async () => {
      const r = await api.check_now()
      if (isFail(r)) toast.error(r.error)
      else toast.info('Der Dump-Ordner wird geprüft …')
    })

  function onRowKey(e: KeyboardEvent<HTMLTableRowElement>, id: string) {
    let target: Element | null = null
    if (e.key === 'ArrowDown') target = e.currentTarget.nextElementSibling
    else if (e.key === 'ArrowUp') target = e.currentTarget.previousElementSibling
    else if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault()
      setSelectedId(id)
      return
    } else if (e.key === 'Escape') {
      setSelectedId(null)
      return
    }
    if (target instanceof HTMLElement) {
      e.preventDefault()
      target.focus()
      setSelectedId(target.dataset.id ?? null)
    }
  }

  const noSel = 'Zuerst eine Zeile im Protokoll auswählen.'
  const undone = selected?.status === 'rückgängig' || selected?.status === 'abgelehnt'

  return (
    <Card className="min-h-[24rem] flex-1">
      <CardHeader>
        <CardTitle>Protokoll</CardTitle>
        <CardDescription>Was zuletzt mit Ihren Dateien passiert ist.</CardDescription>
      </CardHeader>
      <CardContent className="flex min-h-0 flex-1 flex-col gap-3">
        {rows.length === 0 ? (
          <div className="flex flex-1 flex-col items-center justify-center gap-2 px-6 py-8 text-center">
            <div className="flex size-10 items-center justify-center rounded-lg bg-muted text-muted-foreground">
              <InboxIcon />
            </div>
            <p className="text-sm font-medium">Noch nichts sortiert</p>
            <p className="max-w-sm text-sm text-muted-foreground">
              Sobald Dateien im Dump-Ordner landen, erscheinen sie hier – mit
              Ziel, Sicherheit und Begründung.
            </p>
          </div>
        ) : (
          <div className="relative min-h-40 flex-1">
            <ScrollArea className="absolute inset-0">
              <table className="w-full table-fixed text-sm" aria-label="Protokoll">
                <colgroup>
                  {COLS.map((c, i) => (
                    <col key={i} className={c} />
                  ))}
                </colgroup>
                <TableHeader className="sticky top-0 z-10 bg-card">
                  <TableRow className="hover:bg-transparent">
                    <TableHead className="h-9 text-xs font-medium text-muted-foreground">Datei</TableHead>
                    <TableHead className="h-9 text-xs font-medium text-muted-foreground">Zeit</TableHead>
                    <TableHead className="h-9 text-xs font-medium text-muted-foreground">Ordner</TableHead>
                    <TableHead className="h-9 text-right text-xs font-medium text-muted-foreground">Sicher</TableHead>
                    <TableHead className="h-9 pl-4 text-xs font-medium text-muted-foreground">Status</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {rows.map((e) => {
                    const isSel = e.id === selectedId
                    const s = STATUS[e.status]
                    return (
                      <TableRow
                        key={e.id}
                        data-id={e.id}
                        data-state={isSel ? 'selected' : undefined}
                        aria-current={isSel || undefined}
                        tabIndex={0}
                        onClick={() => setSelectedId(e.id)}
                        onKeyDown={(ev) => onRowKey(ev, e.id)}
                        className="h-10 cursor-default border-border/50 outline-none focus-visible:bg-muted/70 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring/50"
                      >
                        <TableCell
                          className={cn('truncate font-medium', s.muted && 'text-muted-foreground')}
                          title={e.datei}
                        >
                          {e.datei}
                        </TableCell>
                        <TableCell className="truncate text-xs text-muted-foreground tabular-nums" title={e.zeit}>
                          {e.zeit}
                        </TableCell>
                        <TableCell
                          className={cn('truncate', s.muted && 'text-muted-foreground')}
                          title={e.nach || e.pfad}
                        >
                          {e.pfad || '–'}
                        </TableCell>
                        <TableCell className="text-right text-muted-foreground tabular-nums">
                          {e.konfidenz > 0 ? formatPercent(e.konfidenz) : '–'}
                        </TableCell>
                        <TableCell className="pl-4">
                          <span
                            className={cn(
                              'inline-flex items-center gap-2 text-xs',
                              s.warn ? 'font-medium text-warning' : 'text-muted-foreground',
                            )}
                          >
                            <span className={cn('size-1.5 rounded-full', s.dot)} aria-hidden />
                            {s.label}
                          </span>
                        </TableCell>
                      </TableRow>
                    )
                  })}
                </TableBody>
              </table>
            </ScrollArea>
          </div>
        )}

        {rows.length > 0 && (
          <div className="min-h-10 text-sm" aria-live="polite">
            {selected ? (
              <>
                <p>
                  <span className="font-medium">Begründung:</span>{' '}
                  <span className="text-muted-foreground">
                    {selected.grund || 'Keine Begründung gespeichert.'}
                  </span>
                </p>
                {selected.pfad && (
                  <p className="mt-0.5 truncate text-xs text-muted-foreground" title={selected.pfad}>
                    Ziel: {selected.pfad}
                  </p>
                )}
              </>
            ) : (
              <p className="text-muted-foreground">
                Zeile auswählen, um die Begründung zu sehen und Aktionen zu nutzen.
              </p>
            )}
          </div>
        )}

        <div className="flex flex-wrap items-center gap-1">
          <Hint reason={!selected ? noSel : undone ? 'Dieser Eintrag wurde bereits rückgängig gemacht bzw. abgelehnt.' : undefined}>
            <Button
              variant="ghost"
              size="sm"
              disabled={!selected || undone || pending !== null}
              onClick={() => void undo()}
            >
              {pending === 'undo' ? <Spinner /> : <Undo2Icon />}
              Rückgängig
            </Button>
          </Hint>
          <Hint reason={!selected ? noSel : undefined}>
            <Button
              variant="ghost"
              size="sm"
              disabled={!selected}
              onClick={() => setAssigning(selected)}
            >
              <FolderInputIcon />
              Von Hand zuordnen …
            </Button>
          </Hint>
          <Hint reason={!selected ? noSel : undefined}>
            <Button
              variant="ghost"
              size="sm"
              disabled={!selected || pending !== null}
              onClick={() => void show()}
            >
              {pending === 'show' ? <Spinner /> : <SearchIcon />}
              Im Explorer zeigen
            </Button>
          </Hint>
          <Button
            variant="ghost"
            size="sm"
            className="ml-auto"
            disabled={pending === 'check'}
            onClick={() => void check()}
          >
            {pending === 'check' ? <Spinner /> : <RefreshCwIcon />}
            Jetzt prüfen
          </Button>
        </div>
      </CardContent>
      <AssignDialog entry={assigning} onClose={() => setAssigning(null)} />
    </Card>
  )
}
