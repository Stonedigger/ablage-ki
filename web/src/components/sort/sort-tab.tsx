import { ScrollArea } from '@/components/ui/scroll-area'
import { LogCard } from './log-card'
import { SettingsCard } from './settings-card'
import { StatusCard } from './status-card'

export function SortTab() {
  return (
    <div className="grid h-full min-h-0 grid-cols-[minmax(0,1fr)_350px] gap-4">
      <ScrollArea className="min-h-0">
        <div className="flex min-h-full flex-col gap-4 p-0.5 pr-3">
          <StatusCard />
          <LogCard />
        </div>
      </ScrollArea>
      <ScrollArea className="min-h-0">
        <div className="p-0.5 pr-3">
          <SettingsCard />
        </div>
      </ScrollArea>
    </div>
  )
}
