import {
  closestCenter,
  DndContext,
  DragOverlay,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
  type DragEndEvent,
  type Modifier,
} from '@dnd-kit/core'
import { arrayMove, SortableContext, sortableKeyboardCoordinates, verticalListSortingStrategy } from '@dnd-kit/sortable'
import { ListTodo, Settings } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { CompletedSheet } from './components/CompletedSheet.tsx'
import { EditorSheet } from './components/EditorSheet.tsx'
import { ListsSheet } from './components/ListsSheet.tsx'
import { SettingsSheet } from './components/SettingsSheet.tsx'
import { TaskFace, TaskRow } from './components/TaskRow.tsx'
import { dueStatus, formatFutureDay, formatTime } from './dates.ts'
import { Button } from './components/ui/button.tsx'
import { Input } from './components/ui/input.tsx'
import { useTodo } from './todo-context.tsx'

const verticalOnly: Modifier = ({ transform }) => ({ ...transform, x: 0 })

type Panel = 'lists' | 'settings' | 'completed' | 'edit' | null

type Toast = { message: string; undo?: () => void }

function useAppHeight() {
  useEffect(() => {
    const update = () => {
      const height = window.visualViewport?.height ?? window.innerHeight
      document.documentElement.style.setProperty('--app-height', `${Math.round(height)}px`)
    }
    update()
    const viewport = window.visualViewport
    viewport?.addEventListener('resize', update)
    viewport?.addEventListener('scroll', update)
    window.addEventListener('resize', update)
    return () => {
      viewport?.removeEventListener('resize', update)
      viewport?.removeEventListener('scroll', update)
      window.removeEventListener('resize', update)
    }
  }, [])
}

