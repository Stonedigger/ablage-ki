import { useState, type ReactNode } from 'react'
import {
  ArrowDownIcon,
  ArrowUpIcon,
  FileTextIcon,
  FolderPlusIcon,
  PencilIcon,
  PlusIcon,
  SendIcon,
  Trash2Icon,
} from 'lucide-react'
import { toast } from 'sonner'
import { Hint, Tip } from '@/components/hint'
import { Spinner } from '@/components/spinner'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import { Button } from '@/components/ui/button'
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { ScrollArea } from '@/components/ui/scroll-area'
import { Skeleton } from '@/components/ui/skeleton'
import { api, isFail } from '@/lib/api'
import {
  appendChild,
  countNodes,
  createNode,
  findNode,
  insertAfter,
  locate,
  moveNode,
  nameTaken,
  removeNode,
  sanitizeName,
  toApi,
  updateNode,
  type TNode,
} from '@/lib/tree'
import { useApp } from '@/state/app'
import { DescriptionDialog } from './description-dialog'
import { FolderTree } from './folder-tree'

function ToolButton({
  icon,
  label,
  onClick,
  disabled,
  reason,
  iconOnly,
  collapse,
  variant = 'outline',
  tip,
}: {
  icon: ReactNode
  label: string
  onClick: () => void
  disabled?: boolean
  reason?: string
  iconOnly?: boolean
  /** Label verschwindet visuell, wenn die Werkzeugleiste schmal wird. */
  collapse?: boolean
  variant?: 'outline' | 'destructive'
  tip?: string
}) {
  const button = (
    <Button
      variant={variant}
      size={iconOnly ? 'icon-sm' : 'sm'}
      disabled={disabled}
      onClick={onClick}
      aria-label={iconOnly ? label : undefined}
    >
      {icon}
      {!iconOnly && (collapse ? <span className="@max-[34rem]:sr-only">{label}</span> : label)}
    </Button>
  )
  if (disabled && reason) return <Hint reason={reason}>{button}</Hint>
  if (tip || iconOnly || collapse) return <Tip label={tip ?? label}>{button}</Tip>
  return button
}

