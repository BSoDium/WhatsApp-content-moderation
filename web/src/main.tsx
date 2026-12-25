import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import { ServerGate } from './components/ServerGate.tsx'
import { TitleBarDragArea } from './components/TitleBarDragArea.tsx'
import { registerServiceWorker } from './lib/registerServiceWorker.ts'
import { startPushSync } from './lib/pushAlerts.ts'
import { initKeyboardOverlay } from './lib/keyboardOverlay.ts'
import { applyMacManifest } from './lib/platformManifest.ts'
import { initSystemTheme } from './lib/theme.ts'
import App from './App.tsx'

const rootElement = document.getElementById('root');
if (!rootElement) throw new Error('Root element was not found');

initSystemTheme();
initKeyboardOverlay();
applyMacManifest();
registerServiceWorker();
startPushSync();

createRoot(rootElement).render(
  <StrictMode>
    <TitleBarDragArea />
    <ServerGate>
      <App />
    </ServerGate>
  </StrictMode>,
)
