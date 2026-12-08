import { useEffect } from 'react'
import { Loader2Icon } from 'lucide-react'
import { AppHeader } from '@/components/app-header'
import { AskHost } from '@/components/ask-dialog'
import { CloseHost } from '@/components/close-dialog'
import { DropOverlay } from '@/components/drop-overlay'
import { SetupScreen } from '@/components/setup-screen'
import { SortTab } from '@/components/sort/sort-tab'
import { StructureTab } from '@/components/structure/structure-tab'
import { Button } from '@/components/ui/button'
import { Tabs, TabsContent } from '@/components/ui/tabs'
import { Toaster } from '@/components/ui/sonner'
import { TooltipProvider } from '@/components/ui/tooltip'
import { AppProvider, useApp, type TabId } from '@/state/app'

function Shell() {
  const { booted, bootError, retryBoot, setup, tab, setTab, config } = useApp()

  // Browser-Kontextmenü unterdrücken (außer in Eingabefeldern: Ausschneiden/Einfügen).
  useEffect(() => {
    const block = (e: MouseEvent) => {
      if (e.target instanceof Element && e.target.closest('input, textarea')) return
      e.preventDefault()
    }
    document.addEventListener('contextmenu', block)
    return () => document.removeEventListener('contextmenu', block)
  }, [])

  return (
    <div className="relative flex h-full flex-col overflow-hidden bg-background text-foreground">
      {!booted ? (
        <div className="flex flex-1 flex-col items-center justify-center gap-3 text-center">
          {bootError ? (
            <>
              <p className="text-sm font-medium">Das Programm antwortet nicht.</p>
              <p className="max-w-sm text-sm text-muted-foreground">{bootError}</p>
              <Button variant="outline" onClick={retryBoot}>
                Erneut versuchen
              </Button>
            </>
          ) : (
            <>
              <Loader2Icon className="size-5 animate-spin text-muted-foreground" />
              <p className="text-sm text-muted-foreground">Ablage-KI wird gestartet …</p>
            </>
          )}
        </div>
      ) : (
        <Tabs
          value={tab}
          onValueChange={(v) => setTab(v as TabId)}
          className="mx-auto min-h-0 w-full max-w-[1600px] flex-1 gap-0"
          // Während der Einrichtung bleibt die Hauptansicht dahinter unbedienbar.
          inert={setup.active}
        >
          <AppHeader />
          <div className="min-h-0 flex-1 px-6 pt-1 pb-6">
            <TabsContent value="tab1" forceMount className="h-full data-[state=active]:animate-in data-[state=active]:fade-in-0 data-[state=inactive]:hidden">
              <StructureTab active={tab === 'tab1'} />
            </TabsContent>
            <TabsContent value="tab2" forceMount className="h-full data-[state=active]:animate-in data-[state=active]:fade-in-0 data-[state=inactive]:hidden">
              <SortTab />
            </TabsContent>
          </div>
        </Tabs>
      )}

      {booted && setup.active && <SetupScreen />}
      <AskHost />
      <CloseHost />
      <DropOverlay />
      <Toaster theme={config.theme} position="bottom-center" />
    </div>
  )
}

export default function App() {
  return (
    <TooltipProvider delayDuration={300}>
      <AppProvider>
        <Shell />
      </AppProvider>
    </TooltipProvider>
  )
}
