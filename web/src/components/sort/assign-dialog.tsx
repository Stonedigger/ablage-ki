import { useState } from 'react'
import { toast } from 'sonner'
import { FolderTree } from '@/components/structure/folder-tree'
import { Spinner } from '@/components/spinner'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { ScrollArea } from '@/components/ui/scroll-area'
import { api, isFail } from '@/lib/api'
import { findNode, pathOf } from '@/lib/tree'
import type { Entry } from '@/lib/types'
import { useApp } from '@/state/app'

export function AssignDialog({
  entry,
  onClose,
}: {
  entry: Entry | null
  onClose: () => void
}) {
  return (
    <Dialog open={entry !== null} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="grid-cols-[minmax(0,1fr)] sm:max-w-md">
        {entry && <Body key={entry.id} entry={entry} onClose={onClose} />}
      </DialogContent>
    </Dialog>
  )
}

function Body({ entry, onClose }: { entry: Entry; onClose: () => void }) {
  const { tree } = useApp()
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [collapsed, setCollapsed] = useState<ReadonlySet<string>>(new Set())
  const [busy, setBusy] = useState(false)

  const target = selectedId && findNode(tree, selectedId) ? pathOf(tree, selectedId) : null

  async function submit() {
    if (!target || busy) return
    const path = target.join('/')
    setBusy(true)
    const r = await api.log_assign(entry.id, path)
    setBusy(false)
    if (isFail(r)) {
      toast.error(r.error)
      return
    }
    toast.success(`„${entry.datei}“ liegt jetzt in ${path}.`)
    onClose()
  }

  return (
    <div
      className="contents"
      onKeyDown={(e) => {
        if (e.key === 'Enter' && e.target === e.currentTarget.querySelector('[role=tree]')) {
          e.preventDefault()
          void submit()
        }
      }}
    >
      <DialogHeader>
        <DialogTitle>Von Hand zuordnen</DialogTitle>
        <DialogDescription className="break-words">
          In welchen Ordner soll „{entry.datei}“ verschoben werden?
        </DialogDescription>
      </DialogHeader>
      <div className="h-64 overflow-hidden rounded-lg border bg-background/50">
        {tree.length === 0 ? (
          <p className="p-6 text-center text-sm text-muted-foreground">
            Es gibt noch keine Ordnerstruktur. Legen Sie sie zuerst im Tab
            „Ordnerstruktur erstellen“ an.
          </p>
        ) : (
          <ScrollArea className="h-full">
            <FolderTree
              aria-label="Zielordner"
              nodes={tree}
              selectedId={selectedId}
              onSelect={setSelectedId}
              collapsed={collapsed}
              onToggle={(id, open) =>
                setCollapsed((prev) => {
                  const next = new Set(prev)
                  if (open ?? prev.has(id)) next.delete(id)
                  else next.add(id)
                  return next
                })
              }
              editingId={null}
              onStartEdit={() => {}}
              onCommitEdit={() => {}}
              onCancelEdit={() => {}}
              onDelete={() => {}}
            />
          </ScrollArea>
        )}
      </div>
      <p className="min-h-4 truncate text-xs text-muted-foreground" title={target?.join(' / ')}>
        {target ? `Ziel: ${target.join(' / ')}` : 'Ordner in der Liste auswählen.'}
      </p>
      <DialogFooter>
        <Button variant="outline" onClick={onClose} disabled={busy}>
          Abbrechen
        </Button>
        <Button disabled={!target || busy} onClick={() => void submit()}>
          {busy && <Spinner />}
          Hierher verschieben
        </Button>
      </DialogFooter>
    </div>
  )
}
