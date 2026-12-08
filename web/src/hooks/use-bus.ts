import { useEffect, useRef } from 'react'
import { on } from '@/lib/events'
import type { EventMap, EventType } from '@/lib/types'

/** Abonniert ein Backend-Event; der Handler darf sich bei jedem Render ändern. */
export function useBus<T extends EventType>(
  type: T,
  handler: (payload: EventMap[T]) => void,
) {
  const ref = useRef(handler)
  ref.current = handler
  useEffect(() => on(type, (p) => ref.current(p)), [type])
}
