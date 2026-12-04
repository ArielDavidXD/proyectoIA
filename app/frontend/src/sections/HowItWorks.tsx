import { METHOD_META, METHOD_ORDER } from '../theme'
import { NdcgsCalculator } from '../components/NdcgsCalculator'
import { MethodLegendDot } from '../components/RecommendationCard'
import { SectionHeading, Tooltip } from '../components/ui'

function Term({ children, definition }: { children: string; definition: string }) {
  return (
    <Tooltip label={definition}>
      <span className="cursor-help border-b border-dotted border-brand/60 text-brand dark:border-brand-light/60 dark:text-brand-light">
        {children}
      </span>
    </Tooltip>
  )
}

const EXPLANATIONS: Record<string, { formula: string; idea: string; anchor: string }> = {
  popularidad: {
    formula: 'score(i) = media de valoraciones de i',
    idea: 'No mira a Ana: recomienda lo que la comunidad valora mejor. Es la línea base imbatible cuando no hay historial.',
    anchor: 'media de valoraciones',
  },
  contenido: {
    formula: 'score(i) = w · xᵢ',
    idea: 'Cada película se describe con un vector de 43 columnas. El modelo aprende qué columnas le gustan a Ana a partir de las tres que ya puntuó.',
    anchor: 'vector de 43 columnas',
  },
  knn: {
    formula: 'score(i) = Σ sim(i, j) · rᵤⱼ',
    idea: 'Para cada candidata, suma las puntuaciones de Ana en películas parecidas, ponderadas por su similitud.',
    anchor: 'similitud',
  },
  svd: {
    formula: 'r̂ᵤᵢ = μ + bᵤ + bᵢ + pᵤ · qᵢᵀ',
    idea: 'Factoriza la matriz usuario–película y representa a Ana con factores latentes que no tienen nombre visible pero capturan patrones de gusto.',
    anchor: 'factores latentes',
  },
  hibrido: {
    formula: 'score(i) = α · SVD_norm(i) + (1 − α) · demo_norm(i)',
    idea: 'Normaliza las puntuaciones del SVD y del demográfico y las mezcla con un peso α. El α se afina con usuarios de validación en cada k.',
    anchor: 'peso α',
  },
  demografico: {
    formula: 'score(i) = bayes(media de i entre usuarios con la edad y el sexo de Ana)',
    idea: 'Sin una sola nota, Ana sigue teniendo edad y sexo: se recomienda lo que mejor valoran los usuarios de entrenamiento de su franja.',
    anchor: 'su franja',
  },
}

const DEFINITIONS: Record<string, string> = {
  'media de valoraciones': 'Suma de todas las puntuaciones de la película dividida por el número de votos.',
  'vector de 43 columnas': 'Representación numérica de atributos de la película; el backend informa del detalle exacto en el modo «Bajo el capó».',
  similitud: 'Qué tan parecidas son dos películas según sus valoraciones o características; más parecido implica mayor peso.',
  'factores latentes': 'Dimensiones aprendidas automáticamente que resumen gustos y propiedades sin etiquetas humanas.',
  'peso α': 'Cuánto pesa el SVD frente al demográfico en la mezcla. Se prueba de 0 a 1 y se queda el valor con mejor NDCG@10 sobre los usuarios de validación.',
  'su franja': 'Grupo de usuarios de entrenamiento con la misma franja de edad y el mismo sexo que Ana. Su media se corrige con la fórmula bayesiana de la popularidad.',
}

const REFERENCES = [
  {
    authors: 'Harper & Konstan',
    year: '2015',
    title: 'The MovieLens Datasets: History and Context',
    url: 'https://dl.acm.org/doi/10.1145/2827872',
  },
  {
    authors: 'Russell & Norvig',
    year: '2010',
    title: 'Artificial Intelligence: A Modern Approach',
    url: 'https://aima.cs.berkeley.edu/',
  },
  {
    authors: 'Koren, Bell & Volinsky',
    year: '2009',
    title: 'Matrix Factorization Techniques for Recommender Systems',
    url: 'https://ieeexplore.ieee.org/document/5197422',
  },
  {
    authors: 'Ricci, Rokach & Shapira',
    year: '2015',
    title: 'Recommender Systems Handbook',
    url: 'https://link.springer.com/book/10.1007/978-0-387-85820-3',
  },
  {
    authors: 'GroupLens',
    year: 'University of Minnesota',
    title: 'MovieLens datasets',
    url: 'https://www.grouplens.org/',
  },
]

