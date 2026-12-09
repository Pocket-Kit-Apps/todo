import { useState } from 'react'
import { Pencil, Trash2 } from 'lucide-react'
import { useTodo } from '../todo-context.tsx'
import { Sheet } from './Sheet.tsx'
import { Button } from './ui/button.tsx'
import { Input } from './ui/input.tsx'

export function ListsSheet({ onClose }: { onClose: () => void }) {
  const { lists, tasks, addList, renameList, deleteList, setActiveList } = useTodo()
  const [name, setName] = useState('')
  const [renaming, setRenaming] = useState<string | null>(null)
  const [draft, setDraft] = useState('')
  const [pendingDelete, setPendingDelete] = useState<string | null>(null)

  return (
    <Sheet
      open
      onOpenChange={(open) => {
        if (!open) onClose()
      }}
      title="Lists"
      description="Switch, rename, or delete a list."
      initialFocusId="new-list"
    >
      <form
        className="create-form"
        onSubmit={(event) => {
          event.preventDefault()
          if (!name.trim()) return
          addList(name)
          setName('')
        }}
      >
        <Input
          id="new-list"
          aria-label="New list name"
          placeholder="New list"
          value={name}
          maxLength={80}
          autoCapitalize="words"
          onChange={(event) => setName(event.target.value)}
        />
        <Button type="submit" disabled={!name.trim()}>
          Add
        </Button>
      </form>
      <ul className="list-manager">
        {lists.map((list) => {
          const openCount = tasks.filter((task) => task.listId === list.id && !task.completed).length
          const doneCount = tasks.filter((task) => task.listId === list.id && task.completed).length
          const detail = doneCount > 0 ? `${openCount} open · ${doneCount} done` : `${openCount} open`
          return (
            <li key={list.id} className="list-row">
              {renaming === list.id ? (
                <form
                  className="rename-form"
                  onSubmit={(event) => {
                    event.preventDefault()
                    renameList(list.id, draft)
                    setRenaming(null)
                  }}
                >
                  <Input
                    aria-label={`Rename ${list.name}`}
                    value={draft}
                    maxLength={80}
                    autoFocus
                    onChange={(event) => setDraft(event.target.value)}
                  />
                  <Button type="submit" disabled={!draft.trim()}>
                    Save
                  </Button>
                  <Button type="button" variant="ghost" onClick={() => setRenaming(null)}>
                    Cancel
                  </Button>
                </form>
              ) : (
                <>
                  <button
                    type="button"
                    className="list-switch"
                    onClick={() => {
                      setActiveList(list.id)
                      onClose()
                    }}
                  >
                    <strong>{list.name}</strong>
                    <span>{detail}</span>
                  </button>
                  <button
                    type="button"
                    className="icon-btn"
                    aria-label={`Rename ${list.name}`}
                    onClick={() => {
                      setRenaming(list.id)
                      setDraft(list.name)
                      setPendingDelete(null)
                    }}
                  >
                    <Pencil size={20} aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    className="icon-btn danger"
                    aria-label={`Delete ${list.name}`}
                    disabled={lists.length === 1}
                    onClick={() => setPendingDelete(list.id)}
                  >
                    <Trash2 size={20} aria-hidden="true" />
                  </button>
                </>
              )}
              {pendingDelete === list.id && (
                <div className="confirm" role="alert">
                  <p>
                    Delete “{list.name}”
                    {openCount + doneCount > 0 ? ` and its ${openCount + doneCount} tasks` : ''}? This cannot be undone.
                  </p>
                  <div className="confirm-actions">
                    <Button variant="outline" onClick={() => setPendingDelete(null)}>
                      Cancel
                    </Button>
                    <Button
                      variant="destructive"
                      onClick={() => {
                        deleteList(list.id)
                        setPendingDelete(null)
                      }}
                    >
                      Delete
                    </Button>
                  </div>
                </div>
              )}
            </li>
          )
        })}
      </ul>
      {lists.length === 1 && <p className="help">Keep at least one list.</p>}
    </Sheet>
  )
}
