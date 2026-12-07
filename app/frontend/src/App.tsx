import { useEffect, useState } from 'react'
import { methodCssVariables } from './theme'
import { cx } from './components/ui'
import { Home } from './sections/Home'
import { TryIt } from './sections/TryIt'
import { Lab } from './sections/Lab'
import { Results } from './sections/Results'
import { HowItWorks } from './sections/HowItWorks'

type SectionId = 'inicio' | 'probar' | 'laboratorio' | 'resultados' | 'como-funciona'
type ThemePreference = 'system' | 'light' | 'dark'

const NAV_ITEMS: Array<{ id: SectionId; label: string; icon: string }> = [
  { id: 'inicio', label: 'Inicio', icon: '○' },
  { id: 'probar', label: 'Probar', icon: '✦' },
  { id: 'laboratorio', label: 'Laboratorio', icon: '▦' },
  { id: 'resultados', label: 'Resultados', icon: '◫' },
  { id: 'como-funciona', label: 'Cómo funciona', icon: 'ℹ' },
]

const THEME_KEY = 'recsys-theme'
const UNDERHOOD_KEY = 'recsys-underhood'

function readPreference(): ThemePreference {
  try {
    const value = window.localStorage.getItem(THEME_KEY)
    return value === 'light' || value === 'dark' ? value : 'system'
  } catch {
    return 'system'
  }
}

function readUnderTheHood(): boolean {
  try {
    return window.localStorage.getItem(UNDERHOOD_KEY) === 'true'
  } catch {
    return false
  }
}

