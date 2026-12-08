import { useState, type ReactNode } from 'react'
import { ChevronDownIcon, UserRoundIcon } from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from '@/components/ui/collapsible'
import { Label } from '@/components/ui/label'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Separator } from '@/components/ui/separator'
import { Switch } from '@/components/ui/switch'
import { CONTENT_MODES, THRESHOLDS } from '@/lib/options'
import type { ContentMode } from '@/lib/types'
import { cn } from '@/lib/utils'
import { useApp } from '@/state/app'
import { ModelSelect } from './model-select'

function SwitchRow({
  id,
  label,
  hint,
  checked,
  onChange,
}: {
  id: string
  label: ReactNode
  hint?: string
  checked: boolean
  onChange: (v: boolean) => void
}) {
  return (
    <div className="flex items-start justify-between gap-4">
      <div className="flex min-w-0 flex-col gap-1">
        <Label htmlFor={id} className="cursor-pointer leading-snug">
          {label}
        </Label>
        {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
      </div>
      <Switch id={id} checked={checked} onCheckedChange={onChange} className="mt-px" />
    </div>
  )
}

export function SettingsCard() {
  const {
    config,
    setConfigValue,
    account,
    startSetup,
    autostart,
    setAutostart,
    version,
  } = useApp()
  const [advanced, setAdvanced] = useState(false)
  const mode = CONTENT_MODES.find((m) => m.value === config.content_mode) ?? CONTENT_MODES[0]
  const threshold = THRESHOLDS.reduce((best, t) =>
    Math.abs(t.value - config.threshold) < Math.abs(best.value - config.threshold) ? t : best,
  )

  return (
    <Card>
      <CardHeader>
        <CardTitle>Einstellungen</CardTitle>
        <CardDescription>Wirken sofort – speichern ist nicht nötig.</CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-5">
        <section className="flex flex-col gap-3" aria-labelledby="acct">
          <h3 id="acct" className="text-sm font-medium">
            Claude-Konto
          </h3>
          <div className="flex items-center gap-3 rounded-lg border bg-muted/30 px-3 py-2">
            <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-muted text-muted-foreground">
              <UserRoundIcon className="size-4" />
            </span>
            <div className="min-w-0">
              <p className="truncate text-sm font-medium" title={account ?? undefined}>
                {account ?? 'Nicht angemeldet'}
              </p>
              <p className="text-xs text-muted-foreground">
                {account ? 'Angemeldet' : 'Bitte neu anmelden'}
              </p>
            </div>
          </div>
          <div className="flex gap-2">
            <Button variant="outline" size="sm" onClick={() => void startSetup(false)}>
              Verbindung testen
            </Button>
            <Button variant="outline" size="sm" onClick={() => void startSetup(true)}>
              Neu anmelden
            </Button>
          </div>
        </section>

        <Separator />

        <section className="flex flex-col gap-4">
          <div className="flex flex-col gap-2">
            <Label htmlFor="content-mode">Was darf Claude zum Sortieren ansehen?</Label>
            <Select
              value={config.content_mode}
              onValueChange={(v) => void setConfigValue('content_mode', v as ContentMode)}
            >
              <SelectTrigger id="content-mode" className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {CONTENT_MODES.map((m) => (
                  <SelectItem key={m.value} value={m.value}>
                    {m.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <p className="text-xs text-muted-foreground">{mode.hint}</p>
          </div>

          <SwitchRow
            id="confirm"
            label="Vor jedem Einsortieren nachfragen"
            hint="Sie bestätigen jede Zuordnung in einem Fenster."
            checked={config.confirm}
            onChange={(v) => void setConfigValue('confirm', v)}
          />
          <SwitchRow
            id="autostart"
            label="Mit Windows starten"
            checked={autostart}
            onChange={(v) => void setAutostart(v)}
          />
          <SwitchRow
            id="theme"
            label="Dunkles Design"
            checked={config.theme === 'dark'}
            onChange={(v) => void setConfigValue('theme', v ? 'dark' : 'light')}
          />
        </section>

        <Separator />

        <Collapsible open={advanced} onOpenChange={setAdvanced}>
          <CollapsibleTrigger asChild>
            <Button
              variant="ghost"
              size="sm"
              className="-mx-2 w-[calc(100%+1rem)] justify-between px-2 font-medium"
            >
              Erweiterte Einstellungen
              <ChevronDownIcon
                className={cn('transition-transform', advanced && 'rotate-180')}
              />
            </Button>
          </CollapsibleTrigger>
          <CollapsibleContent>
            <div className="flex flex-col gap-4 pt-3">
              <ModelSelect
                id="model"
                label="KI-Modell zum Sortieren"
                value={config.model}
                onApply={(m) => setConfigValue('model', m)}
              />
              <ModelSelect
                id="model-struct"
                label="KI-Modell für die Struktur-Erstellung"
                value={config.model_struct}
                onApply={(m) => setConfigValue('model_struct', m)}
              />
              <div className="flex flex-col gap-2">
                <Label htmlFor="threshold">Bei Unsicherheit</Label>
                <Select
                  value={String(threshold.value)}
                  onValueChange={(v) => void setConfigValue('threshold', Number(v))}
                >
                  <SelectTrigger id="threshold" className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {THRESHOLDS.map((t) => (
                      <SelectItem key={t.value} value={String(t.value)}>
                        {t.hint ? `${t.label} – ${t.hint}` : t.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <SwitchRow
                id="rename"
                label="Dateien umbenennen (JJJJ-MM-TT_Art_Thema)"
                checked={config.rename}
                onChange={(v) => void setConfigValue('rename', v)}
              />
            </div>
          </CollapsibleContent>
        </Collapsible>

        {version && (
          <p className="text-xs text-muted-foreground">Ablage-KI · Version {version}</p>
        )}
      </CardContent>
    </Card>
  )
}