export function HowItWorks() {
  return (
    <div className="mx-auto max-w-content space-y-10 px-5 pb-28 pt-10 sm:px-8">
      <SectionHeading
        eyebrow="Explicación"
        title="Cómo funcionan los seis métodos"
        description="Imaginamos a Ana: acaba de puntuar Toy Story 5, Matrix 4 y Titanic 2. Con ese historial tan corto, cada método decide de una forma distinta qué enseñarle a continuación; el demográfico ni siquiera necesita su historial. El híbrido combina SVD y demográfico y también participa en el experimento (hipótesis H4)."
        headingId="como-funciona-titulo"
      />

      <section aria-labelledby="metodos-titulo">
        <h2 id="metodos-titulo" className="mb-5 font-serif text-2xl text-ink dark:text-parchment">
          Seis respuestas al mismo problema
        </h2>
        <div className="grid gap-4 lg:grid-cols-2">
          {METHOD_ORDER.map((key, index) => {
            const explanation = EXPLANATIONS[key]
            const meta = METHOD_META[key]
            const anchor = explanation.anchor
            const parts = explanation.idea.split(anchor)
            return (
              <article key={key} className="surface p-5 sm:p-6" style={{ borderTop: `2px solid var(--method-${key})` }}>
                <div className="flex items-center gap-2">
                  <MethodLegendDot methodKey={key} />
                  <h3 className="font-serif text-xl text-ink dark:text-parchment">
                    {index + 1}. {meta.label}
                  </h3>
                </div>
                <p className="muted mt-3 text-sm leading-relaxed">
                  {parts[0]}
                  <Term definition={DEFINITIONS[anchor]}>{anchor}</Term>
                  {parts[1]}
                </p>
                <div className="mt-4 overflow-x-auto rounded-lg border border-hairline bg-canvas/60 px-3 py-2 dark:border-hairline-dark dark:bg-black/20">
                  <code className="whitespace-nowrap font-mono text-xs text-ink dark:text-parchment">
                    {explanation.formula}
                  </code>
                </div>
                <p className="muted mt-3 text-xs">
                  {meta.description}
                </p>
              </article>
            )
          })}
        </div>
        <p className="muted mt-4 text-xs">
          Las fórmulas son esquemas simplificados para entender la intuición; los cálculos exactos están en el informe y en los datos de depuración de la API.
        </p>
      </section>

      <NdcgsCalculator />

      <section className="grid gap-5 lg:grid-cols-2" aria-label="Datos y limitaciones">
        <article className="surface p-5 sm:p-6">
          <h2 className="font-serif text-2xl text-ink dark:text-parchment">Datos</h2>
          <p className="muted mt-3 text-sm leading-relaxed">
            Trabajamos con MovieLens 100K, un conjunto de valoraciones explícitas de películas. El
            experimento separa una parte de las notas de cada usuario para simular el arranque en
            frío y evalúa k ∈ {'{1, 5, 10, 20}'} con varias semillas; la extensión demográfica (H3)
            añade k ∈ {'{0, 1}'} usando la edad y el sexo.
          </p>
          <p className="muted mt-3 text-sm leading-relaxed">
            NDCG@10 mide la calidad del orden; Recall@10 comprueba si los relevantes aparecen en la
            lista. Las cifras de esta web se leen directamente de la API.
          </p>
        </article>
        <article className="surface p-5 sm:p-6">
          <h2 className="font-serif text-2xl text-ink dark:text-parchment">Limitaciones</h2>
          <ul className="muted mt-3 space-y-2 text-sm leading-relaxed">
            <li>— Los resultados son offline: no miden satisfacción real de los usuarios.</li>
            <li>— El catálogo es antiguo y reducido; no representa recomendaciones actuales.</li>
            <li>— Con muy poco historial, los métodos se apoyan en supuestos fuertes.</li>
            <li>— La desviación estándar y Wilcoxon indican variabilidad, no causalidad.</li>
          </ul>
          <p className="mt-4 rounded-lg border border-amber-600/25 bg-amber-600/10 px-3 py-2 text-xs leading-relaxed text-amber-900 dark:border-amber-400/30 dark:bg-amber-400/10 dark:text-amber-200">
            Aviso: los archivos u.* de MovieLens no se redistribuyen en esta web. Solo se usa el
            conjunto para generar los resultados del informe.
          </p>
        </article>
      </section>

      <section aria-labelledby="referencias-titulo">
        <h2 id="referencias-titulo" className="mb-5 font-serif text-2xl text-ink dark:text-parchment">
          Referencias
        </h2>
        <ul className="grid gap-3 sm:grid-cols-2">
          {REFERENCES.map((reference) => (
            <li key={reference.url} className="surface p-4">
              <a
                href={reference.url}
                target="_blank"
                rel="noreferrer"
                className="text-sm font-semibold text-brand underline decoration-brand/40 underline-offset-2 hover:decoration-brand dark:text-brand-light dark:decoration-brand-light/40"
              >
                {reference.authors} ({reference.year}) · {reference.title}
              </a>
            </li>
          ))}
        </ul>
      </section>
    </div>
  )
}
