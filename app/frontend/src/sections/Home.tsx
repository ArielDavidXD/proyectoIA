import { METHOD_META, METHOD_ORDER } from '../theme'
import { Button } from '../components/ui'

interface HomeProps {
  onNavigate: (section: string) => void
}

const K_CHIPS = ['0', '1', '5', '10', '20+']

export function Home({ onNavigate }: HomeProps) {
  return (
    <div className="mx-auto max-w-content px-5 pb-20 pt-10 sm:px-8 sm:pt-16">
      <section className="grid items-center gap-12 lg:grid-cols-[1.1fr_0.9fr]" aria-labelledby="inicio-titulo">
        <div className="animate-rise">
          <p className="mb-5 text-[11px] font-semibold uppercase tracking-[0.2em] text-brand dark:text-brand-light">
            Proyecto de curso · MovieLens 100K
          </p>
          <h1
            id="inicio-titulo"
            className="max-w-3xl text-4xl leading-[1.06] text-ink sm:text-6xl dark:text-parchment"
          >
            ¿Qué le recomendamos a alguien del que apenas sabemos nada?
          </h1>
          <p className="muted mt-7 max-w-2xl text-lg leading-relaxed">
            Comparamos cuatro formas de responder a esa pregunta cuando apenas hay una película
            puntuada — o ninguna —, y medimos cuánto aciertan con NDCG@10 y Recall@10. El método
            híbrido mezcla SVD con tu edad y sexo y también se evalúa (hipótesis H3 y H4).
          </p>

          <div className="mt-9 flex flex-wrap gap-3">
            <Button onClick={() => onNavigate('probar')} className="px-6 py-3 text-base">
              Probar con mis películas <span aria-hidden="true">→</span>
            </Button>
            <Button variant="secondary" onClick={() => onNavigate('resultados')} className="px-6 py-3 text-base">
              Ver resultados
            </Button>
          </div>

          <p className="muted mt-6 text-xs">
            Sin registro. Todo lo que ves procede de la API del proyecto.
          </p>
        </div>

        <div className="surface relative overflow-hidden p-6 sm:p-9" aria-label="Esquema del proceso">
          <div className="animate-rise [animation-delay:80ms]">
            <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-subtle dark:text-subtle-dark">
              Entrada
            </p>
            <div className="mt-3 flex flex-wrap items-center gap-2">
              {K_CHIPS.map((chip) => (
                <span
                  key={chip}
                  className="flex h-11 min-w-11 items-center justify-center rounded-lg border border-hairline bg-canvas px-2 text-sm font-semibold tabular-nums text-ink dark:border-hairline-dark dark:bg-white/5 dark:text-parchment"
                >
                  {chip}
                </span>
              ))}
            </div>
            <p className="muted mt-2 text-xs">películas vistas (k)</p>
          </div>

          <div className="my-6 flex items-center gap-3" aria-hidden="true">
            <span className="h-px flex-1 bg-hairline dark:bg-hairline-dark" />
            <span className="animate-[fade-in_1.6s_ease-in-out_infinite] text-brand dark:text-brand-light">
              →
            </span>
            <span className="h-px flex-1 bg-hairline dark:bg-hairline-dark" />
          </div>

          <div className="animate-rise [animation-delay:160ms]">
            <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-subtle dark:text-subtle-dark">
              Salida
            </p>
            <div className="mt-3 grid grid-cols-5 gap-1.5" aria-hidden="true">
              {Array.from({ length: 10 }, (_, index) => (
                <span
                  key={index}
                  className="aspect-square animate-fade-in rounded border border-hairline bg-white/70 dark:border-hairline-dark dark:bg-white/[0.04]"
                  style={{ animationDelay: `${180 + index * 25}ms` }}
                />
              ))}
            </div>
            <p className="muted mt-2 text-xs">10 recomendaciones por método</p>
          </div>

          <div className="mt-6 flex flex-wrap gap-2 border-t border-hairline pt-5 dark:border-hairline-dark">
            {METHOD_ORDER.map((key) => (
              <span
                key={key}
                className="tag"
                style={{ borderColor: `var(--method-${key})`, color: `var(--method-${key})` }}
              >
                <span
                  aria-hidden="true"
                  className="h-1.5 w-1.5 rounded-full"
                  style={{ backgroundColor: `var(--method-${key})` }}
                />
                {METHOD_META[key].short}
              </span>
            ))}
          </div>
        </div>
      </section>

      <section className="mt-20 grid gap-px overflow-hidden rounded-2xl border border-hairline bg-hairline sm:grid-cols-3 dark:border-hairline-dark dark:bg-hairline-dark">
        {[
          {
            number: '4',
            title: 'métodos',
            text: 'Popularidad, demográfico (edad + sexo), SVD e híbrido (SVD + demográfico).',
            target: 'como-funciona',
          },
          {
            number: 'k ∈ {0, 1, 5, 10, 20}',
            title: 'niveles de historial',
            text: 'Del arranque en frío absoluto a un perfil con más señal.',
            target: 'probar',
          },
          {
            number: 'H1 · H2 · H3 · H4',
            title: 'hipótesis',
            text: 'Contrastadas con pruebas estadísticas y seeds repetidos.',
            target: 'resultados',
          },
        ].map((item) => (
          <button
            key={item.title}
            type="button"
            onClick={() => onNavigate(item.target)}
            className="bg-canvas p-6 text-left transition-colors hover:bg-white dark:bg-night dark:hover:bg-white/[0.04]"
          >
            <span className="font-serif text-2xl text-brand dark:text-brand-light">{item.number}</span>
            <p className="mt-2 text-sm font-semibold text-ink dark:text-parchment">{item.title}</p>
            <p className="muted mt-1 text-xs leading-relaxed">{item.text}</p>
          </button>
        ))}
      </section>
    </div>
  )
}
