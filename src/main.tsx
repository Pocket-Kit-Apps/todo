import { Component, StrictMode, type ReactNode } from 'react'
import { createRoot } from 'react-dom/client'
import '@fontsource/atkinson-hyperlegible/latin-400.css'
import '@fontsource/atkinson-hyperlegible/latin-700.css'
import { App } from './App.tsx'
import { registerServiceWorker } from './pwa.ts'
import { TodoProvider } from './todo-context.tsx'
import './index.css'

class Boundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false }

  static getDerivedStateFromError(error: unknown): { failed: boolean } {
    void error
    return { failed: true }
  }

  render() {
    if (this.state.failed) {
      return (
        <div className="app">
          <div className="boot">
            <h1>Something went wrong</h1>
            <p>Reload the page. Your tasks are still stored on this phone.</p>
            <button type="button" className="text-btn" onClick={() => window.location.reload()}>
              Reload
            </button>
          </div>
        </div>
      )
    }
    return this.props.children
  }
}

registerServiceWorker()

const root = document.getElementById('root')
if (root) {
  createRoot(root).render(
    <StrictMode>
      <Boundary>
        <TodoProvider>
          <App />
        </TodoProvider>
      </Boundary>
    </StrictMode>,
  )
}
