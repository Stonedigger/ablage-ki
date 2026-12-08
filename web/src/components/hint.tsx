import type { ReactNode } from 'react'
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@/components/ui/tooltip'

/**
 * Erklärt per Tooltip, warum ein (deaktivierter) Bedienelement nicht benutzbar ist.
 * Ohne `reason` werden die Kinder unverändert gerendert.
 */
export function Hint({
  reason,
  children,
  side = 'top',
}: {
  reason?: string | false | null
  children: ReactNode
  side?: 'top' | 'bottom' | 'left' | 'right'
}) {
  if (!reason) return <>{children}</>
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <span className="inline-flex" tabIndex={0}>
          {children}
        </span>
      </TooltipTrigger>
      <TooltipContent side={side}>{reason}</TooltipContent>
    </Tooltip>
  )
}

/** Tooltip für immer aktive Elemente (z. B. Icon-Buttons). */
export function Tip({
  label,
  children,
  side = 'top',
}: {
  label: string
  children: ReactNode
  side?: 'top' | 'bottom' | 'left' | 'right'
}) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>{children}</TooltipTrigger>
      <TooltipContent side={side}>{label}</TooltipContent>
    </Tooltip>
  )
}
