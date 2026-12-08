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
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Progress } from '@/components/ui/progress'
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
      return <CheckCircle2Icon className="size-4 shrink-0 text-emerald-500" />
    case 'err':
      return <XCircleIcon className="size-4 shrink-0 text-destructive" />
    default:
      return <CircleIcon className="size-4 shrink-0 text-muted-foreground/50" />
  }
}

export function SetupScreen() {
  const { setup, startSetup, version } = useApp()
  const [copied, setCopied] = useState(false)
  const done = setup.steps.filter((s) => s.state === 'ok').length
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
      <div className="flex w-full max-w-md flex-col gap-6 py-4">
        <div className="flex flex-col items-center gap-3 text-center">
          <div className="flex size-11 items-center justify-center rounded-xl bg-primary text-primary-foreground">
            <FolderTreeIcon className="size-5" />
          </div>
          <div className="space-y-1">
            <h1 className="text-xl font-semibold tracking-tight">
              Willkommen bei Ablage-KI
            </h1>
            <p className="text-sm text-muted-foreground">
              Einen Moment – die Verbindung zu Claude wird eingerichtet.
            </p>
          </div>
        </div>

        <Card>
          <CardHeader>
            <CardTitle>Einrichtung</CardTitle>
            <CardDescription>
              {failed
                ? 'Das hat leider nicht geklappt.'
                : `Schritt ${Math.min(done + 1, 3)} von 3`}
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-4">
            <Progress
              value={(done / 3) * 100}
              aria-label="Fortschritt der Einrichtung"
            />
            <ol className="flex flex-col gap-3">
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
                            ? 'text-xs text-destructive'
                            : 'text-xs text-muted-foreground'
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
              <div className="flex flex-col gap-2 rounded-lg border bg-muted/30 p-3">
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
              <div
                role="alert"
                className="rounded-lg border border-destructive/30 bg-destructive/10 p-3 text-sm text-destructive"
              >
                {setup.error ?? 'Ein Schritt ist fehlgeschlagen.'}
              </div>
            )}
          </CardContent>
          {failed && (
            <div className="flex items-center justify-end gap-2 px-4">
              <Button variant="outline" onClick={() => void startSetup(true)}>
                Neu anmelden
              </Button>
              <Button onClick={() => void startSetup(false)}>
                <RotateCcwIcon />
                Erneut versuchen
              </Button>
            </div>
          )}
        </Card>

        {version && (
          <p className="text-center text-xs text-muted-foreground">
            Version {version}
          </p>
        )}
      </div>
    </div>
  )
}
