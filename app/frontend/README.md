# Frontend · Recomendación en arranque en frío

SPA en React + Vite + TypeScript + Tailwind CSS v3 + Recharts. Toda la información
numérica se lee de la API FastAPI en el mismo origen; no hay cifras incrustadas.

## Scripts

```bash
npm run dev      # servidor de desarrollo (proxy /api -> http://localhost:8000)
npm run build    # tsc + vite build, salida en dist/
npm run preview  # servir dist/
```

## Estructura

- `src/theme.ts`: colores y metadatos de los métodos (incluido el híbrido de la demo).
  El backend debe usar los mismos hexadecimales.
- `src/api.ts`: wrapper de `fetch` con errores y `AbortSignal`.
- `src/types.ts`: contrato de `/api/health`, `/config`, `/movies`, `/recommend`,
  `/test-users`, `/simulate` y `/results`.
- `src/sections/`: Inicio, Probar, Laboratorio, Resultados y Cómo funciona.
- `src/components/NdcgsCalculator.tsx`: calculadora reproduciendo el ejemplo del
  informe (relevantes en 1 y 4, 5 en total).

## Notas

- Navegación sin router: estado + hash (`#inicio`, `#probar`, `#laboratorio`,
  `#resultados`, `#como-funciona`).
- Tema: sigue `prefers-color-scheme` hasta que se elige manualmente; se guarda en
  `localStorage` junto al interruptor «Bajo el capó».
- Si `/api/results` devuelve `available:false` o no hay datos, Results muestra
  «Pendiente de ejecutar el experimento» en lugar de inventar gráficas.
- En producción, sirve `dist/` desde FastAPI para que `/api/*` sea mismo origen.
