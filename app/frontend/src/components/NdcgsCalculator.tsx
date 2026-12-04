import { useEffect, useState } from 'react'
import { Button, cx } from './ui'

const POSITIONS = Array.from({ length: 10 }, (_, index) => index + 1)

// El informe redondea cada término a 3 decimales antes de sumar; así se
// reproducen DCG=1.431 e IDCG=2.949 para el ejemplo (posiciones 1 y 4, 5 relevantes).
const gain = (position: number) => Number((1 / Math.log2(position + 1)).toFixed(3))

function calculateDcg(marked: number[]): number {
  return marked.reduce((total, position) => total + gain(position), 0)
}

function calculateIdcg(totalRelevant: number): number {
  const limit = Math.min(totalRelevant, 10)
  let total = 0
  for (let position = 1; position <= limit; position += 1) total += gain(position)
  return total
}

export function NdcgsCalculator() {
  const [totalRelevant, setTotalRelevant] = useState(5)
  const [marked, setMarked] = useState<number[]>([1, 4])

  useEffect(() => {
    const limit = Math.min(totalRelevant, 10)
    setMarked((previous) => previous.filter((position) => position <= limit))
  }, [totalRelevant])

  const dcg = calculateDcg(marked)
  const idcg = calculateIdcg(totalRelevant)
  const ndcg = idcg > 0 ? dcg / idcg : 0
  const recall = totalRelevant > 0 ? marked.length / totalRelevant : 0

  const toggle = (position: number) => {
    setMarked((previous) =>
      previous.includes(position)
        ? previous.filter((value) => value !== position)
        : [...previous, position].sort((a, b) => a - b),
    )
  }

  const reset = () => {
    setTotalRelevant(5)
    setMarked([1, 4])
  }

  return (
    <section className="surface p-5 sm:p-6" aria-labelledby="calculadora-titulo">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 id="calculadora-titulo" className="font-serif text-2xl text-ink dark:text-parchment">
            Calculadora de NDCG@10
          </h3>
          <p className="muted mt-1 max-w-xl text-sm">
            Marca las posiciones donde aparece una película relevante. El descuento logarítmico
            penaliza los aciertos que llegan tarde.
          </p>
        </div>
        <Button variant="ghost" size="sm" onClick={reset}>
          Restablecer ejemplo del informe
        </Button>
      </div>

      <div className="mt-6">
        <label htmlFor="total-relevantes" className="text-xs font-semibold text-ink dark:text-parchment">
          Número total de películas relevantes
        </label>
        <input
          id="total-relevantes"
          type="number"
          min={1}
          max={50}
          value={totalRelevant}
          onChange={(event) => {
            const next = Number(event.target.value)
            setTotalRelevant(Number.isFinite(next) ? Math.min(50, Math.max(1, next)) : 1)
          }}
          className="mt-1.5 w-24 rounded-lg border border-hairline bg-canvas px-3 py-2 text-sm tabular-nums text-ink dark:border-hairline-dark dark:bg-black/20 dark:text-parchment"
        />
      </div>

      <fieldset className="mt-6">
        <legend className="text-xs font-semibold text-ink dark:text-parchment">
          Posiciones 1–10 marcadas como relevantes
        </legend>
        <div className="mt-3 grid grid-cols-5 gap-2 sm:grid-cols-10">
          {POSITIONS.map((position) => {
            const isMarked = marked.includes(position)
            const disabled = position > totalRelevant
            return (
              <button
                key={position}
                type="button"
                role="checkbox"
                aria-checked={isMarked}
                aria-label={`Posición ${position}${isMarked ? ', relevante' : ''}`}
                disabled={disabled}
                onClick={() => toggle(position)}
                className={cx(
                  'flex aspect-square items-center justify-center rounded-lg border text-sm font-semibold tabular-nums transition-colors duration-150',
                  disabled
                    ? 'cursor-not-allowed border-hairline/60 text-subtle/40 dark:border-hairline-dark/60 dark:text-subtle-dark/40'
                    : isMarked
                      ? 'border-brand bg-brand text-white dark:border-brand-light dark:bg-brand-light dark:text-night'
                      : 'border-hairline bg-white text-subtle hover:border-brand/50 dark:border-hairline-dark dark:bg-white/5 dark:text-subtle-dark',
                )}
              >
                {position}
              </button>
            )
          })}
        </div>
        <p className="muted mt-2 text-[11px]">
          El ejemplo del informe marca las posiciones 1 y 4 con 5 relevantes en total.
        </p>
      </fieldset>

      <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-4" aria-live="polite">
        {[
          { label: 'DCG', value: dcg.toFixed(3) },
          { label: 'IDCG', value: idcg.toFixed(3) },
          { label: 'NDCG@10', value: ndcg.toFixed(3) },
          { label: 'Recall@10', value: recall.toFixed(2) },
        ].map((metric) => (
          <div key={metric.label} className="rounded-xl border border-hairline bg-canvas/60 px-3 py-3 dark:border-hairline-dark dark:bg-black/20">
            <p className="text-[10px] uppercase tracking-wide text-subtle dark:text-subtle-dark">{metric.label}</p>
            <p className="mt-1 font-serif text-2xl tabular-nums text-ink dark:text-parchment">{metric.value}</p>
          </div>
        ))}
      </div>

      <p className="muted mt-4 text-xs leading-relaxed">
        DCG = Σ 1 / log₂(posición + 1) sobre las posiciones marcadas, redondeando cada término a
        3 decimales como en el informe. IDCG coloca todos los relevantes en las primeras posiciones.
        Recall@10 = aciertos / relevantes totales.
      </p>
    </section>
  )
}
