import { useState } from 'react'
import { ArrowRightIcon, FolderOpenIcon } from 'lucide-react'
import { toast } from 'sonner'
import { Hint } from '@/components/hint'
import { Spinner } from '@/components/spinner'
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { api, isFail, type PlanResult } from '@/lib/api'
import { countNodes } from '@/lib/tree'
import { useApp } from '@/state/app'
import { SourceCard } from './source-card'
import { TreeCard } from './tree-card'

const MAX_LISTED = 12

export function StructureTab({ active }: { active: boolean }) {
  const { config, replaceConfig, tree, struct, setTab } = useApp()
  const total = countNodes(tree)
  const [changingRoot, setChangingRoot] = useState(false)
  const [planning, setPlanning] = useState(false)
  const [plan, setPlan] = useState<PlanResult | null>(null)
  const [creating, setCreating] = useState(false)

  async function changeRoot() {
    setChangingRoot(true)
    const r = await api.choose_root()
    setChangingRoot(false)
    if (isFail(r)) toast.error(r.error)
    else if (r) replaceConfig(r)
  }

  async function startCreate() {
    setPlanning(true)
    const r = await api.plan_folders()
    setPlanning(false)
    if (isFail(r)) {
      toast.error(r.error)
      return
    }
    if (r.new.length === 0) toast.info('Alle Ordner existieren bereits.')
    else setPlan(r)
  }

  async function create() {
    setCreating(true)
    const r = await api.create_folders()
    setCreating(false)
    setPlan(null)
    if (isFail(r)) {
      toast.error(r.error)
      return
    }
    if (r.errors.length > 0) {
      const [name, why] = r.errors[0]
      toast.error(
        `${r.errors.length} Ordner konnten nicht angelegt werden – z. B. „${name}“: ${why}`,
      )
    }
    if (r.made > 0) {
      toast.success(
        `${r.made} Ordner angelegt. Jetzt Dateien in den Dump-Ordner legen.`,
      )
      setTab('tab2')
    }
  }

  return (
    <div className="flex h-full min-h-0 flex-col gap-3">
      <div className="flex items-center gap-3">
        <Label htmlFor="root" className="shrink-0">
          Hauptordner
        </Label>
        <Input
          id="root"
          readOnly
          value={config.root}
          title={config.root}
          placeholder="Noch kein Hauptordner gewählt"
          className="select-text text-muted-foreground"
        />
        <Button
          variant="outline"
          disabled={changingRoot}
          onClick={() => void changeRoot()}
        >
          {changingRoot ? <Spinner /> : <FolderOpenIcon />}
          Ändern …
        </Button>
      </div>

      <div className="grid min-h-0 flex-1 grid-cols-[minmax(0,2fr)_minmax(0,3fr)] gap-4">
        <SourceCard active={active} />
        <TreeCard />
      </div>

      <div className="flex items-center justify-between gap-4 border-t pt-3">
        <p className="text-sm text-muted-foreground">
          {total > 0
            ? `${total} Ordner in der Struktur`
            : 'Noch keine Ordnerstruktur'}
        </p>
        <Hint
          reason={
            total === 0
              ? 'Erst eine Struktur erstellen – oder von Hand Ordner hinzufügen.'
              : struct.busy
                ? 'Claude arbeitet gerade an der Struktur.'
                : undefined
          }
        >
          <Button
            size="lg"
            disabled={total === 0 || struct.busy || planning}
            onClick={() => void startCreate()}
          >
            {planning ? <Spinner /> : null}
            Ordner jetzt anlegen
            {!planning && <ArrowRightIcon />}
          </Button>
        </Hint>
      </div>

      <AlertDialog
        open={plan !== null}
        onOpenChange={(o) => !o && !creating && setPlan(null)}
      >
        <AlertDialogContent className="grid-cols-[minmax(0,1fr)] sm:max-w-md">
          <AlertDialogHeader>
            <AlertDialogTitle>
              {plan?.new.length === 1
                ? '1 neuen Ordner anlegen?'
                : `${plan?.new.length} neue Ordner anlegen?`}
            </AlertDialogTitle>
            <AlertDialogDescription>
              Sie entstehen in „{config.root}“.
              {plan && plan.existing > 0
                ? ` ${plan.existing} Ordner gibt es schon und bleiben unverändert.`
                : ''}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <ul className="max-h-56 overflow-y-auto rounded-lg border bg-muted/30 p-2 text-sm">
            {plan?.new.slice(0, MAX_LISTED).map((p) => (
              <li key={p} className="truncate px-1 py-0.5" title={p}>
                {p}
              </li>
            ))}
            {plan && plan.new.length > MAX_LISTED && (
              <li className="px-1 py-0.5 text-muted-foreground">
                … und {plan.new.length - MAX_LISTED} weitere
              </li>
            )}
          </ul>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={creating}>Abbrechen</AlertDialogCancel>
            <Button disabled={creating} onClick={() => void create()}>
              {creating && <Spinner />}
              Ordner anlegen
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}
