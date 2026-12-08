import { useState } from 'react'
import {
  CheckCircle2Icon,
  CircleIcon,
  CopyIcon,
  FolderTreeIcon,
  RotateCcwIcon,
  XCircleIcon,
} from 'lucide-react'
import { toast } from 'sonner'
import { Spinner } from '@/components/spinner'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { useApp } from '@/state/app'
import type { SetupStepState } from '@/lib/types'

const STEP_LABELS = [
  'Claude-Programm',
  'Anmeldung bei Claude',
  'Verbindung testen',
]

function StepIcon({ state }: { state: SetupStepState }) {
  switch (state) {
    case 'run':
      return <Spinner className="text-foreground" />
    case 'ok':
      return <CheckCircle2Icon className="size-4 shrink-0 text-success" />
    case 'err':
      return <XCircleIcon className="size-4 shrink-0 text-destructive" />
    default:
      return <CircleIcon className="size-4 shrink-0 text-muted-foreground/50" />
  }
}

export function SetupScreen() {
  const { setup, startSetup, version } = useApp()
  const [copied, setCopied] = useState(false)
  const failed = setup.error !== null || setup.steps.some((s) => s.state === 'err')

  async function copyUrl() {
    if (!setup.url) return
    try {
      await navigator.clipboard.writeText(setup.url)
      setCopied(true)
      setTimeout(() => setCopied(false), 1800)
    } catch {
      toast.error('Kopieren nicht möglich – bitte den Link im Feld markieren (Strg+A, Strg+C).')
    }
  }

  return (
    <div
      className="absolute inset-0 z-40 flex items-center justify-center overflow-y-auto bg-background p-6"
      role="region"
      aria-label="Einrichtung"
    >
      <div className="flex w-full max-w-sm flex-col gap-8 py-4">
        <div className="flex flex-col items-center gap-4 text-center">
          <div className="flex size-12 items-center justify-center rounded-xl bg-primary text-primary-foreground">
            <FolderTreeIcon className="size-6" />
          </div>
          <div className="space-y-1.5">
            <h1 className="text-xl font-semibold tracking-tight">
              Willkommen bei Ablage-KI
            </h1>
            <p className="text-sm text-muted-foreground">
              {failed
                ? 'Das hat leider nicht geklappt.'
                : 'Einen Moment – die Verbindung zu Claude wird eingerichtet.'}
            </p>
          </div>
        </div>

        <ol className="flex flex-col gap-4">
          {setup.steps.map((step, i) => (
            <li
              key={i}
              className="flex items-start gap-3"
              aria-current={step.state === 'run' ? 'step' : undefined}
            >
              <span className="mt-0.5">
                <StepIcon state={step.state} />
              </span>
              <div className="min-w-0 flex-1">
                <div
                  className={
                    step.state === 'wait'
                      ? 'text-sm font-medium text-muted-foreground'
                      : 'text-sm font-medium'
                  }
                >
                  {STEP_LABELS[i]}
                </div>
                {step.text && (
                  <p
                    className={
                      step.state === 'err'
                        ? 'text-sm text-destructive'
                        : 'text-sm text-muted-foreground'
                    }
                  >
                    {step.text}
                  </p>
                )}
              </div>
            </li>
          ))}
        </ol>

        {setup.url && !failed && (
          <div className="flex flex-col gap-2 rounded-lg bg-muted/50 p-3">
            <Label htmlFor="setup-url" className="leading-snug">
              Der Browser öffnet sich nicht? Öffnen Sie diesen Link selbst:
            </Label>
            <div className="flex gap-2">
              <Input
                id="setup-url"
                readOnly
                value={setup.url}
                className="select-text font-mono text-xs"
                onFocus={(e) => e.currentTarget.select()}
              />
              <Button variant="outline" onClick={copyUrl}>
                <CopyIcon />
                {copied ? 'Kopiert' : 'Kopieren'}
              </Button>
            </div>
          </div>
        )}

        {failed && (
          <div className="flex flex-col gap-4">
            <p role="alert" className="text-sm text-destructive">
              {setup.error ?? 'Ein Schritt ist fehlgeschlagen.'}
            </p>
            <div className="flex items-center gap-2">
              <Button className="flex-1" onClick={() => void startSetup(false)}>
                <RotateCcwIcon />
                Erneut versuchen
              </Button>
              <Button variant="ghost" onClick={() => void startSetup(true)}>
                Neu anmelden
              </Button>
            </div>
          </div>
        )}

        {version && (
          <p className="text-center text-xs text-muted-foreground tabular-nums">
            Version {version}
          </p>
        )}
      </div>
    </div>
  )
}
