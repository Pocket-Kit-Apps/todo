import { useState } from 'react'
import { dueStatus, repeatLabel, whenParts } from '../dates.ts'
import { useTodo } from '../todo-context.tsx'
import { Sheet } from './Sheet.tsx'
import { Button } from './ui/button.tsx'

export function CompletedSheet({ onClose }: { onClose: () => void }) {
  const { activeList, completedTasks, now, settings, restoreTask, clearCompleted } = useTodo()
  const [armed, setArmed] = useState(false)
  if (!activeList) return null

  return (
    <Sheet
      open
      onOpenChange={(open) => {
        if (!open) onClose()
      }}
      title="Completed"
      description={`Finished tasks on ${activeList.name}. They stay hidden on the main list.`}
    >
      {completedTasks.length === 0 ? (
        <p className="empty-copy">Nothing completed on {activeList.name} yet.</p>
      ) : (
        <>
          {!armed ? (
            <Button variant="outline" className="w-full" onClick={() => setArmed(true)}>
              Clear completed
            </Button>
          ) : (
            <div className="confirm" role="alert">
              <p>
                Remove all {completedTasks.length} completed tasks from {activeList.name}? This cannot be undone.
              </p>
              <div className="confirm-actions">
                <Button variant="outline" onClick={() => setArmed(false)}>
                  Cancel
                </Button>
                <Button
                  variant="destructive"
                  onClick={() => {
                    clearCompleted(activeList.id)
                    setArmed(false)
                  }}
                >
                  Clear
                </Button>
              </div>
            </div>
          )}
          <ul className="done-list">
            {completedTasks.map((task) => {
              const status = dueStatus(task.dueDate, task.dueTime, now, settings.dueSoonDays)
              const parts = whenParts(task.dueDate, task.dueTime, now, status)
              const repeat = repeatLabel(task.repeat)
              const when = [parts.pill, parts.detail, repeat].filter(Boolean).join(' · ')
              return (
                <li key={task.id} className="done-row">
                  <div className="done-copy">
                    <p className="task-title">{task.title}</p>
                    {when && <p className="when">{when}</p>}
                  </div>
                  <Button variant="outline" onClick={() => restoreTask(task.id)}>
                    Restore
                  </Button>
                </li>
              )
            })}
          </ul>
        </>
      )}
    </Sheet>
  )
}
