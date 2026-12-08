import { useMemo, useState } from 'react'
import { FolderOpenIcon, UploadCloudIcon } from 'lucide-react'
import { toast } from 'sonner'
import { Spinner } from '@/components/spinner'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Label } from '@/components/ui/label'
import { Switch } from '@/components/ui/switch'
import { api, isFail } from '@/lib/api'
import { splitStatus } from '@/lib/options'
import type { StatusLevel } from '@/lib/types'
import { cn } from '@/lib/utils'
import { useApp } from '@/state/app'

const DOT: Record<Exclude<StatusLevel, 'busy'>, string> = {
  ok: 'bg-emerald-500 shadow-[0_0_0_4px] shadow-emerald-500/15',
  warn: 'bg-amber-500 shadow-[0_0_0_4px] shadow-amber-500/15',
  error: 'bg-destructive shadow-[0_0_0_4px] shadow-destructive/15',
  off: 'bg-muted-foreground/50 shadow-[0_0_0_4px] shadow-muted-foreground/10',
}

export function StatusIndicator({ level }: { level: StatusLevel }) {
  return (
    <span className="flex size-5 shrink-0 items-center justify-center" aria-hidden>
      {level === 'busy' ? (
        <Spinner className="size-5 text-foreground" />
      ) : (
        <span className={cn('size-2.5 rounded-full', DOT[level])} />
      )}
    </span>
  )
}

export function StatusCard() {
  const { status, config, setConfigValue, log } = useApp()
  const { head, detail } = splitStatus(status.text)
  const [picking, setPicking] = useState(false)

  const { sorted, unclear } = useMemo(() => {
    let sorted = 0
    let unclear = 0
    for (const e of log) {
      if (e.status === 'sortiert' || e.status === 'manuell' || e.status === 'duplikat') sorted++
      else if (e.status === 'unklar') unclear++
    }
    return { sorted, unclear }
  }, [log])

  async function chooseFiles() {
    if (picking) return
    setPicking(true)
    const r = await api.choose_files()
    setPicking(false)
    if (isFail(r)) toast.error(r.error)
    else if (r.count > 0)
      toast.success(
        r.count === 1
          ? '1 Datei in den Dump-Ordner kopiert.'
          : `${r.count} Dateien in den Dump-Ordner kopiert.`,
      )
  }

  async function changeDump() {
    const r = await api.choose_dump()
    if (isFail(r)) toast.error(r.error)
  }

  async function openDump() {
    const r = await api.open_path('dump')
    if (isFail(r)) toast.error(r.error)
  }

  return (
    <Card>
      <CardContent className="flex flex-col gap-4">
        <div className="flex items-center gap-3">
          <StatusIndicator level={status.level} />
          <div className="min-w-0 flex-1" role="status" aria-live="polite">
            <p className="truncate text-base leading-tight font-medium" title={head}>
              {head}
            </p>
            {detail && (
              <p className="truncate text-sm text-muted-foreground" title={detail}>
                {detail}
              </p>
            )}
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <Label htmlFor="watch" className="cursor-pointer">
              Automatisch sortieren
            </Label>
            <Switch
              id="watch"
              checked={config.watch}
              onCheckedChange={(v) => void setConfigValue('watch', v)}
            />
          </div>
        </div>

        <p className="text-sm text-muted-foreground">
          {log.length === 0 ? (
            'Noch keine Datei verarbeitet.'
          ) : (
            <>
              <span className="font-medium text-foreground">
                {sorted} {sorted === 1 ? 'Datei' : 'Dateien'}
              </span>{' '}
              einsortiert
              {unclear > 0 && (
                <>
                  {' · '}
                  <span className="font-medium text-amber-600 dark:text-amber-400">
                    {unclear}
                  </span>{' '}
                  {unclear === 1 ? 'wartet' : 'warten'} auf Ihre Zuordnung
                  (Ordner „_Unklar“)
                </>
              )}
            </>
          )}
        </p>

        <div
          role="button"
          tabIndex={0}
          aria-label="Dateien auswählen und in den Dump-Ordner kopieren"
          aria-busy={picking}
          onClick={() => void chooseFiles()}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault()
              void chooseFiles()
            }
          }}
          className="flex items-center gap-4 rounded-lg border border-dashed border-input px-4 py-4 text-left outline-none transition-colors hover:bg-muted/50 focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
        >
          <div className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-muted text-muted-foreground">
            {picking ? <Spinner /> : <UploadCloudIcon className="size-5" />}
          </div>
          <div className="min-w-0">
            <p className="text-sm font-medium">Dateien hier ablegen</p>
            <p className="text-xs text-muted-foreground">
              Dateien aus dem Explorer auf dieses Fenster ziehen – oder klicken und
              auswählen. Sie landen im Dump-Ordner und werden automatisch
              einsortiert.
            </p>
          </div>
        </div>

        <div className="flex flex-col gap-2">
          <div className="flex flex-wrap gap-2">
            <Button onClick={() => void openDump()}>
              <FolderOpenIcon />
              Dump-Ordner öffnen
            </Button>
            <Button variant="outline" onClick={() => void changeDump()}>
              Ändern …
            </Button>
          </div>
          <p
            className="truncate text-xs text-muted-foreground"
            title={config.dump}
          >
            Dump-Ordner: {config.dump || '–'}
          </p>
        </div>
      </CardContent>
    </Card>
  )
}
