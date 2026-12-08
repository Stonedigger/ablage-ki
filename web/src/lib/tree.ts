import type { Node } from './types'

/** Knoten mit stabiler UI-ID (wird vor dem Speichern wieder entfernt). */
export type TNode = {
  id: string
  name: string
  desc: string
  children: TNode[]
}

export const MAX_NAME = 60
export const DEFAULT_NAME = 'Neuer Ordner'

let seq = 0
const newId = () => `n${++seq}`

/** Ordnernamen bereinigen: unzulässige Zeichen -> "-", trimmen, führende `_ . Leerzeichen` weg, max. 60 Zeichen. */
export function sanitizeName(raw: string): string {
  return raw
    .replace(/[<>:"/\\|?*]/g, '-')
    .trim()
    .replace(/^[_.\s]+/, '')
    .slice(0, MAX_NAME)
    .replace(/[.\s]+$/, '')
}

export function fromApi(nodes: Node[]): TNode[] {
  return nodes.map((n) => ({
    id: newId(),
    name: sanitizeName(n.name ?? '') || 'Ordner',
    desc: n.desc ?? '',
    children: fromApi(n.children ?? []),
  }))
}

export function toApi(nodes: TNode[]): Node[] {
  return nodes.map((n) => ({
    name: sanitizeName(n.name) || 'Ordner',
    desc: n.desc,
    children: toApi(n.children),
  }))
}

export function countNodes(nodes: TNode[]): number {
  let n = 0
  for (const node of nodes) n += 1 + countNodes(node.children)
  return n
}

export function findNode(nodes: TNode[], id: string): TNode | null {
  for (const node of nodes) {
    if (node.id === id) return node
    const hit = findNode(node.children, id)
    if (hit) return hit
  }
  return null
}

/** Liste der Geschwister, in der `id` liegt, samt Position und Elternknoten. */
export function locate(
  nodes: TNode[],
  id: string,
  parent: TNode | null = null,
): { siblings: TNode[]; index: number; parent: TNode | null } | null {
  const index = nodes.findIndex((n) => n.id === id)
  if (index >= 0) return { siblings: nodes, index, parent }
  for (const node of nodes) {
    const hit = locate(node.children, id, node)
    if (hit) return hit
  }
  return null
}

export function pathOf(nodes: TNode[], id: string): string[] | null {
  for (const node of nodes) {
    if (node.id === id) return [node.name]
    const sub = pathOf(node.children, id)
    if (sub) return [node.name, ...sub]
  }
  return null
}

function mapNode(
  nodes: TNode[],
  id: string,
  fn: (n: TNode) => TNode,
): TNode[] {
  return nodes.map((n) =>
    n.id === id
      ? fn(n)
      : n.children.length
        ? { ...n, children: mapNode(n.children, id, fn) }
        : n,
  )
}

export function updateNode(
  nodes: TNode[],
  id: string,
  patch: Partial<Pick<TNode, 'name' | 'desc'>>,
): TNode[] {
  return mapNode(nodes, id, (n) => ({ ...n, ...patch }))
}

export function removeNode(nodes: TNode[], id: string): TNode[] {
  return nodes
    .filter((n) => n.id !== id)
    .map((n) =>
      n.children.length ? { ...n, children: removeNode(n.children, id) } : n,
    )
}

export function nameTaken(
  siblings: TNode[],
  name: string,
  exceptId?: string,
): boolean {
  const key = name.toLocaleLowerCase('de')
  return siblings.some(
    (s) => s.id !== exceptId && s.name.toLocaleLowerCase('de') === key,
  )
}

export function uniqueName(siblings: TNode[], base = DEFAULT_NAME): string {
  if (!nameTaken(siblings, base)) return base
  for (let i = 2; ; i++) {
    const candidate = `${base} ${i}`
    if (!nameTaken(siblings, candidate)) return candidate
  }
}

export function createNode(siblings: TNode[]): TNode {
  return { id: newId(), name: uniqueName(siblings), desc: '', children: [] }
}

/** Neuen Knoten als letztes Kind von `parentId` (null = oberste Ebene). */
export function appendChild(
  nodes: TNode[],
  parentId: string | null,
  node: TNode,
): TNode[] {
  if (parentId === null) return [...nodes, node]
  return mapNode(nodes, parentId, (p) => ({
    ...p,
    children: [...p.children, node],
  }))
}

/** Neuen Knoten direkt hinter `siblingId` einfügen. */
export function insertAfter(
  nodes: TNode[],
  siblingId: string,
  node: TNode,
): TNode[] {
  const idx = nodes.findIndex((n) => n.id === siblingId)
  if (idx >= 0) return [...nodes.slice(0, idx + 1), node, ...nodes.slice(idx + 1)]
  return nodes.map((n) =>
    n.children.length
      ? { ...n, children: insertAfter(n.children, siblingId, node) }
      : n,
  )
}

/** Verschiebt einen Knoten innerhalb seiner Geschwister. */
export function moveNode(nodes: TNode[], id: string, dir: -1 | 1): TNode[] {
  const idx = nodes.findIndex((n) => n.id === id)
  if (idx >= 0) {
    const to = idx + dir
    if (to < 0 || to >= nodes.length) return nodes
    const next = [...nodes]
    ;[next[idx], next[to]] = [next[to], next[idx]]
    return next
  }
  return nodes.map((n) =>
    n.children.length ? { ...n, children: moveNode(n.children, id, dir) } : n,
  )
}

export type Row = { node: TNode; depth: number; parentId: string | null }

/** Sichtbare Zeilen in Anzeigereihenfolge (eingeklappte Äste ausgelassen). */
export function visibleRows(
  nodes: TNode[],
  collapsed: ReadonlySet<string>,
  depth = 0,
  parentId: string | null = null,
  out: Row[] = [],
): Row[] {
  for (const node of nodes) {
    out.push({ node, depth, parentId })
    if (node.children.length && !collapsed.has(node.id)) {
      visibleRows(node.children, collapsed, depth + 1, node.id, out)
    }
  }
  return out
}
