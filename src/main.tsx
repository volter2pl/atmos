import '@fontsource-variable/instrument-sans/wdth.css'
import '@mantine/core/styles.css'
import '@mantine/dropzone/styles.css'
import './app.css'
import { createTheme, MantineProvider, type MantineColorsTuple } from '@mantine/core'
import { createRoot } from 'react-dom/client'
import { App } from './App'
import { installConsoleApi } from './agent/browser'
import { watchShared } from './share'
import { restoreProject } from './store'

/** Błękit z mapy odsłuchu (poziom „Bardzo dobrze”), żeby przyciski i mapa mówiły jednym kolorem. */
const signal: MantineColorsTuple = [
  '#eaf2fd', '#d3e3f9', '#a9c8f2', '#7aaaea', '#5492e3', '#3b82df', '#2370cd', '#1a5fb2', '#13508f', '#0b3d6e',
]
const FONT = "'Instrument Sans Variable', 'Instrument Sans', system-ui, -apple-system, 'Segoe UI', sans-serif"

const theme = createTheme({
  primaryColor: 'signal',
  primaryShade: 6,
  colors: { signal },
  fontFamily: FONT,
  headings: { fontFamily: FONT, fontWeight: '620' },
  defaultRadius: 'md',
  radius: { xs: '4px', sm: '6px', md: '8px', lg: '12px', xl: '18px' },
  black: '#13233d',
  components: {
    Button: { defaultProps: { fw: 600 } },
    Tooltip: { defaultProps: { openDelay: 300, withArrow: true } },
  },
})

void restoreProject().then(() => {
  watchShared()
  installConsoleApi()
  createRoot(document.getElementById('root')!).render(
    // Plany są czarne na białym, więc aplikacja celowo ma tylko jasny motyw.
    <MantineProvider theme={theme} forceColorScheme="light">
      <App />
    </MantineProvider>,
  )
})
