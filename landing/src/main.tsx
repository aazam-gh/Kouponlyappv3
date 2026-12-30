import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '@fontsource-variable/archivo'
import '@fontsource-variable/inter'
import '@fontsource/space-grotesk/latin-400.css'
import '@fontsource/space-grotesk/latin-500.css'
import '@fontsource/space-grotesk/latin-600.css'
import '@fontsource/space-grotesk/latin-700.css'
import './styles.css'
import './redesign.css'
import App from './App'

function handleNavigationTransition(event: PageRevealEvent | PageSwapEvent) {
  void event.viewTransition?.ready.catch((error: unknown) => {
    // A new navigation can cancel the previous transition before its snapshot is ready.
    if (!(error instanceof DOMException) || error.name !== 'AbortError') throw error
  })
}

window.addEventListener('pagereveal', handleNavigationTransition)
window.addEventListener('pageswap', handleNavigationTransition)

const root = document.getElementById('root')

if (!root) {
  throw new Error('Kouponly application root was not found.')
}

createRoot(root).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
