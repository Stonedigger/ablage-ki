import { useRef, useState } from 'react'
import { FileIcon } from 'lucide-react'
import { toast } from 'sonner'
import { useBus } from '@/hooks/use-bus'
import { Button } from '@/components/ui/button'
import {
  AlertDialog,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import { Label } from '@/components/ui/label'
import { Progress } from '@/components/ui/progress'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { api, isFail } from '@/lib/api'
import { formatPercent } from '@/lib/options'
import type { AskEvent } from '@/lib/types'

/** Sammelt `ask`-Events in einer Warteschlange und zeigt immer die erste Rückfrage. */
export function AskHost() {
  const [queue, setQueue] = useState<AskEvent[]>([])
  useBus('ask', (ask) =>
    setQueue((q) => (q.some((x) => x.id === ask.id) ? q : [...q, ask])),
  )
  const current = queue[0]
  if (!current) return null
  return (
    <AskDialog
      key={current.id}
      ask={current}
      waiting={queue.length - 1}
      onDone={() => setQueue((q) => q.filter((x) => x.id !== current.id))}
    />
  )
}

function AskDialog({
  ask,
  waiting,
  onDone,
}: {
  ask: AskEvent
  waiting: number
  onDone: () => void
}) {
  const choices = ask.choices.includes(ask.target)
    ? ask.choices
    : [ask.target, ...ask.choices]
  const [value, setValue] = useState(ask.target)
  const [busy, setBusy] = useState(false)
  const primary = useRef<HTMLButtonElement>(null)

  async function answer(kind: 'move' | 'skip' | 'never') {
    if (busy) return
    setBusy(true)
    const chosen = kind === 'skip' ? null : value
    const r =
      kind === 'never'
        ? await api.proposal_never_ask(ask.id, chosen)
        : await api.answer_proposal(ask.id, chosen)
    if (isFail(r)) toast.error(r.error)
    else if (kind === 'never')
      toast.info('Es wird nicht mehr nachgefragt. Das lässt sich unter „Einstellungen“ wieder einschalten.')
    onDone()
  }

  return (
    <AlertDialog open>
      <AlertDialogContent
        className="grid-cols-[minmax(0,1fr)] sm:max-w-md"
        onEscapeKeyDown={(e) => e.preventDefault()}
        onOpenAutoFocus={(e) => {
          e.preventDefault()
          primary.current?.focus()
        }}
      >
        <AlertDialogHeader>
          <AlertDialogTitle>Datei einsortieren?</AlertDialogTitle>
          <AlertDialogDescription>
            Claude schlägt einen Zielordner vor. Bitte bestätigen oder ändern.
          </AlertDialogDescription>
        </AlertDialogHeader>

        <div className="flex items-start gap-3 rounded-lg bg-muted/50 px-3 py-2.5">
          <FileIcon className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
          <p className="min-w-0 text-sm font-medium break-all">{ask.file}</p>
        </div>

        <div className="flex flex-col gap-2">
          <Label htmlFor="ask-target">Zielordner</Label>
          <Select value={value} onValueChange={setValue} disabled={busy}>
            <SelectTrigger id="ask-target" className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {choices.map((c) => (
                <SelectItem key={c} value={c}>
                  {c}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <div className="flex flex-col gap-1.5">
          <Progress
            value={Math.round(ask.conf * 100)}
            aria-label="Sicherheit"
            className="h-1.5"
          />
          <p className="text-xs text-muted-foreground tabular-nums">
            <span className="font-medium text-foreground">
              Sicherheit {formatPercent(ask.conf)}
            </span>
            {ask.reason && ` · ${ask.reason}`}
          </p>
        </div>

        {waiting > 0 && (
          <p className="text-xs text-muted-foreground">
            Danach {waiting === 1 ? 'wartet noch 1 weitere Rückfrage' : `warten noch ${waiting} weitere Rückfragen`}.
          </p>
        )}

        <AlertDialogFooter className="items-center sm:justify-end">
          <Button
            variant="ghost"
            disabled={busy}
            className="text-muted-foreground sm:mr-auto"
            onClick={() => void answer('never')}
          >
            Nicht mehr fragen
          </Button>
          <Button variant="outline" disabled={busy} onClick={() => void answer('skip')}>
            Nicht verschieben
          </Button>
          <Button ref={primary} disabled={busy} onClick={() => void answer('move')}>
            Einsortieren
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}
