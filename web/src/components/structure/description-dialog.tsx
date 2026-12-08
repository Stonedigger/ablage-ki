import { useState } from 'react'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import type { TNode } from '@/lib/tree'

export function DescriptionDialog({
  node,
  onClose,
  onSave,
}: {
  node: TNode | null
  onClose: () => void
  onSave: (id: string, desc: string) => void
}) {
  return (
    <Dialog open={node !== null} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="grid-cols-[minmax(0,1fr)] sm:max-w-md">
        {node && <Body key={node.id} node={node} onClose={onClose} onSave={onSave} />}
      </DialogContent>
    </Dialog>
  )
}

function Body({
  node,
  onClose,
  onSave,
}: {
  node: TNode
  onClose: () => void
  onSave: (id: string, desc: string) => void
}) {
  const [value, setValue] = useState(node.desc)
  const save = () => {
    onSave(node.id, value.trim())
    onClose()
  }
  return (
    <>
      <DialogHeader>
        <DialogTitle>Beschreibung</DialogTitle>
        <DialogDescription>
          Sie erklärt Claude, welche Dateien in „{node.name}“ gehören.
        </DialogDescription>
      </DialogHeader>
      <div className="flex flex-col gap-2">
        <Label htmlFor="folder-desc">Was gehört in diesen Ordner?</Label>
        <Textarea
          id="folder-desc"
          autoFocus
          value={value}
          className="max-h-48 min-h-24 select-text"
          placeholder="z. B. Rechnungen und Belege von Lieferanten"
          onChange={(e) => setValue(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
              e.preventDefault()
              save()
            }
          }}
        />
        <p className="text-xs text-muted-foreground">
          Strg + Enter zum Speichern.
        </p>
      </div>
      <DialogFooter>
        <Button variant="outline" onClick={onClose}>
          Abbrechen
        </Button>
        <Button onClick={save}>Speichern</Button>
      </DialogFooter>
    </>
  )
}
