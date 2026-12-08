import { useCallback, useEffect, useState } from 'react'
import {
  ClipboardPasteIcon,
  FolderSearchIcon,
  ImageUpIcon,
  SparklesIcon,
  XIcon,
} from 'lucide-react'
import { toast } from 'sonner'
import { Hint } from '@/components/hint'
import { Spinner } from '@/components/spinner'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import { Button } from '@/components/ui/button'
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'
import { Label } from '@/components/ui/label'
import { ScrollArea } from '@/components/ui/scroll-area'
import { Textarea } from '@/components/ui/textarea'
import { api, isFail } from '@/lib/api'
import { countNodes, fromApi } from '@/lib/tree'
import { useApp } from '@/state/app'

const SCREENSHOT_TIP =
  'Tipp: Mit Windows-Taste + Umschalt + S einen Screenshot aufnehmen und danach hier einfügen.'

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result))
    reader.onerror = () => reject(reader.error)
    reader.readAsDataURL(blob)
  })
}

export function SourceCard({ active }: { active: boolean }) {
  const { tree, commitTree, struct, image, setImage, wish, setWish } = useApp()
  const [starting, setStarting] = useState(false)
  const [scanning, setScanning] = useState(false)
  const [loadingImage, setLoadingImage] = useState(false)
  const [confirmAction, setConfirmAction] = useState<'generate' | 'scan' | null>(null)

  const busy = struct.busy || starting || scanning
  const hasInput = image !== null || wish.trim() !== ''

  const importBlob = useCallback(
    async (blob: Blob, name: string) => {
      setLoadingImage(true)
      try {
        const dataUrl = await blobToDataUrl(blob)
        const r = await api.image_from_data(name, dataUrl)
        if (isFail(r)) toast.error(r.error)
        else setImage(r)
      } finally {
        setLoadingImage(false)
      }
    },
    [setImage],
  )

  // Einfügen per Strg+V (paste-Event).
  useEffect(() => {
    if (!active) return
    const onPaste = (e: ClipboardEvent) => {
      const item = [...(e.clipboardData?.items ?? [])].find((i) =>
        i.type.startsWith('image/'),
      )
      const file = item?.getAsFile()
      if (!file) return
      e.preventDefault()
      void importBlob(file, file.name || 'Zwischenablage.png')
    }
    document.addEventListener('paste', onPaste)
    return () => document.removeEventListener('paste', onPaste)
  }, [active, importBlob])

  async function pasteFromClipboard() {
    try {
      const items = await navigator.clipboard.read()
      for (const item of items) {
        const type = item.types.find((t) => t.startsWith('image/'))
        if (type) {
          await importBlob(await item.getType(type), 'Zwischenablage.png')
          return
        }
      }
      toast.info(`Kein Bild in der Zwischenablage. ${SCREENSHOT_TIP}`)
    } catch {
      toast.info(
        `Kein Zugriff auf die Zwischenablage – drücken Sie Strg+V, während dieses Fenster aktiv ist. ${SCREENSHOT_TIP}`,
      )
    }
  }

  async function chooseImage() {
    if (loadingImage) return
    setLoadingImage(true)
    const r = await api.choose_image()
    setLoadingImage(false)
    if (isFail(r)) toast.error(r.error)
    else if (r) setImage(r)
  }

  async function generate() {
    setStarting(true)
    const r = await api.generate_structure(wish.trim(), image?.path ?? null)
    setStarting(false)
    if (isFail(r)) toast.error(r.error)
  }

  async function scan() {
    setScanning(true)
    const r = await api.scan_existing()
    setScanning(false)
    if (isFail(r)) {
      toast.error(r.error)
      return
    }
    const next = fromApi(r.nodes)
    commitTree(next)
    toast.success(
      next.length === 0
        ? 'Im Hauptordner wurden keine Ordner gefunden.'
        : `${countNodes(next)} vorhandene Ordner eingelesen. Bitte prüfen und anpassen.`,
    )
  }

  const request = (action: 'generate' | 'scan') => {
    if (tree.length > 0) setConfirmAction(action)
    else void (action === 'generate' ? generate() : scan())
  }

  return (
    <Card className="min-h-0">
      <CardHeader>
        <CardTitle>1 · Struktur vorgeben</CardTitle>
        <CardDescription>
          Bild oder Beschreibung – Claude baut daraus die Ordner.
        </CardDescription>
      </CardHeader>
      <ScrollArea className="min-h-0 flex-1">
        <CardContent className="flex flex-col gap-3 pb-1">
          {image ? (
            <div className="flex flex-col gap-2 rounded-lg border bg-muted/30 p-2">
              <div className="flex h-32 items-center justify-center overflow-hidden rounded-md bg-background/60">
                <img
                  src={image.preview}
                  alt={`Vorschau: ${image.name}`}
                  draggable={false}
                  className="max-h-full max-w-full object-contain"
                />
              </div>
              <div className="flex items-center gap-2">
                <span className="min-w-0 flex-1 truncate text-sm" title={image.name}>
                  {image.name}
                </span>
                <Button
                  variant="ghost"
                  size="sm"
                  disabled={busy}
                  onClick={() => setImage(null)}
                >
                  <XIcon />
                  Bild entfernen
                </Button>
              </div>
            </div>
          ) : (
            <div
              role="button"
              tabIndex={0}
              aria-label="Bild auswählen"
              aria-busy={loadingImage}
              onClick={() => void chooseImage()}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault()
                  void chooseImage()
                }
              }}
              className="flex items-center gap-3 rounded-lg border border-dashed border-input px-3.5 py-3 text-left outline-none transition-colors hover:bg-muted/50 focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
            >
              <div className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-muted text-muted-foreground">
                {loadingImage ? <Spinner /> : <ImageUpIcon className="size-4" />}
              </div>
              <div className="min-w-0">
                <p className="text-sm font-medium">Bild hierher ziehen oder klicken</p>
                <p className="text-xs text-muted-foreground">
                  Screenshot, Foto oder Export einer Ordnerstruktur (PNG, JPG)
                </p>
              </div>
            </div>
          )}

          <Button
            variant="outline"
            className="w-full"
            disabled={busy || loadingImage}
            onClick={() => void pasteFromClipboard()}
          >
            <ClipboardPasteIcon />
            Aus Zwischenablage (Strg+V)
          </Button>

          <div className="flex flex-col gap-2">
            <Label htmlFor="wish">Beschreibung oder Wünsche (optional)</Label>
            <Textarea
              id="wish"
              value={wish}
              disabled={busy}
              onChange={(e) => setWish(e.target.value)}
              placeholder="Ingenieurbüro – Projekte nach Jahr, dazu Personal und Buchhaltung"
              className="max-h-40 min-h-16 select-text"
            />
          </div>

          <div className="flex flex-col gap-2">
            <Hint
              reason={
                !hasInput && !busy
                  ? 'Zuerst ein Bild wählen oder eine Beschreibung eingeben.'
                  : undefined
              }
            >
              <Button
                size="lg"
                className="w-full"
                disabled={!hasInput || busy}
                onClick={() => request('generate')}
              >
                {struct.busy || starting ? <Spinner /> : <SparklesIcon />}
                {struct.busy || starting
                  ? struct.text || 'Claude arbeitet …'
                  : 'Struktur von Claude erstellen lassen'}
              </Button>
            </Hint>
            <Button
              variant="secondary"
              className="w-full"
              disabled={busy}
              onClick={() => request('scan')}
            >
              {scanning ? <Spinner /> : <FolderSearchIcon />}
              Vorhandene Ordner einlesen
            </Button>
          </div>
        </CardContent>
      </ScrollArea>

      <AlertDialog
        open={confirmAction !== null}
        onOpenChange={(o) => !o && setConfirmAction(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Struktur ersetzen?</AlertDialogTitle>
            <AlertDialogDescription>
              Die aktuelle Struktur mit {countNodes(tree)} Ordnern wird durch das
              neue Ergebnis ersetzt. Bereits angelegte Ordner auf der Festplatte
              bleiben bestehen.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Abbrechen</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                const action = confirmAction
                setConfirmAction(null)
                void (action === 'generate' ? generate() : scan())
              }}
            >
              Ersetzen
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </Card>
  )
}
