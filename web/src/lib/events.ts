import type { EventMap, EventType } from './types'

type Handler = (payload: unknown) => void

const MAX_BUFFER = 500
const handlers = new Map<string, Set<Handler>>()
let buffer: { type: string; payload: unknown }[] = []

/** Wird vom Backend über `window.__ablage_emit` aufgerufen. */
export function emit(type: string, payload?: unknown) {
  const set = handlers.get(type)
  if (!set || set.size === 0) {
    buffer.push({ type, payload })
    if (buffer.length > MAX_BUFFER) buffer = buffer.slice(-MAX_BUFFER)
    return
  }
  for (const handler of [...set]) {
    try {
      handler(payload)
    } catch (err) {
      console.error(`[ablage] Handler für "${type}" ist fehlgeschlagen`, err)
    }
  }
}

/** Registriert einen Handler; zuvor gepufferte Events dieses Typs werden sofort zugestellt. */
export function on<T extends EventType>(
  type: T,
  handler: (payload: EventMap[T]) => void,
): () => void {
  let set = handlers.get(type)
  if (!set) {
    set = new Set()
    handlers.set(type, set)
  }
  const h = handler as Handler
  set.add(h)

  const pending = buffer.filter((e) => e.type === type)
  if (pending.length > 0) {
    buffer = buffer.filter((e) => e.type !== type)
    for (const e of pending) {
      try {
        h(e.payload)
      } catch (err) {
        console.error(`[ablage] Handler für "${type}" ist fehlgeschlagen`, err)
      }
    }
  }
  return () => {
    set.delete(h)
  }
}

declare global {
  interface Window {
    __ablage_emit?: (type: string, payload?: unknown) => void
    pywebview?: { api: Record<string, (...args: never[]) => Promise<unknown>> }
  }
}

// Sofort beim Laden installieren – noch bevor React startet.
window.__ablage_emit = emit
