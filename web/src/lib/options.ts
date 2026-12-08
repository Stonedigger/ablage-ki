import type { ContentMode } from './types'

export const MODEL_PRESETS = [
  { value: 'haiku', label: 'Haiku', hint: 'schnell & günstig' },
  { value: 'sonnet', label: 'Sonnet', hint: 'ausgewogen' },
  { value: 'opus', label: 'Opus', hint: 'am genauesten' },
] as const

export const THRESHOLDS = [
  { value: 0.9, label: 'Vorsichtig', hint: 'im Zweifel nachfragen' },
  { value: 0.8, label: 'Normal', hint: '' },
  { value: 0.6, label: 'Mutig', hint: 'möglichst alles sortieren' },
] as const

export const CONTENT_MODES: {
  value: ContentMode
  label: string
  hint: string
}[] = [
  {
    value: 'name',
    label: 'Nur Dateiname und Titel',
    hint: 'Nur der Dateiname geht an Claude, der Inhalt bleibt auf dem Rechner.',
  },
  {
    value: 'auto',
    label: 'Dateiname – bei Unsicherheit auch Inhalt',
    hint: 'Claude sieht zuerst nur den Dateinamen und liest den Inhalt nur, wenn das nicht reicht.',
  },
  {
    value: 'always',
    label: 'Immer auch den Inhalt lesen',
    hint: 'Claude liest bei jeder Datei auch den Inhalt – am genauesten, aber der Inhalt wird übertragen.',
  },
]

export const IMAGE_EXT = /\.(png|jpe?g|gif|webp)$/i

export function splitStatus(text: string): { head: string; detail: string } {
  const i = text.indexOf(' – ')
  if (i < 0) return { head: text, detail: '' }
  return { head: text.slice(0, i), detail: text.slice(i + 3) }
}

export function formatPercent(conf: number): string {
  return `${Math.round(conf * 100)} %`
}