export function App() {
  const todo = useTodo()
  useAppHeight()
  const [panel, setPanel] = useState<Panel>(null)
  const [editId, setEditId] = useState<string | null>(null)
  const [draft, setDraft] = useState('')
  const [toast, setToast] = useState<Toast | null>(null)
  const [freshId, setFreshId] = useState<string | null>(null)
  const [activeId, setActiveId] = useState<string | null>(null)
  const toastTimer = useRef<number | null>(null)

  useEffect(() => {
    if (!freshId) return
    const timer = window.setTimeout(() => setFreshId(null), 1600)
    document.querySelector(`[data-task-id="${CSS.escape(freshId)}"]`)?.scrollIntoView({ block: 'nearest' })
    return () => window.clearTimeout(timer)
  }, [freshId])

  useEffect(() => {
    const id = todo.activeListId
    if (!id) return
    document.getElementById(`list-chip-${id}`)?.scrollIntoView({ inline: 'nearest', block: 'nearest' })
  }, [todo.activeListId])

  function showToast(message: string, undo?: () => void) {
    if (toastTimer.current) window.clearTimeout(toastTimer.current)
    setToast({ message, undo })
    toastTimer.current = window.setTimeout(() => setToast(null), undo ? 6000 : 3200)
  }

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 8 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  )

  if (todo.error) {
    return (
      <div className="app">
        <div className="boot">
          <h1>Storage is blocked</h1>
          <p>{todo.error}</p>
          <p>Todo keeps lists in this browser. Allow site data for this page, then reload.</p>
          <Button onClick={() => window.location.reload()}>Reload</Button>
        </div>
      </div>
    )
  }

  if (!todo.ready || !todo.activeList) {
    return (
      <div className="app">
        <p className="boot">Opening your lists…</p>
      </div>
    )
  }

  const manual = todo.settings.sortMode === 'manual'
  const editTask = todo.tasks.find((task) => task.id === editId && !task.completed) ?? null
  const overdue = todo.activeTasks.filter(
    (task) => dueStatus(task.dueDate, task.dueTime, todo.now, todo.settings.dueSoonDays) === 'overdue',
  ).length
  const dueToday = todo.activeTasks.filter(
    (task) => dueStatus(task.dueDate, task.dueTime, todo.now, todo.settings.dueSoonDays) === 'today',
  ).length
  const dueSoon = todo.activeTasks.filter(
    (task) => dueStatus(task.dueDate, task.dueTime, todo.now, todo.settings.dueSoonDays) === 'soon',
  ).length
  const todayLabel = todo.now.toLocaleDateString('en-US', { weekday: 'long', month: 'short', day: 'numeric' })
  const draggingTask = todo.activeTasks.find((task) => task.id === activeId) ?? null

  function onDragEnd(event: DragEndEvent) {
    setActiveId(null)
    const { active, over } = event
    if (!over || active.id === over.id || !todo.activeList) return
    const ids = todo.activeTasks.map((task) => task.id)
    const oldIndex = ids.indexOf(String(active.id))
    const newIndex = ids.indexOf(String(over.id))
    if (oldIndex < 0 || newIndex < 0) return
    todo.reorderActive(todo.activeList.id, arrayMove(ids, oldIndex, newIndex))
  }

  function onComplete(id: string) {
    const result = todo.toggleComplete(id)
    if (!result?.spawned) return
    const spawned = result.spawned
    if (!spawned.dueDate) return
    setFreshId(spawned.id)
    const when = spawned.dueTime
      ? `${formatFutureDay(spawned.dueDate, todo.now)} at ${formatTime(spawned.dueTime)}`
      : formatFutureDay(spawned.dueDate, todo.now)
    showToast(`Next one is due ${when}.`, () => {
      todo.deleteTask(spawned.id)
      todo.restoreTask(result.task.id)
    })
  }

  function addFromComposer() {
    const title = draft.trim()
    if (!title) return
    todo.addTask(title)
    setDraft('')
    document.getElementById('new-task')?.focus()
  }

  return (
    <div className="app">
      <header className="app-header">
        {todo.saveError && (
          <p className="save-error" role="alert">
            Could not save just now. Keep this page open and try the edit again.
          </p>
        )}
        <div className="top-row">
          <div>
            <h1 className="list-name">{todo.activeList.name}</h1>
            <p className="today-line">{todayLabel}</p>
          </div>
          <div className="top-actions">
            <Button
              variant="ghost"
              size="icon"
              className="icon-wrap"
              aria-label={todo.completedTasks.length ? `Completed, ${todo.completedTasks.length}` : 'Completed'}
              onClick={() => setPanel('completed')}
            >
              <ListTodo size={24} aria-hidden="true" />
              {todo.completedTasks.length > 0 && (
                <span className="badge">{todo.completedTasks.length > 99 ? '99+' : todo.completedTasks.length}</span>
              )}
            </Button>
            <Button variant="ghost" size="icon" aria-label="Settings" onClick={() => setPanel('settings')}>
              <Settings size={24} aria-hidden="true" />
            </Button>
          </div>
        </div>
        {(overdue > 0 || dueToday > 0 || dueSoon > 0) && (
          <p className="summary">
            {overdue > 0 && (
              <span className="summary-overdue">
                {overdue} overdue
              </span>
            )}
            {dueToday > 0 && (
              <span className="summary-today">
                {dueToday} due today
              </span>
            )}
            {dueSoon > 0 && <span className="summary-soon">{dueSoon} due soon</span>}
          </p>
        )}
        <div className="segment" role="group" aria-label="Order">
          <button
            type="button"
            aria-pressed={manual}
            onClick={() => todo.updateSettings({ sortMode: 'manual' })}
          >
            Manual
          </button>
          <button
            type="button"
            aria-pressed={!manual}
            onClick={() => todo.updateSettings({ sortMode: 'due' })}
          >
            Due date
          </button>
        </div>
        <div className="chip-row" role="tablist" aria-label="Lists">
          {todo.lists.map((list) => (
            <button
              key={list.id}
              id={`list-chip-${list.id}`}
              type="button"
              role="tab"
              className="chip"
              aria-selected={list.id === todo.activeListId}
              onClick={() => todo.setActiveList(list.id)}
            >
              {list.name}
            </button>
          ))}
          <button type="button" className="chip chip-manage" onClick={() => setPanel('lists')}>
            Lists
          </button>
        </div>
      </header>

      <main id="task-scroller" data-testid="task-scroller" className={activeId ? 'task-scroller is-sorting' : 'task-scroller'}>
        {!manual && (
          <p className="sort-note">Earliest due dates are on top. Dragging is paused, and your saved order is unchanged.</p>
        )}
        {todo.activeTasks.length === 0 ? (
          <div className="empty">
            <div className="empty-mark" aria-hidden="true" />
            <p className="empty-title">{todo.activeList.name} is clear</p>
            <p className="empty-copy">Add a task in the field below. It stays on this phone.</p>
            {todo.completedTasks.length > 0 && (
              <button type="button" className="linkish" onClick={() => setPanel('completed')}>
                View {todo.completedTasks.length} completed
              </button>
            )}
          </div>
        ) : (
          <DndContext
            sensors={sensors}
            collisionDetection={closestCenter}
            modifiers={[verticalOnly]}
            onDragStart={(event) => setActiveId(String(event.active.id))}
            onDragCancel={() => setActiveId(null)}
            onDragEnd={onDragEnd}
          >
            <SortableContext items={todo.activeTasks.map((task) => task.id)} strategy={verticalListSortingStrategy}>
              <ul className="tasks">
                {todo.activeTasks.map((task) => (
                  <TaskRow
                    key={task.id}
                    task={task}
                    now={todo.now}
                    soonDays={todo.settings.dueSoonDays}
                    manual={manual}
                    fresh={freshId === task.id}
                    onEdit={(id) => {
                      setEditId(id)
                      setPanel('edit')
                    }}
                    onComplete={onComplete}
                  />
                ))}
              </ul>
            </SortableContext>
            <DragOverlay>
              {draggingTask ? (
                <div
                  className="task overlay"
                  data-status={dueStatus(draggingTask.dueDate, draggingTask.dueTime, todo.now, todo.settings.dueSoonDays)}
                >
                  <div className="task-main">
                    <TaskFace task={draggingTask} now={todo.now} soonDays={todo.settings.dueSoonDays} />
                  </div>
                </div>
              ) : null}
            </DragOverlay>
          </DndContext>
        )}
      </main>

      {toast && (
        <div className="toast" role="status">
          <p>{toast.message}</p>
          {toast.undo && (
            <button
              type="button"
              className="toast-undo"
              onClick={() => {
                toast.undo?.()
                setToast(null)
              }}
            >
              Undo
            </button>
          )}
        </div>
      )}

      <form
        className="composer"
        onSubmit={(event) => {
          event.preventDefault()
          addFromComposer()
        }}
      >
        <label className="sr-only" htmlFor="new-task">
          Add a task
        </label>
        <Input
          id="new-task"
          data-testid="composer-input"
          placeholder="Add a task"
          value={draft}
          maxLength={280}
          autoCapitalize="sentences"
          autoComplete="off"
          enterKeyHint="done"
          onChange={(event) => setDraft(event.target.value)}
        />
        <Button type="submit" disabled={!draft.trim()}>
          Add
        </Button>
      </form>

      {panel === 'edit' && editTask && (
        <EditorSheet
          key={editTask.id}
          task={editTask}
          onClose={() => setPanel(null)}
          onDelete={() => {
            const removed = todo.deleteTask(editTask.id)
            setPanel(null)
            if (!removed) return
            showToast(`Deleted "${removed.title}".`, () => todo.insertTask(removed))
          }}
        />
      )}
      {panel === 'lists' && <ListsSheet onClose={() => setPanel(null)} />}
      {panel === 'completed' && <CompletedSheet onClose={() => setPanel(null)} />}
      {panel === 'settings' && <SettingsSheet onClose={() => setPanel(null)} onToast={showToast} />}
    </div>
  )
}
