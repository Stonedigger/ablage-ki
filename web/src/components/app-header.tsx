import { FolderTreeIcon } from 'lucide-react'
import { TabsList, TabsTrigger } from '@/components/ui/tabs'

export function AppHeader() {
  return (
    <header className="flex shrink-0 items-center justify-between gap-4 px-6 pt-4 pb-3">
      <div className="flex items-center gap-2.5">
        <div className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-primary text-primary-foreground">
          <FolderTreeIcon className="size-4" />
        </div>
        <h1 className="text-base font-semibold tracking-tight">Ablage-KI</h1>
      </div>

      <TabsList>
        <TabsTrigger value="tab1" className="px-4">
          <span className="text-muted-foreground tabular-nums">1</span>
          Struktur
        </TabsTrigger>
        <TabsTrigger value="tab2" className="px-4">
          <span className="text-muted-foreground tabular-nums">2</span>
          Sortieren
        </TabsTrigger>
      </TabsList>
    </header>
  )
}
