import '@mantine/core/styles.css'
import '@mantine/dropzone/styles.css'
import './app.css'
import { createTheme, MantineProvider } from '@mantine/core'
import { createRoot } from 'react-dom/client'
import { App } from './App'
import { installConsoleApi } from './agent/browser'
import { restoreProject } from './store'

const theme = createTheme({ primaryColor: 'blue', defaultRadius: 'md' })

void restoreProject().then(() => {
  installConsoleApi()
  createRoot(document.getElementById('root')!).render(
    // Plany są czarne na białym, więc aplikacja celowo ma tylko jasny motyw.
    <MantineProvider theme={theme} forceColorScheme="light">
      <App />
    </MantineProvider>,
  )
})
