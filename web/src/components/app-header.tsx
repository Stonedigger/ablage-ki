import { FolderTreeIcon } from 'lucide-react'
import { StatusIndicator } from '@/components/sort/status-card'
import { TabsList, TabsTrigger } from '@/components/ui/tabs'
import { splitStatus } from '@/lib/options'
import { useApp } from '@/state/app'

export function AppHeader() {
  const { status, tab } = useApp()
  const { head } = splitStatus(status.text)
  return (
    <header className="flex shrink-0 items-center justify-between gap-4 px-6 pt-3 pb-2.5">
      <div className="flex min-w-0 items-center gap-3">
        <div className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-primary text-primary-foreground">
          <FolderTreeIcon className="size-[18px]" />
        </div>
        <div className="min-w-0">
          <h1 className="text-base leading-tight font-semibold tracking-tight">
            Ablage-KI
          </h1>
          <p className="truncate text-xs text-muted-foreground">
            Dokumente automatisch einsortieren
          </p>
        </div>
      </div>

      <div className="flex min-w-0 items-center gap-4">
        {tab === 'tab1' && (
          <div
            className="hidden min-w-0 items-center gap-2 text-xs text-muted-foreground lg:flex"
            title={status.text}
          >
            <StatusIndicator level={status.level} />
            <span className="max-w-48 truncate">{head}</span>
          </div>
        )}
        <TabsList className="h-9">
          <TabsTrigger value="tab1" className="px-3">
            <span className="text-muted-foreground tabular-nums">1</span>
            Ordnerstruktur erstellen
          </TabsTrigger>
          <TabsTrigger value="tab2" className="px-3">
            <span className="text-muted-foreground tabular-nums">2</span>
            Sortieren &amp; Einstellungen
          </TabsTrigger>
        </TabsList>
      </div>
    </header>
  )
}
