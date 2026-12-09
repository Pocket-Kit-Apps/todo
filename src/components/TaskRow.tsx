import { useSortable } from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import { GripVertical } from 'lucide-react'
import { dueStatus, repeatLabel, whenParts } from '../dates.ts'
import type { SoonDays, Task } from '../types.ts'

export function TaskFace({ task, now, soonDays }: { task: Task; now: Date; soonDays: SoonDays }) {
  const status = dueStatus(task.dueDate, task.dueTime, now, soonDays)
  const parts = whenParts(task.dueDate, task.dueTime, now, status)
  const repeat = repeatLabel(task.repeat)
  return (
    <>
      <span className="task-title">{task.title}</span>
      {(parts.pill || parts.detail || repeat) && (
        <span className="meta">
          {parts.pill && <span className={`pill pill-${status}`}>{parts.pill}</span>}
          {parts.detail && <span className="when">{parts.detail}</span>}
          {repeat && <span className="repeat">{repeat}</span>}
        </span>
      )}
    </>
  )
}

export function TaskRow({
  task,
  now,
  soonDays,
  manual,
  fresh,
  onEdit,
  onComplete,
}: {
  task: Task
  now: Date
  soonDays: SoonDays
  manual: boolean
  fresh: boolean
  onEdit: (id: string) => void
  onComplete: (id: string) => void
}) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: task.id,
    disabled: !manual,
  })
  const status = dueStatus(task.dueDate, task.dueTime, now, soonDays)
  return (
    <li
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      className={isDragging ? 'task is-dragging' : 'task'}
      data-testid="task-row"
      data-status={status}
      data-task-id={task.id}
      data-task-title={task.title}
      data-fresh={fresh ? 'true' : 'false'}
    >
      <button type="button" className="task-main" onClick={() => onEdit(task.id)}>
        <TaskFace task={task} now={now} soonDays={soonDays} />
      </button>
      {manual && (
        <div
          className="handle"
          data-testid="task-handle"
          {...attributes}
          {...listeners}
          aria-label={`Reorder ${task.title}`}
          onContextMenu={(event) => event.preventDefault()}
        >
          <GripVertical size={22} aria-hidden="true" />
        </div>
      )}
      <button type="button" className="check" aria-label={`Complete ${task.title}`} onClick={() => onComplete(task.id)}>
        <span className="check-ring" />
      </button>
    </li>
  )
}