function readHash(): SectionId {
  const value = window.location.hash.replace(/^#/, '')
  return NAV_ITEMS.some((item) => item.id === value) ? (value as SectionId) : 'inicio'
}

export default function App() {
  const [section, setSection] = useState<SectionId>(readHash)
  const [preference, setPreference] = useState<ThemePreference>(readPreference)
  const [systemDark, setSystemDark] = useState(() => window.matchMedia('(prefers-color-scheme: dark)').matches)
  const [underTheHood, setUnderTheHood] = useState<boolean>(readUnderTheHood)

  const dark = preference === 'dark' || (preference === 'system' && systemDark)

  useEffect(() => {
    if (!window.location.hash) window.history.replaceState(null, '', '#inicio')
    const onHashChange = () => setSection(readHash())
    window.addEventListener('hashchange', onHashChange)
    return () => window.removeEventListener('hashchange', onHashChange)
  }, [])

  useEffect(() => {
    const query = window.matchMedia('(prefers-color-scheme: dark)')
    const onChange = (event: MediaQueryListEvent) => setSystemDark(event.matches)
    query.addEventListener('change', onChange)
    return () => query.removeEventListener('change', onChange)
  }, [])

  useEffect(() => {
    document.documentElement.classList.toggle('dark', dark)
    try {
      window.localStorage.setItem(THEME_KEY, preference)
      window.localStorage.setItem(UNDERHOOD_KEY, String(underTheHood))
    } catch {
      // El modo sin almacenamiento sigue funcionando durante la sesión.
    }
  }, [dark, preference, underTheHood])

  const navigate = (id: SectionId) => {
    window.location.hash = id
    setSection(id)
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    window.scrollTo({ top: 0, behavior: reducedMotion ? 'auto' : 'smooth' })
  }

  return (
    <div className="min-h-screen" style={methodCssVariables(dark)}>
      <a
        href="#contenido"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-lg focus:bg-brand focus:px-4 focus:py-2 focus:text-sm focus:text-white"
      >
        Saltar al contenido
      </a>

      <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 flex-col border-r border-hairline bg-canvas px-5 py-7 dark:border-hairline-dark dark:bg-night md:flex">
        <div className="mb-10 px-2">
          <p className="font-serif text-2xl leading-tight text-ink dark:text-parchment">Arranque en frío</p>
          <p className="muted mt-1 text-[11px]">Recomendación · MovieLens 100K</p>
        </div>
        <nav aria-label="Navegación lateral" className="flex flex-col gap-1">
          {NAV_ITEMS.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => navigate(item.id)}
              aria-current={section === item.id ? 'page' : undefined}
              className={cx(
                'flex items-center gap-3 rounded-lg px-3 py-2.5 text-left text-sm transition-colors duration-150',
                section === item.id
                  ? 'bg-brand/10 font-semibold text-brand dark:bg-brand-light/10 dark:text-brand-light'
                  : 'text-subtle hover:bg-black/[0.04] hover:text-ink dark:text-subtle-dark dark:hover:bg-white/5 dark:hover:text-parchment',
              )}
            >
              <span aria-hidden="true" className="w-4 text-center text-xs">{item.icon}</span>
              {item.label}
            </button>
          ))}
        </nav>
        <p className="muted mt-auto px-2 text-[11px] leading-relaxed">
          Proyecto de curso · cuatro métodos, una pregunta.
        </p>
      </aside>

      <div className="md:pl-64">
        <header className="sticky top-0 z-20 border-b border-hairline bg-canvas/90 backdrop-blur dark:border-hairline-dark dark:bg-night/90">
          <div className="mx-auto flex max-w-content items-center justify-between gap-3 px-5 py-3 sm:px-8">
            <button type="button" onClick={() => navigate('inicio')} className="text-left">
              <span className="block font-serif text-lg text-ink dark:text-parchment">Arranque en frío</span>
              <span className="muted block text-[10px] sm:hidden">MovieLens 100K</span>
            </button>
            <div className="flex items-center gap-2">
              <span className="muted hidden text-[11px] sm:inline">Bajo el capó</span>
              <button
                type="button"
                role="switch"
                aria-checked={underTheHood}
                aria-label="Bajo el capó: mostrar datos crudos de depuración"
                title="Bajo el capó: mostrar datos crudos de depuración"
                onClick={() => setUnderTheHood((value) => !value)}
                className={cx(
                  'relative h-6 w-11 shrink-0 rounded-full border transition-colors duration-150',
                  underTheHood
                    ? 'border-brand bg-brand dark:border-brand-light dark:bg-brand-light'
                    : 'border-hairline bg-white dark:border-hairline-dark dark:bg-white/10',
                )}
              >
                <span
                  aria-hidden="true"
                  className={cx(
                    'absolute top-0.5 rounded-full shadow-sm transition-transform duration-150',
                    underTheHood ? 'translate-x-5 bg-white dark:bg-night' : 'translate-x-0.5 bg-subtle dark:bg-parchment',
                  )}
                  style={{ height: '1.125rem', width: '1.125rem' }}
                />
              </button>
              <button
                type="button"
                onClick={() => setPreference(dark ? 'light' : 'dark')}
                aria-label={dark ? 'Cambiar a modo claro' : 'Cambiar a modo oscuro'}
                title={dark ? 'Modo claro' : 'Modo oscuro'}
                className="flex h-9 w-9 items-center justify-center rounded-lg border border-hairline text-base text-ink transition-colors hover:border-brand/50 dark:border-hairline-dark dark:text-parchment dark:hover:border-brand-light/50"
              >
                <span aria-hidden="true">{dark ? '☀' : '☾'}</span>
              </button>
            </div>
          </div>
        </header>

        <main id="contenido" tabIndex={-1}>
          {section === 'inicio' && <Home onNavigate={(target) => navigate(target as SectionId)} />}
          {section === 'probar' && <TryIt underTheHood={underTheHood} />}
          {section === 'laboratorio' && <Lab underTheHood={underTheHood} />}
          {section === 'resultados' && <Results dark={dark} />}
          {section === 'como-funciona' && <HowItWorks />}
        </main>

        <footer className="border-t border-hairline px-5 py-8 text-center text-[11px] text-subtle dark:border-hairline-dark dark:text-subtle-dark">
          Cifras obtenidas de la API del proyecto · Sin redistribución de archivos u.*
        </footer>
      </div>

      <nav
        aria-label="Navegación inferior"
        className="fixed inset-x-0 bottom-0 z-30 border-t border-hairline bg-canvas/95 backdrop-blur dark:border-hairline-dark dark:bg-night/95 md:hidden"
      >
        <ul className="mx-auto flex max-w-lg items-stretch justify-between px-2 py-1.5">
          {NAV_ITEMS.map((item) => (
            <li key={item.id} className="flex-1">
              <button
                type="button"
                onClick={() => navigate(item.id)}
                aria-current={section === item.id ? 'page' : undefined}
                className={cx(
                  'flex w-full flex-col items-center gap-0.5 rounded-lg px-1 py-1.5 text-[10px] transition-colors duration-150',
                  section === item.id
                    ? 'font-semibold text-brand dark:text-brand-light'
                    : 'text-subtle dark:text-subtle-dark',
                )}
              >
                <span aria-hidden="true" className="text-base leading-none">{item.icon}</span>
                <span className="truncate">{item.label}</span>
              </button>
            </li>
          ))}
        </ul>
      </nav>
    </div>
  )
}
