import { useRef, useState, type ChangeEvent } from 'react'
import { Download, Upload } from 'lucide-react'
import { parseBackup, serializeBackup, type Backup } from '../backup.ts'
import { formatISODate, soonHelp } from '../dates.ts'
import { SOON_OPTIONS, type SoonDays, type ThemeSetting } from '../types.ts'
import { useTodo } from '../todo-context.tsx'
import { Sheet } from './Sheet.tsx'
import { Button } from './ui/button.tsx'

const THEMES: { value: ThemeSetting; label: string }[] = [
  { value: 'system', label: 'System' },
  { value: 'light', label: 'Light' },
  { value: 'dark', label: 'Dark' },
]

function soonLabel(days: SoonDays): string {
  if (days === 0) return 'Off'
  if (days === 1) return '1 day ahead'
  return `${days} days ahead`
}

export function SettingsSheet({ onClose, onToast }: { onClose: () => void; onToast: (message: string) => void }) {
  const { lists, tasks, settings, activeListId, updateSettings, replaceAll, now } = useTodo()
  const fileRef = useRef<HTMLInputElement>(null)
  const [error, setError] = useState<string | null>(null)
  const [pending, setPending] = useState<Backup | null>(null)

  function exportBackup() {
    if (!activeListId) return
    const json = serializeBackup({ lists, tasks, settings, activeListId }, now)
    const blob = new Blob([json], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = `todo-backup-${formatISODate(now)}.json`
    document.body.append(link)
    link.click()
    link.remove()
    URL.revokeObjectURL(url)
    onToast('Backup downloaded.')
  }

  async function onFile(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return
    if (file.size > 5_000_000) {
      setPending(null)
      setError('That file is too large to be a todo backup.')
      return
    }
    const parsed = parseBackup(await file.text())
    if (!parsed.ok) {
      setPending(null)
      setError(parsed.error)
      return
    }
    setError(null)
    setPending(parsed.backup)
  }

  return (
    <Sheet
      open
      onOpenChange={(open) => {
        if (!open) onClose()
      }}
      title="Settings"
      description="Appearance, the due-soon highlight, and backups stay on this phone."
    >
      <h3 className="section-title">Appearance</h3>
      <div className="option-list brand" role="radiogroup" aria-label="Appearance">
        {THEMES.map((theme) => (
          <label key={theme.value} className="option">
            <input
              type="radio"
              name="theme"
              checked={settings.theme === theme.value}
              onChange={() => updateSettings({ theme: theme.value })}
            />
            {theme.label}
          </label>
        ))}
      </div>

      <h3 className="section-title">Due soon</h3>
      <p className="help">{soonHelp(settings.dueSoonDays)}</p>
      <div className="option-list" role="radiogroup" aria-label="Due soon">
        {SOON_OPTIONS.map((days) => (
          <label key={days} className="option">
            <input
              type="radio"
              name="due-soon"
              checked={settings.dueSoonDays === days}
              onChange={() => updateSettings({ dueSoonDays: days })}
            />
            {soonLabel(days)}
          </label>
        ))}
      </div>
      <ul className="legend">
        <li>
          <span className="swatch overdue" /> Overdue
        </li>
        <li>
          <span className="swatch today" /> Due today
        </li>
        <li>
          <span className="swatch soon" /> Due soon
        </li>
      </ul>

      <h3 className="section-title">Backup</h3>
      <p className="help">
        The file includes your lists, tasks, manual order, theme, and due-soon setting. Nothing is uploaded.
      </p>
      <div className="stack">
        <Button variant="outline" className="w-full" onClick={exportBackup}>
          <Download size={20} aria-hidden="true" /> Export backup
        </Button>
        <Button variant="outline" className="w-full" onClick={() => fileRef.current?.click()}>
          <Upload size={20} aria-hidden="true" /> Import backup
        </Button>
        <input
          ref={fileRef}
          data-testid="import-file"
          className="sr-only"
          type="file"
          accept="application/json,.json"
          onChange={(event) => void onFile(event)}
        />
      </div>
      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}
      {pending && (
        <div className="confirm" role="alert">
          <p>
            Replace everything on this phone with this backup? Lists, tasks, manual order, and the due-soon setting
            will be overwritten.
          </p>
          <div className="confirm-actions">
            <Button variant="outline" onClick={() => setPending(null)}>
              Cancel
            </Button>
            <Button
              onClick={() => {
                replaceAll(pending)
                setPending(null)
                onToast('Backup restored.')
                onClose()
              }}
            >
              Replace
            </Button>
          </div>
        </div>
      )}
      <p className="footnote">
        Install from the browser menu with Add to Home screen. After the first visit, the list opens offline. There is
        no account and no sync.
      </p>
    </Sheet>
  )
}
