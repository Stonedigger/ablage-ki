import { useEffect, useRef, useState, type KeyboardEvent } from 'react'
import { ChevronRightIcon, FolderIcon, FolderOpenIcon } from 'lucide-react'
import { Input } from '@/components/ui/input'
import { MAX_NAME, visibleRows, type TNode } from '@/lib/tree'
import { cn } from '@/lib/utils'

type Props = {
  nodes: TNode[]
  selectedId: string | null
  onSelect: (id: string | null) => void
  collapsed: ReadonlySet<string>
  onToggle: (id: string, open?: boolean) => void
  editingId: string | null
  onStartEdit: (id: string) => void
  onCommitEdit: (id: string, name: string) => void
  onCancelEdit: () => void
  onDelete: (id: string) => void
  'aria-label'?: string
}

const indent = (depth: number) => 6 + depth * 18

export function FolderTree({
  nodes,
  selectedId,
  onSelect,
  collapsed,
  onToggle,
  editingId,
  onStartEdit,
  onCommitEdit,
  onCancelEdit,
  onDelete,
  ...rest
}: Props) {
  const containerRef = useRef<HTMLDivElement>(null)
  const rows = visibleRows(nodes, collapsed)

  // Auswahl sichtbar halten (Tastatur, neu angelegte Ordner).
  useEffect(() => {
    if (!selectedId) return
    document
      .getElementById(rowDomId(selectedId))
      ?.scrollIntoView({ block: 'nearest' })
  }, [selectedId, rows.length])

  function onKeyDown(e: KeyboardEvent<HTMLDivElement>) {
    if (e.target !== e.currentTarget || editingId) return
    const idx = rows.findIndex((r) => r.node.id === selectedId)
    const cur = idx >= 0 ? rows[idx] : null
    const go = (i: number) => {
      const r = rows[Math.max(0, Math.min(rows.length - 1, i))]
      if (r) onSelect(r.node.id)
    }
    switch (e.key) {
      case 'ArrowDown':
        e.preventDefault()
        go(idx < 0 ? 0 : idx + 1)
        break
      case 'ArrowUp':
        e.preventDefault()
        go(idx < 0 ? rows.length - 1 : idx - 1)
        break
      case 'Home':
        e.preventDefault()
        go(0)
        break
      case 'End':
        e.preventDefault()
        go(rows.length - 1)
        break
      case 'ArrowRight':
        if (cur?.node.children.length) {
          e.preventDefault()
          if (collapsed.has(cur.node.id)) onToggle(cur.node.id, true)
          else go(idx + 1)
        }
        break
      case 'ArrowLeft':
        if (cur) {
          e.preventDefault()
          if (cur.node.children.length && !collapsed.has(cur.node.id)) {
            onToggle(cur.node.id, false)
          } else if (cur.parentId) onSelect(cur.parentId)
        }
        break
      case 'F2':
        if (cur) {
          e.preventDefault()
          onStartEdit(cur.node.id)
        }
        break
      case 'Delete':
        if (cur) {
          e.preventDefault()
          onDelete(cur.node.id)
        }
        break
      case 'Escape':
        if (selectedId) onSelect(null)
        break
    }
  }

  return (
    <div
      ref={containerRef}
      role="tree"
      tabIndex={0}
      aria-label={rest['aria-label'] ?? 'Ordnerstruktur'}
      aria-activedescendant={selectedId ? rowDomId(selectedId) : undefined}
      onKeyDown={onKeyDown}
      className="flex min-h-full flex-col gap-px rounded-lg p-1.5 outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
      onClick={(e) => {
        if (e.target === e.currentTarget) onSelect(null)
      }}
    >
      {rows.map(({ node, depth }) => {
        const hasKids = node.children.length > 0
        const open = hasKids && !collapsed.has(node.id)
        const selected = node.id === selectedId
        const editing = node.id === editingId
        return (
          <div
            key={node.id}
            id={rowDomId(node.id)}
            role="treeitem"
            aria-level={depth + 1}
            aria-selected={selected}
            aria-expanded={hasKids ? open : undefined}
            style={{ paddingLeft: indent(depth) }}
            className={cn(
              'flex h-8 shrink-0 cursor-default items-center gap-1 rounded-md pr-2 text-sm',
              selected
                ? 'bg-accent text-accent-foreground ring-1 ring-inset ring-foreground/10'
                : 'hover:bg-muted/50',
            )}
            onClick={() => {
              onSelect(node.id)
              containerRef.current?.focus()
            }}
            onDoubleClick={() => onStartEdit(node.id)}
          >
            <button
              type="button"
              tabIndex={-1}
              aria-hidden
              className={cn(
                'flex size-5 shrink-0 items-center justify-center rounded text-muted-foreground hover:bg-foreground/10',
                !hasKids && 'invisible',
              )}
              onClick={(e) => {
                e.stopPropagation()
                onToggle(node.id)
              }}
              onDoubleClick={(e) => e.stopPropagation()}
            >
              <ChevronRightIcon
                className={cn('size-3.5 transition-transform', open && 'rotate-90')}
              />
            </button>
            {open ? (
              <FolderOpenIcon className="size-4 shrink-0 text-muted-foreground" />
            ) : (
              <FolderIcon className="size-4 shrink-0 text-muted-foreground" />
            )}
            {editing ? (
              <RenameInput
                initial={node.name}
                onCommit={(v) => onCommitEdit(node.id, v)}
                onCancel={onCancelEdit}
              returnFocus={() => containerRef.current?.focus()}
              />
            ) : (
              <>
                <span className="shrink-0 truncate font-medium" style={{ maxWidth: '60%' }}>
                  {node.name}
                </span>
                {node.desc && (
                  <span
                    className="min-w-0 flex-1 truncate text-xs text-muted-foreground"
                    title={node.desc}
                  >
                    {node.desc}
                  </span>
                )}
              </>
            )}
          </div>
        )
      })}
    </div>
  )
}

export const rowDomId = (id: string) => `tree-row-${id}`

function RenameInput({
  initial,
  onCommit,
  onCancel,
  returnFocus,
}: {
  initial: string
  onCommit: (value: string) => void
  onCancel: () => void
  returnFocus: () => void
}) {
  const [value, setValue] = useState(initial)
  const ref = useRef<HTMLInputElement>(null)
  const done = useRef(false)

  useEffect(() => {
    ref.current?.focus()
    ref.current?.select()
  }, [])

  const finish = (commit: boolean, viaKeyboard = false) => {
    if (done.current) return
    done.current = true
    if (commit) onCommit(value)
    else onCancel()
    if (viaKeyboard) setTimeout(returnFocus, 0)
  }

  return (
    <Input
      ref={ref}
      value={value}
      maxLength={MAX_NAME + 20}
      aria-label="Ordnername"
      className="h-6 min-w-0 flex-1 select-text px-1.5 py-0 text-sm"
      onChange={(e) => setValue(e.target.value)}
      onClick={(e) => e.stopPropagation()}
      onDoubleClick={(e) => e.stopPropagation()}
      onBlur={() => finish(true)}
      onKeyDown={(e) => {
        e.stopPropagation()
        if (e.key === 'Enter') {
          e.preventDefault()
          finish(true, true)
        } else if (e.key === 'Escape') {
          e.preventDefault()
          finish(false, true)
        }
      }}
    />
  )
}
