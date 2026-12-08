import { useRef, useState } from 'react'
import { useBus } from '@/hooks/use-bus'
import { Button } from '@/components/ui/button'
import {
  AlertDialog,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import { api } from '@/lib/api'

export function CloseHost() {
  const [open, setOpen] = useState(false)
  const primary = useRef<HTMLButtonElement>(null)
  useBus('close_request', () => setOpen(true))

  function choose(action: 'background' | 'quit' | 'cancel') {
    setOpen(false)
    void api.close_action(action)
  }

  return (
    <AlertDialog open={open} onOpenChange={(o) => !o && choose('cancel')}>
      <AlertDialogContent
        className="grid-cols-[minmax(0,1fr)] sm:max-w-md"
        onOpenAutoFocus={(e) => {
          e.preventDefault()
          primary.current?.focus()
        }}
      >
        <AlertDialogHeader>
          <AlertDialogTitle>Programm beenden?</AlertDialogTitle>
          <AlertDialogDescription>
            Solange Ablage-KI im Hintergrund weiterläuft, werden neue Dateien im
            Dump-Ordner automatisch einsortiert. Nach „Beenden“ passiert das
            nicht mehr.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <Button variant="outline" onClick={() => choose('cancel')}>
            Abbrechen
          </Button>
          <Button variant="outline" onClick={() => choose('quit')}>
            Beenden
          </Button>
          <Button ref={primary} onClick={() => choose('background')}>
            Im Hintergrund weiterlaufen
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}
