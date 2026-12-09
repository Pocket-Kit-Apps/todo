import type { ReactNode } from 'react'
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogTitle } from './ui/dialog.tsx'

export function Sheet({
  open,
  onOpenChange,
  title,
  description,
  initialFocusId,
  children,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  title: string
  description: string
  initialFocusId?: string
  children: ReactNode
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        onOpenAutoFocus={(event) => {
          if (!initialFocusId) return
          event.preventDefault()
          document.getElementById(initialFocusId)?.focus()
        }}
      >
        <div className="sheet-head">
          <div className="sheet-grabber" aria-hidden="true" />
          <div className="sheet-head-row">
            <DialogTitle className="sheet-title">{title}</DialogTitle>
            <DialogClose className="text-btn">Done</DialogClose>
          </div>
        </div>
        <DialogDescription className="sheet-desc">{description}</DialogDescription>
        {children}
      </DialogContent>
    </Dialog>
  )
}
