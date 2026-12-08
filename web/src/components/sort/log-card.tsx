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
import { Badge } from '@/components/ui/badge'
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
  Table,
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

const STATUS_BADGE: Record<
  EntryStatus,
  { variant: 'secondary' | 'outline' | 'ghost'; className?: string }
> = {
  sortiert: { variant: 'secondary' },
  manuell: { variant: 'secondary' },
  unklar: {
    variant: 'secondary',
    className: 'bg-amber-500/15 text-amber-700 dark:text-amber-400',
  },
  duplikat: { variant: 'outline' },
  rückgängig: { variant: 'ghost', className: 'text-muted-foreground' },
  abgelehnt: { variant: 'ghost', className: 'text-muted-foreground' },
}

const COLS = ['w-auto', 'w-[122px]', 'w-[22%]', 'w-[56px]', 'w-[88px]']

function ColGroup() {
  return (
    <colgroup>
      {COLS.map((c, i) => (
        <col key={i} className={c} />
      ))}
    </colgroup>
  )
}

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
    <Card className="min-h-[22rem] flex-1">
      <CardHeader>
        <CardTitle>Protokoll</CardTitle>
        <CardDescription>Was zuletzt mit Ihren Dateien passiert ist.</CardDescription>
      </CardHeader>
      <CardContent className="flex min-h-0 flex-1 flex-col gap-3">
        {rows.length === 0 ? (
          <div className="flex flex-1 flex-col items-center justify-center gap-2 rounded-lg border border-dashed px-6 py-8 text-center">
            <div className="flex size-10 items-center justify-center rounded-lg bg-muted text-muted-foreground">
              <InboxIcon className="size-5" />
            </div>
            <p className="text-sm font-medium">Noch nichts sortiert</p>
            <p className="max-w-sm text-sm text-muted-foreground">
              Sobald Dateien im Dump-Ordner landen, erscheinen sie hier – mit
              Ziel, Sicherheit und Begründung.
            </p>
          </div>
        ) : (
          <div className="overflow-hidden rounded-lg border">
            <Table className="table-fixed">
              <ColGroup />
              <TableHeader className="bg-muted/40">
                <TableRow className="hover:bg-transparent">
                  <TableHead className="h-9 text-xs text-muted-foreground">Datei</TableHead>
                  <TableHead className="h-9 text-xs text-muted-foreground">Zeit</TableHead>
                  <TableHead className="h-9 text-xs text-muted-foreground">Einsortiert nach</TableHead>
                  <TableHead className="h-9 text-right text-xs text-muted-foreground">Sicher</TableHead>
                  <TableHead className="h-9 text-xs text-muted-foreground">Status</TableHead>
                </TableRow>
              </TableHeader>
            </Table>
            <ScrollArea className="[&_[data-slot=scroll-area-viewport]]:max-h-60">
              <Table className="table-fixed" aria-label="Protokoll">
                <ColGroup />
                <TableBody>
                  {rows.map((e) => {
                    const isSel = e.id === selectedId
                    const dim = e.status === 'rückgängig' || e.status === 'abgelehnt'
                    const badge = STATUS_BADGE[e.status]
                    return (
                      <TableRow
                        key={e.id}
                        data-id={e.id}
                        data-state={isSel ? 'selected' : undefined}
                        aria-current={isSel || undefined}
                        tabIndex={0}
                        onClick={() => setSelectedId(e.id)}
                        onKeyDown={(ev) => onRowKey(ev, e.id)}
                        className="cursor-default outline-none focus-visible:bg-muted/70 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring/50"
                      >
                        <TableCell
                          className={cn('truncate font-medium', dim && 'text-muted-foreground')}
                          title={e.datei}
                        >
                          {e.datei}
                        </TableCell>
                        <TableCell className="truncate text-xs text-muted-foreground" title={e.zeit}>
                          {e.zeit}
                        </TableCell>
                        <TableCell
                          className={cn('truncate', dim && 'text-muted-foreground')}
                          title={e.nach || e.pfad}
                        >
                          {e.pfad || '–'}
                        </TableCell>
                        <TableCell className="text-right text-muted-foreground tabular-nums">
                          {e.konfidenz > 0 ? formatPercent(e.konfidenz) : '–'}
                        </TableCell>
                        <TableCell>
                          <Badge variant={badge.variant} className={badge.className}>
                            {e.status}
                          </Badge>
                        </TableCell>
                      </TableRow>
                    )
                  })}
                </TableBody>
              </Table>
            </ScrollArea>
          </div>
        )}

        {rows.length > 0 && (
          <div className="min-h-14 rounded-lg bg-muted/40 px-3 py-2 text-sm" aria-live="polite">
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

        <div className="mt-auto flex flex-wrap items-center gap-2">
          <Hint reason={!selected ? noSel : undone ? 'Dieser Eintrag wurde bereits rückgängig gemacht bzw. abgelehnt.' : undefined}>
            <Button
              variant="outline"
              size="sm"
              disabled={!selected || undone || pending !== null}
              onClick={() => void undo()}
            >
              {pending === 'undo' ? <Spinner className="size-3.5" /> : <Undo2Icon />}
              Rückgängig
            </Button>
          </Hint>
          <Hint reason={!selected ? noSel : undefined}>
            <Button
              variant="outline"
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
              variant="outline"
              size="sm"
              disabled={!selected || pending !== null}
              onClick={() => void show()}
            >
              {pending === 'show' ? <Spinner className="size-3.5" /> : <SearchIcon />}
              Im Explorer zeigen
            </Button>
          </Hint>
          <Button
            variant="secondary"
            size="sm"
            className="ml-auto"
            disabled={pending === 'check'}
            onClick={() => void check()}
          >
            {pending === 'check' ? <Spinner className="size-3.5" /> : <RefreshCwIcon />}
            Jetzt prüfen
          </Button>
        </div>
      </CardContent>
      <AssignDialog entry={assigning} onClose={() => setAssigning(null)} />
    </Card>
  )
}