export function TreeCard() {
  const { tree, commitTree, struct } = useApp()
  const [selectedRaw, setSelected] = useState<string | null>(null)
  const [collapsed, setCollapsed] = useState<ReadonlySet<string>>(new Set())
  const [editingId, setEditingId] = useState<string | null>(null)
  const [descId, setDescId] = useState<string | null>(null)
  const [pendingDelete, setPendingDelete] = useState<TNode | null>(null)
  const [wish, setWish] = useState('')
  const [applying, setApplying] = useState(false)

  const selectedId = selectedRaw && findNode(tree, selectedRaw) ? selectedRaw : null
  const selected = selectedId ? findNode(tree, selectedId) : null
  const where = selectedId ? locate(tree, selectedId) : null
  const busy = struct.busy || applying

  const expand = (id: string, open = true) =>
    setCollapsed((prev) => {
      const next = new Set(prev)
      if (open) next.delete(id)
      else next.add(id)
      return next
    })
  const toggle = (id: string, open?: boolean) =>
    expand(id, open ?? collapsed.has(id))

  function addChild() {
    const siblings = selected ? selected.children : tree
    const node = createNode(siblings)
    commitTree(appendChild(tree, selectedId, node))
    if (selectedId) expand(selectedId)
    setSelected(node.id)
    setEditingId(node.id)
  }

  function addSibling() {
    const siblings = where ? where.siblings : tree
    const node = createNode(siblings)
    commitTree(selectedId ? insertAfter(tree, selectedId, node) : [...tree, node])
    setSelected(node.id)
    setEditingId(node.id)
  }

  function commitRename(id: string, raw: string) {
    setEditingId(null)
    const node = findNode(tree, id)
    const loc = locate(tree, id)
    if (!node || !loc) return
    const name = sanitizeName(raw)
    if (!name) {
      toast.error('Der Ordnername darf nicht leer sein.')
      return
    }
    if (name === node.name) return
    if (nameTaken(loc.siblings, name, id)) {
      toast.error(`Auf dieser Ebene gibt es schon einen Ordner „${name}“.`)
      return
    }
    commitTree(updateNode(tree, id, { name }))
  }

  function requestDelete(id: string) {
    const node = findNode(tree, id)
    if (!node) return
    if (node.children.length > 0) setPendingDelete(node)
    else deleteNode(node)
  }

  function deleteNode(node: TNode) {
    const loc = locate(tree, node.id)
    const before = tree
    const next =
      loc?.siblings[loc.index + 1]?.id ??
      loc?.siblings[loc.index - 1]?.id ??
      loc?.parent?.id ??
      null
    commitTree(removeNode(tree, node.id))
    setSelected(next)
    toast(`Ordner „${node.name}“ gelöscht.`, {
      action: { label: 'Rückgängig', onClick: () => commitTree(before) },
    })
  }

  async function applyWish() {
    const text = wish.trim()
    if (!text || busy || tree.length === 0) return
    setApplying(true)
    const r = await api.change_structure(toApi(tree), text)
    setApplying(false)
    if (isFail(r)) toast.error(r.error)
    else setWish('')
  }

  const descNode = descId ? findNode(tree, descId) : null
  const none = 'Zuerst einen Ordner in der Liste auswählen.'

  return (
    <Card className="min-h-0">
      <CardHeader>
        <CardTitle>2 · Prüfen und anpassen</CardTitle>
        <CardDescription>
          Doppelklick zum Umbenennen. Die Beschreibungen steuern später das
          Sortieren.
        </CardDescription>
      </CardHeader>
      <CardContent className="flex min-h-0 flex-1 flex-col gap-3">
        <div className="@container flex flex-wrap items-center gap-1.5">
          <ToolButton
            icon={<FolderPlusIcon />}
            label="Unterordner"
            disabled={busy}
            reason="Claude arbeitet gerade an der Struktur."
            onClick={addChild}
            tip={selected ? `Neuer Ordner in „${selected.name}“` : 'Neuer Ordner auf oberster Ebene'}
          />
          <ToolButton
            icon={<PlusIcon />}
            label="Ordner"
            disabled={busy}
            reason="Claude arbeitet gerade an der Struktur."
            onClick={addSibling}
            tip="Neuer Ordner auf derselben Ebene"
          />
          <ToolButton
            icon={<PencilIcon />}
            label="Umbenennen"
            collapse
            disabled={busy || !selected}
            reason={busy ? 'Claude arbeitet gerade an der Struktur.' : none}
            onClick={() => selectedId && setEditingId(selectedId)}
            tip="Umbenennen (F2)"
          />
          <ToolButton
            icon={<FileTextIcon />}
            label="Beschreibung"
            collapse
            tip="Beschreibung bearbeiten"
            disabled={busy || !selected}
            reason={busy ? 'Claude arbeitet gerade an der Struktur.' : none}
            onClick={() => selectedId && setDescId(selectedId)}
          />
          <div className="flex gap-1.5">
            <ToolButton
              iconOnly
              icon={<ArrowUpIcon />}
              label="Nach oben"
              disabled={busy || !where || where.index === 0}
              reason={
                !selected
                  ? none
                  : 'Der Ordner steht schon ganz oben in seiner Ebene.'
              }
              onClick={() => selectedId && commitTree(moveNode(tree, selectedId, -1))}
            />
            <ToolButton
              iconOnly
              icon={<ArrowDownIcon />}
              label="Nach unten"
              disabled={
                busy || !where || where.index === where.siblings.length - 1
              }
              reason={
                !selected
                  ? none
                  : 'Der Ordner steht schon ganz unten in seiner Ebene.'
              }
              onClick={() => selectedId && commitTree(moveNode(tree, selectedId, 1))}
            />
          </div>
          <div className="ml-auto">
            <ToolButton
              variant="destructive"
              icon={<Trash2Icon />}
              label="Löschen"
              collapse
              disabled={busy || !selected}
              reason={busy ? 'Claude arbeitet gerade an der Struktur.' : none}
              onClick={() => selectedId && requestDelete(selectedId)}
              tip="Löschen (Entf)"
            />
          </div>
        </div>

        <div className="relative min-h-40 flex-1 overflow-hidden rounded-lg border bg-background/50 dark:bg-background/30">
          {tree.length === 0 && !struct.busy ? (
            <div className="flex h-full flex-col items-center justify-center gap-2 p-6 text-center">
              <div className="flex size-10 items-center justify-center rounded-lg bg-muted text-muted-foreground">
                <FolderPlusIcon className="size-5" />
              </div>
              <p className="text-sm font-medium">Noch keine Ordner</p>
              <p className="max-w-xs text-sm text-muted-foreground">
                Links ein Bild oder eine Beschreibung angeben – oder mit
                „+ Unterordner“ von Hand beginnen.
              </p>
            </div>
          ) : (
            <ScrollArea className="h-full">
              <FolderTree
                nodes={tree}
                selectedId={selectedId}
                onSelect={setSelected}
                collapsed={collapsed}
                onToggle={toggle}
                editingId={editingId}
                onStartEdit={(id) => {
                  if (busy) return
                  setSelected(id)
                  setEditingId(id)
                }}
                onCommitEdit={commitRename}
                onCancelEdit={() => setEditingId(null)}
                onDelete={(id) => !busy && requestDelete(id)}
              />
            </ScrollArea>
          )}
          {struct.busy && (
            <div
              role="status"
              aria-live="polite"
              className="absolute inset-0 z-10 flex flex-col gap-3 bg-card/85 p-5 backdrop-blur-[2px]"
            >
              <div className="flex items-center gap-2 text-sm font-medium">
                <Spinner />
                {struct.text || 'Claude arbeitet an der Struktur …'}
              </div>
              <div className="flex flex-col gap-2">
                <Skeleton className="h-6 w-2/5" />
                <Skeleton className="ml-5 h-6 w-1/3" />
                <Skeleton className="ml-5 h-6 w-2/5" />
                <Skeleton className="h-6 w-1/2" />
                <Skeleton className="ml-5 h-6 w-1/3" />
              </div>
              <p className="text-xs text-muted-foreground">
                Das dauert meist 10–40 Sekunden.
              </p>
            </div>
          )}
        </div>

        <form
          className="flex gap-2"
          onSubmit={(e) => {
            e.preventDefault()
            void applyWish()
          }}
        >
          <Input
            value={wish}
            onChange={(e) => setWish(e.target.value)}
            aria-label="Änderungswunsch an Claude"
            placeholder="Änderungswunsch an Claude, z. B. „Jahresordner ergänzen“"
            disabled={busy || tree.length === 0}
            className="select-text"
          />
          <Hint
            reason={
              tree.length === 0
                ? 'Erst eine Struktur erstellen, dann kann Claude sie ändern.'
                : !wish.trim() && !busy
                  ? 'Zuerst einen Änderungswunsch eintippen.'
                  : undefined
            }
          >
            <Button
              type="submit"
              variant="secondary"
              disabled={busy || tree.length === 0 || !wish.trim()}
            >
              {applying ? <Spinner /> : <SendIcon />}
              Anwenden
            </Button>
          </Hint>
        </form>
      </CardContent>

      <DescriptionDialog
        node={descNode}
        onClose={() => setDescId(null)}
        onSave={(id, desc) => commitTree(updateNode(tree, id, { desc }))}
      />

      <AlertDialog
        open={pendingDelete !== null}
        onOpenChange={(o) => !o && setPendingDelete(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Ordner mit Unterordnern löschen?</AlertDialogTitle>
            <AlertDialogDescription>
              „{pendingDelete?.name}“ enthält{' '}
              {pendingDelete ? countNodes(pendingDelete.children) : 0} Unterordner, die ebenfalls aus der Struktur entfernt werden. Bereits angelegte
              Ordner auf der Festplatte bleiben unberührt.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Abbrechen</AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              onClick={() => pendingDelete && deleteNode(pendingDelete)}
            >
              Löschen
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </Card>
  )
}
