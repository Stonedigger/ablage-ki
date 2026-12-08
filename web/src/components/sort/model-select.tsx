import { useState } from 'react'
import { CheckIcon } from 'lucide-react'
import { toast } from 'sonner'
import { Spinner } from '@/components/spinner'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectSeparator,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { api, isFail } from '@/lib/api'
import { MODEL_PRESETS } from '@/lib/options'

const CUSTOM = '__custom__'

export function ModelSelect({
  id,
  label,
  value,
  onApply,
}: {
  id: string
  label: string
  value: string
  onApply: (model: string) => Promise<boolean>
}) {
  const isPreset = MODEL_PRESETS.some((p) => p.value === value)
  const [custom, setCustom] = useState(false)
  const [text, setText] = useState('')
  const [checking, setChecking] = useState(false)
  const [error, setError] = useState<string | null>(null)

  function reset() {
    setCustom(false)
    setText('')
    setError(null)
  }

  async function check() {
    const name = text.trim()
    if (!name || checking) return
    setChecking(true)
    setError(null)
    const r = await api.validate_model(name)
    if (isFail(r)) {
      setChecking(false)
      setError(r.error || 'Dieses Modell ist nicht erreichbar.')
      return
    }
    const ok = await onApply(name)
    setChecking(false)
    if (ok) {
      toast.success(`Modell „${name}“ funktioniert und ist aktiv.`)
      reset()
    }
  }

  return (
    <div className="flex flex-col gap-2">
      <Label htmlFor={id}>{label}</Label>
      <Select
        value={custom ? CUSTOM : value}
        onValueChange={(v) => {
          if (v === CUSTOM) {
            setCustom(true)
            return
          }
          reset()
          if (v !== value) void onApply(v)
        }}
      >
        <SelectTrigger id={id} className="w-full">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {MODEL_PRESETS.map((p) => (
            <SelectItem key={p.value} value={p.value}>
              {p.label} – {p.hint}
            </SelectItem>
          ))}
          {!isPreset && value && (
            <SelectItem value={value}>Eigenes Modell: {value}</SelectItem>
          )}
          <SelectSeparator />
          <SelectItem value={CUSTOM}>Eigenen Modellnamen eingeben …</SelectItem>
        </SelectContent>
      </Select>

      {custom && (
        <form
          className="flex flex-col gap-2"
          onSubmit={(e) => {
            e.preventDefault()
            void check()
          }}
        >
          <div className="flex gap-2">
            <Input
              autoFocus
              value={text}
              disabled={checking}
              aria-label={`${label}: eigener Modellname`}
              aria-invalid={error ? true : undefined}
              placeholder="Modellname, z. B. claude-sonnet-4-5"
              className="select-text"
              onChange={(e) => {
                setText(e.target.value)
                setError(null)
              }}
              onKeyDown={(e) => {
                if (e.key === 'Escape') {
                  e.stopPropagation()
                  reset()
                }
              }}
            />
            <Button type="submit" variant="secondary" disabled={!text.trim() || checking}>
              {checking ? <Spinner /> : <CheckIcon />}
              Prüfen
            </Button>
          </div>
          {checking && (
            <p className="text-xs text-muted-foreground" role="status">
              Modell wird getestet – das dauert etwa 5 Sekunden …
            </p>
          )}
          {error && (
            <div
              role="alert"
              className="flex items-start justify-between gap-2 rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs text-destructive"
            >
              <span className="min-w-0 break-words">{error}</span>
              <Button
                type="button"
                variant="ghost"
                size="xs"
                className="shrink-0 text-destructive hover:text-destructive"
                onClick={reset}
              >
                Zurücksetzen
              </Button>
            </div>
          )}
          {!checking && !error && (
            <p className="text-xs text-muted-foreground">
              Enter zum Prüfen. Bis dahin bleibt „{value}“ aktiv.
            </p>
          )}
        </form>
      )}
    </div>
  )
}
