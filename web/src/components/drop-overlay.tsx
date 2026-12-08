import { useEffect, useState } from 'react'
import { UploadCloudIcon } from 'lucide-react'
import { useBus } from '@/hooks/use-bus'
import { useApp } from '@/state/app'

const hasFiles = (e: DragEvent) => e.dataTransfer?.types?.includes('Files') ?? false

/** Rein visuelles Overlay, solange Dateien über das Fenster gezogen werden. */
export function DropOverlay() {
  const { tab } = useApp()
  const [visible, setVisible] = useState(false)

  useEffect(() => {
    let depth = 0
    const enter = (e: DragEvent) => {
      if (!hasFiles(e)) return
      e.preventDefault()
      depth++
      setVisible(true)
    }
    const over = (e: DragEvent) => {
      if (!hasFiles(e)) return
      e.preventDefault()
      setVisible(true)
    }
    const leave = (e: DragEvent) => {
      if (!hasFiles(e)) return
      depth = Math.max(0, depth - 1)
      if (depth === 0) setVisible(false)
    }
    const end = (e: DragEvent) => {
      // Das eigentliche Ablegen übernimmt das Backend (files_dropped).
      e.preventDefault()
      depth = 0
      setVisible(false)
    }
    window.addEventListener('dragenter', enter)
    window.addEventListener('dragover', over)
    window.addEventListener('dragleave', leave)
    window.addEventListener('drop', end)
    window.addEventListener('dragend', end)
    return () => {
      window.removeEventListener('dragenter', enter)
      window.removeEventListener('dragover', over)
      window.removeEventListener('dragleave', leave)
      window.removeEventListener('drop', end)
      window.removeEventListener('dragend', end)
    }
  }, [])

  useBus('files_dropped', () => setVisible(false))

  if (!visible) return null
  return (
    <div
      aria-hidden
      className="pointer-events-none fixed inset-0 z-[100] flex items-center justify-center bg-background/80 p-6 backdrop-blur-sm animate-in fade-in-0 duration-100"
    >
      <div className="flex h-full w-full flex-col items-center justify-center gap-3 rounded-2xl border-2 border-dashed border-ring/70 bg-card/60 text-center">
        <div className="flex size-14 items-center justify-center rounded-xl bg-primary text-primary-foreground">
          <UploadCloudIcon className="size-7" />
        </div>
        <p className="text-xl font-semibold tracking-tight">Dateien hier ablegen</p>
        <p className="max-w-md text-sm text-muted-foreground">
          {tab === 'tab1'
            ? 'Ein einzelnes Bild dient als Vorlage für die Ordnerstruktur. Alles andere landet im Dump-Ordner.'
            : 'Die Dateien landen im Dump-Ordner und werden automatisch einsortiert.'}
        </p>
      </div>
    </div>
  )
}
