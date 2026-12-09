import { useCallback, useEffect, useRef, useState } from 'react'
import { formatFutureDay, formatTime, nextDueDate } from '../dates.ts'
import type { Repeat, Task } from '../types.ts'
import { useTodo } from '../todo-context.tsx'
import { Sheet } from './Sheet.tsx'
import { Button } from './ui/button.tsx'
import { Input } from './ui/input.tsx'

const REPEAT_CHOICES: { kind: Repeat['kind']; label: string }[] = [
  { kind: 'none', label: 'None' },
  { kind: 'daily', label: 'Daily' },
  { kind: 'weekly', label: 'Weekly' },
  { kind: 'monthly', label: 'Monthly' },
  { kind: 'everyN', label: 'Every N days' },
]

export function EditorSheet({
  task,
  onClose,
  onDelete,
}: {
  task: Task
  onClose: () => void
  onDelete: () => void
}) {
  const { updateTask, now } = useTodo()
  const [title, setTitle] = useState(task.title)
  const committed = useRef(task.title)
  const commitTitle = useCallback(
    (value: string) => {
      const next = value.trim()
      if (!next || next === committed.current) return
      committed.current = next
      updateTask(task.id, { title: next })
    },
    [task.id, updateTask],
  )

  useEffect(() => {
    const handle = window.setTimeout(() => commitTitle(title), 200)
    return () => {
      window.clearTimeout(handle)
      commitTitle(title)
    }
  }, [commitTitle, title])

  function close() {
    commitTitle(title)
    onClose()
  }

  function choose(kind: Repeat['kind']) {
    if (kind === 'everyN') {
      const interval = task.repeat.kind === 'everyN' ? task.repeat.interval : 3
      updateTask(task.id, { repeat: { kind: 'everyN', interval } })
      return
    }
    updateTask(task.id, { repeat: { kind } })
  }

  const interval = task.repeat.kind === 'everyN' ? task.repeat.interval : 3
  const preview = task.repeat.kind === 'none' ? null : nextDueDate(task.dueDate, task.repeat, now)

  return (
    <Sheet
      open
      onOpenChange={(open) => {
        if (!open) close()
      }}
      title="Edit task"
      description="Changes save on this phone as you go."
      initialFocusId="task-title"
    >
      <label className="field-label" htmlFor="task-title">
        Title
      </label>
      <Input
        id="task-title"
        value={title}
        maxLength={280}
        autoCapitalize="sentences"
        enterKeyHint="done"
        onChange={(event) => setTitle(event.target.value)}
        onBlur={() => commitTitle(title)}
        onKeyDown={(event) => {
          if (event.key === 'Enter') event.currentTarget.blur()
        }}
      />

      <label className="field-label" htmlFor="task-date">
        Due date
      </label>
      <Input
        id="task-date"
        type="date"
        value={task.dueDate ?? ''}
        onChange={(event) => {
          const value = event.target.value
          updateTask(task.id, value ? { dueDate: value } : { dueDate: null, dueTime: null })
        }}
      />

      <label className="field-label" htmlFor="task-time">
        Time
      </label>
      <Input
        id="task-time"
        type="time"
        value={task.dueTime ?? ''}
        disabled={!task.dueDate}
        onChange={(event) => updateTask(task.id, { dueTime: event.target.value || null })}
      />
      {!task.dueDate && <p className="help">Set a date to add a time.</p>}
      <div className="inline-actions">
        {task.dueDate && (
          <button type="button" className="linkish" onClick={() => updateTask(task.id, { dueDate: null, dueTime: null })}>
            Clear date
          </button>
        )}
        {task.dueTime && (
          <button type="button" className="linkish" onClick={() => updateTask(task.id, { dueTime: null })}>
            Clear time
          </button>
        )}
      </div>

      <p id="repeat-label" className="field-label">
        Repeat
      </p>
      <div className="choice-row" role="radiogroup" aria-labelledby="repeat-label">
        {REPEAT_CHOICES.map((choice) => (
          <label key={choice.kind} className="choice">
            <input
              type="radio"
              name={`repeat-${task.id}`}
              checked={task.repeat.kind === choice.kind}
              onChange={() => choose(choice.kind)}
            />
            {choice.label}
          </label>
        ))}
      </div>
      {task.repeat.kind === 'everyN' && (
        <div className="stepper">
          <button
            type="button"
            aria-label="Fewer days"
            onClick={() => updateTask(task.id, { repeat: { kind: 'everyN', interval: Math.max(1, interval - 1) } })}
          >
            −
          </button>
          <Input
            className="w-24 text-center"
            type="number"
            inputMode="numeric"
            min={1}
            max={365}
            aria-label="Days between repeats"
            value={interval}
            onChange={(event) => {
              const next = Math.floor(Number(event.target.value))
              if (!Number.isFinite(next)) return
              updateTask(task.id, { repeat: { kind: 'everyN', interval: Math.min(365, Math.max(1, next)) } })
            }}
          />
          <button
            type="button"
            aria-label="More days"
            onClick={() => updateTask(task.id, { repeat: { kind: 'everyN', interval: Math.min(365, interval + 1) } })}
          >
            +
          </button>
        </div>
      )}
      {preview && (
        <p className="preview">
          When you check this off, a new one is added for {formatFutureDay(preview, now)}
          {task.dueTime ? ` at ${formatTime(task.dueTime)}` : ''}.
        </p>
      )}

      <Button
        variant="destructive"
        className="w-full delete-task"
        onClick={() => {
          commitTitle(title)
          onDelete()
        }}
      >
        Delete task
      </Button>
    </Sheet>
  )
}
