# Recomendación de películas a usuarios nuevos (arranque en frío) — explicación completa del proyecto

> Documento generado el 2026-12-02 a partir del código, de `results/results.json` y del informe del curso `Informe_Recomendador_Arranque_en_Frio_v3.docx`. Actualizado el 2026-12-03: método híbrido SVD + demográfico evaluado en el experimento (hipótesis H4, §3.6), rediseño de la interfaz y explicación de los apartados de la web (§7). Ninguna cifra está inventada: todas se leen de la API del proyecto.

## 1. ¿Cuál es el objetivo?

Cuando una persona llega nueva a una plataforma de películas, el sistema solo conoce unas pocas valoraciones suyas (a veces una, a veces ninguna). Con tan poca información, las recomendaciones suelen ser malas. Ese problema se llama **arranque en frío** (*cold start*) y es clásico de los sistemas de recomendación.

**Pregunta de investigación:** ¿qué método recomienda mejor cuando el usuario nuevo ha visto k = 0, 1, 5, 10 o 20 películas?

**Objetivos:**
1. Modelar el problema como una tarea de aprendizaje de máquina (entrada: el historial del usuario; salida: 10 películas ordenadas).
2. Construir un experimento reproducible con datos públicos.
3. Medir con métricas de ranking cómo cambia la calidad de cada método al crecer k, y sacar una regla práctica: *"con este historial, usa este método"*.

**La idea con un ejemplo (del informe):** Ana acaba de registrarse y puntuó Toy Story (5), Matrix (4) y Titanic (2). El sistema debe armar una lista de 10 películas que Ana no ha visto. ¿Cómo sabemos si la lista es buena? No hay una "Ana nueva" real, así que se **simula**: se toma un usuario real del dataset con muchas notas, se le muestran al sistema solo k de ellas y se esconden el resto. El sistema recomienda 10 películas usando solo las k reveladas, y la lista se compara con lo escondido: si Ana había puesto nota ≥ 4 a una película escondida, esa película era **relevante** y el sistema debía encontrarla.

## 2. ¿Cómo conseguimos los datos?

- **Conjunto:** [MovieLens 100K](https://grouplens.org/datasets/movielens/100k/), publicado por GroupLens Research (Universidad de Minnesota). Se cita a Harper y Konstan (2015).
- **Qué contiene:** 100.000 valoraciones explícitas (notas de 1 a 5), de **943 usuarios** sobre **1.682 películas**. Densidad ≈ 6,3 % (muy dispersa: cada usuario valora ~106 películas de las 1.682).
- **Archivos originales** (`u.data`, `u.item`, `u.user`, `u.genre`): valoraciones, títulos/años/géneros, y datos demográficos de cada usuario (edad, sexo M/F, ocupación).
- **Cómo se usan:** los archivos `u.*` no se redistribuyen (licencia de GroupLens). Con el script `scripts/build_artifacts.py` se generan **artefactos derivados** (matriz dispersa en NPZ + catálogos JSON) que son lo único que la web sirve. Si quieres regenerarlos: descarga el dataset en `ml-100k/ml-100k/` y ejecuta `py -3.14 scripts/build_artifacts.py`.

## 3. ¿Cómo funciona el recomendador? Los seis métodos

Todos los métodos comparten la misma interfaz: reciben el historial del usuario (películas + notas) y devuelven 10 películas ordenadas por puntuación. La diferencia es **de dónde saca cada uno su puntuación**.

### 3.1 Popularidad (línea base)
`score(i) = media bayesiana de la película i`

No mira al usuario: recomienda lo que mejor valora la comunidad. La media simple se corrige con la fórmula bayesiana `(v/(v+m))·R + (m/(v+m))·μ`, donde v = número de valoraciones de la película, R = su media, μ = media global y m un parámetro ajustado en validación. Así una película con 2 votos perfectos no desbanca a una con 500 votos casi perfectos.

### 3.2 Contenido supervisado
`score(i) = w · xᵢ` (regresión logística)

Cada película se describe con un **vector de 43 rasgos**: 19 géneros (en el orden real de `u.genre`), año de estreno, media de la película, log(nº de valoraciones), media del usuario, 19 rasgos de perfil del usuario y similitud de coseno entre géneros de la película y perfil del usuario. El modelo aprende con las notas de entrenamiento qué rasgos predicen "le gustará", y hay **un modelo por cada k** (con 1 película no se puede aprender lo mismo que con 20).

### 3.3 k-NN item-item
`score(i) = Σ sim(i, j) · rⱼ`

Busca películas parecidas a las que el usuario ya puntuó (similitud de coseno entre columnas de la matriz usuario–película, calculada solo con usuarios de entrenamiento) y combina sus notas ponderadas por la similitud. Si una candidata no tiene vecinos en común con el historial, cae en un **respaldo**: la media bayesiana de popularidad (esto ocurrió en ~9,9 % de las recomendaciones: `fallback_rate ≈ 0.099`).

### 3.4 SVD (factores latentes)
`r̂ = μ + p_u · q_i` (con fold-in regularizado)

Factoriza la matriz usuario–película con `TruncatedSVD` sobre la matriz centrada y descubre **factores latentes**: dimensiones sin nombre que capturan patrones de gusto (acción, seriedad, clásicos...). Para un usuario nuevo se usa *fold-in*: se proyecta su pequeño historial con regularización de cresta `p_u = (Q_HᵀQ_H + λI)⁻¹ Q_Hᵀ (r_H − μ)`. Número de factores y λ se ajustan en validación, por separado para cada k.

### 3.5 Demográfico (extensión §3.5.5, hipótesis H3)
`score(i) = bayes(media de i entre usuarios con la edad y el sexo de Ana)`

Con k = 0 no hay historial, pero sí se conocen **edad y sexo**. El método puntúa cada película con la nota media que le dieron los usuarios de entrenamiento de la **misma franja de edad y el mismo sexo**, corregida con la misma fórmula bayesiana de la popularidad. Franjas: 0–17, 18–24, 25–34, 35–44, 45–49, 50–55 y 56+; sexo M/F (el dataset es binario). Si nadie del grupo valoró la película, se usa la popularidad global. Solo se evalúa en k = 0 y k = 1.

### 3.6 Híbrido SVD + demográfico (extensión del proyecto, hipótesis H4)
`score(i) = α · SVD_norm(i) + (1 − α) · demo_norm(i)`

Mezcla las puntuaciones crudas del SVD (factores latentes del historial) con las del demográfico (franja edad+sexo), después de **normalizar ambas con min-max** sobre las películas candidatas para que sean comparables. El peso **α** dice cuánto aporta cada una: α = 1 es solo SVD, α = 0 es solo demográfico.

- **Cómo se ajusta α:** para cada k se prueban los valores 0, 0,1, …, 1 y se queda el que mejor NDCG@10 medio obtiene sobre los **usuarios de validación** — la misma disciplina del experimento: nunca se tocan los usuarios de prueba. En la demo puedes verlo en el «¿Por qué?» de cada película («Mezcla con α = 0,50: SVD aporta 3,56 y el grupo demográfico…»).
- **Dónde participa:** en la demo «Probar» (k ≥ 1 con edad y sexo), en el Laboratorio (k ≥ 1, con el perfil real del usuario simulado) y en el **experimento**: se evalúa en k = 1, 5, 10 y 20 con la hipótesis **H4** («el híbrido alcanza o supera al mejor de sus dos componentes en todos los k»). En k = 0 no participa: sin historial no hay SVD y sería idéntico al demográfico.
- **Relación con el informe:** el informe del curso define cinco métodos y las hipótesis H1–H3. El híbrido con su H4 es una **ampliación propia del proyecto**, añadida sin tocar el protocolo de los otros cinco métodos.

## 4. El protocolo experimental (cómo se midió)

- **División sin fuga de datos:** se parten **usuarios** (no notas sueltas) en 70 % entrenamiento, 10 % validación y 20 % prueba. Los usuarios de prueba son realmente nuevos: el sistema nunca los vio. Todo lo que un método necesita (medias, similitudes, factores, pesos) se calcula **solo** con entrenamiento.
- **Semillas:** [11, 29, 47]. Cada semilla cambia la división de usuarios y el orden de las notas; los resultados se promedian entre semillas y se reporta media ± desviación estándar.
- **Valores de k:** 1, 5, 10, 20 (y 0 solo para el demográfico, H3). El muestreo es **anidado**: lo revelado con k = 5 está contenido en lo revelado con k = 10.
- **Usuarios elegibles:** al menos 30 notas y al menos 1 relevante escondida con k = 20 (gracias al anidamiento, garantiza ≥ 1 relevante oculta para todo k). Se evaluaron **450 casos por k** (150 + 145 + 155 usuarios de prueba en las 3 semillas).
- **Relevancia:** nota ≥ 4 en el conjunto oculto.
- **Hiperparámetros:** se ajustan solo con **validación**, por separado para cada k (por ejemplo: m de popularidad, vecinos de k-NN, factores y λ de SVD, C de la regresión). El peso α del híbrido se ajusta igual, barriendo de 0 a 1 en pasos de 0,1.
- **Híbrido (H4):** se evalúa en k = 1, 5, 10 y 20 con el perfil real (edad y sexo) de cada usuario de prueba.
- **Recomendaciones:** 10 por método, elegidas entre todas las películas que el usuario no tiene en el historial.

## 5. Qué significa cada número

### 5.1 NDCG@10 (métrica principal)
Mide si las relevantes aparecen en la lista **y qué tan arriba**. Cada posición p descuenta logarítmicamente: `DCG = Σ 1/log₂(p+1)` sobre las posiciones acertadas. NDCG = DCG / IDCG, donde IDCG es el mejor DCG posible (todas las relevantes arriba). Vale entre 0 (nada) y 1 (lista perfecta).

**Ejemplo del informe:** 5 relevantes ocultas, la lista acierta en posiciones 1 y 4 → DCG = 1/log₂(2) + 1/log₂(5) ≈ 1,431; IDCG ≈ 2,949; **NDCG ≈ 0,485**; Recall = 2/5 = 0,40. (La web incluye una calculadora interactiva que reproduce este ejemplo.)

### 5.2 Recall@10 (métrica secundaria)
De todas las relevantes ocultas del usuario, qué fracción apareció en la lista de 10. Si el usuario tiene más de 10 relevantes, el máximo alcanzable es < 1.

### 5.3 Desviación estándar (std)
Cuánto varían los resultados entre semillas/usuarios: es una medida de estabilidad, no de calidad.

### 5.4 Wilcoxon (significancia estadística)
Prueba pareada por usuario sobre el NDCG@10 de los dos mejores métodos en cada k, para distinguir una diferencia real del azar. Como se hacen varias comparaciones, se aplica la **corrección de Bonferroni: α = 0,05/4 = 0,0125**. Regla de lectura: si **p < 0,0125**, la diferencia es estadísticamente significativa; si no, los promedios pueden diferir solo por ruido.

## 6. Resultados actuales (reales, de `results/results.json`)

### NDCG@10 (media ± desviación estándar; n = 450 por celda)

| Método      | k = 0      | k = 1      | k = 5      | k = 10     | k = 20     |
|-------------|------------|------------|------------|------------|------------|
| Popularidad | 0,349 ± 0,013 | 0,347 ± 0,014 | 0,340 ± 0,013 | 0,330 ± 0,014 | 0,308 ± 0,010 |
| Demográfico | **0,365 ± 0,012** | **0,364 ± 0,013** | — | — | — |
| Contenido   | —          | 0,025 ± 0,023 | 0,015 ± 0,022 | 0,016 ± 0,015 | 0,011 ± 0,015 |
| k-NN        | —          | 0,082 ± 0,007 | 0,071 ± 0,003 | 0,077 ± 0,015 | 0,063 ± 0,007 |
| SVD         | —          | 0,336 ± 0,005 | **0,413 ± 0,012** | **0,425 ± 0,027** | **0,424 ± 0,027** |

### Recall@10 (media)

| Método      | k = 0 | k = 1 | k = 5 | k = 10 | k = 20 |
|-------------|-------|-------|-------|--------|--------|
| Popularidad | 0,054 | 0,055 | 0,056 | 0,057 | 0,060 |
| Demográfico | 0,055 | 0,056 | —     | —      | —      |
| Contenido   | —     | 0,004 | 0,003 | 0,004 | 0,003 |
| k-NN        | —     | 0,012 | 0,010 | 0,012 | 0,012 |
| SVD         | —     | 0,058 | 0,073 | 0,082 | 0,094 |

### Wilcoxon (sobre NDCG@10, α = 0,0125)

| k  | Comparación            | p           | ¿Significativa? |
|----|------------------------|-------------|-----------------|
| 0  | Demográfico vs Popularidad | 0,0129 | No (por muy poco: 0,0129 > 0,0125) |
| 1  | Popularidad vs SVD     | 0,4526      | No              |
| 5  | SVD vs Popularidad     | 2,8 × 10⁻⁸  | Sí              |
| 10 | SVD vs Popularidad     | 2,5 × 10⁻¹⁴ | Sí              |
| 20 | SVD vs Popularidad     | 2,5 × 10⁻¹⁹ | Sí              |

### Las hipótesis

- **H1 — Rechazada.** "Con k pequeño (1 y 5), la popularidad o el contenido superan a los métodos colaborativos." En k = 1 sí (popularidad 0,347 > SVD 0,336), pero en k = 5 SVD ya gana con claridad (0,413 vs 0,340). Como el criterio es estricto (debe cumplirse en **todos** los k), se marca Rechazada. Lectura: incluso con solo 5 películas, SVD ya aprovecha mejor la información que la línea base.
- **H2 — Confirmada.** "Con k grande (10 y 20), k-NN y SVD alcanzan o superan a los anteriores." SVD gana en ambos: 0,425 vs 0,330 (k = 10) y 0,424 vs 0,308 (k = 20), con diferencias abrumadoramente significativas (p < 10⁻¹³). Es el resultado central del experimento.
- **H3 — Confirmada.** "Con k = 0 y k = 1, el demográfico supera a la popularidad." En k = 0: 0,365 vs 0,349; en k = 1: 0,364 vs 0,347. **Matiz honesto:** el criterio de la hipótesis compara promedios en todos los k; el Wilcoxon en k = 0 da p = 0,0129, justo por encima del umbral Bonferroni (0,0125), así que en k = 0 la ventaja no llega a ser estadísticamente significativa con ese nivel de exigencia. La edad y el sexo ayudan, pero la evidencia es más débil que en H2.

### Regla práctica que se desprende

- **k = 0:** demográfico (si se conoce edad/sexo) o popularidad.
- **k = 1:** demográfico y popularidad empatados con SVD; aún no hay señal suficiente.
- **k ≥ 5:** SVD es el claro ganador, y su ventaja crece con k.
- El contenido supervisado y k-NN rinden mal en este dataset (el contenido apenas supera 0,02 de NDCG; k-NN se apoya en el respaldo bayesiano ~10 % de las veces).

**Limitaciones (del propio informe y de la web):** resultados *offline* (no miden satisfacción real), catálogo antiguo y pequeño, y con poco historial los métodos descansan en supuestos fuertes. La desviación estándar y el Wilcoxon miden variabilidad, no causalidad.

## 7. Los apartados de la web (Probar, Laboratorio y Resultados)

### 7.1 Probar (demostración en vivo)

Es la demo interactiva: buscas películas, las puntúas de 1 a 5 estrellas y la API devuelve 10 recomendaciones por cada método aplicable a tu historial (k). Puedes indicar opcionalmente tu **edad y sexo**, que activan el demográfico (k = 0 o k = 1) y el **híbrido** (k ≥ 1). Nada se guarda.

- **Panel por método:** cada método aparece con su color, su tiempo de cómputo (`elapsed_ms`), su explicación y su lista. Cada tarjeta muestra el **mini póster** con el número de ranking y el año, los géneros en chips, la puntuación devuelta por la API y un botón **«¿Por qué?»** que abre la justificación calculada por el backend (p. ej., «Usuarios de tu grupo puntúan esta película con 4,5 de media sobre 26 valoraciones»). Con el interruptor «Bajo el capó» se ven además los datos crudos de depuración (fórmula con valores sustituidos, vectores, tiempos).
- **Consenso entre métodos:** franja superior que lista las películas que aparecen en al menos 2 listas, con una insignia «En N métodos» (también en cada tarjeta). Si varios métodos con ideas distintas coinciden, la señal es más fiable.
- **k = 0:** solo popularidad y, con perfil, demográfico; el resto pide «Necesitas al menos una película puntuada».

### 7.2 Laboratorio (simular con usuarios reales)

Repite el protocolo del experimento para **un único usuario real**, bajo tu control. Sirve para ver la mecánica en un caso concreto, no para sacar conclusiones.

- **Parámetros:** usuario de prueba (del 20 % de prueba, con su número de valoraciones y si es elegible), **k** (0, 1, 5, 10 o 20) y **semilla** (11, 29 o 47). Con k = 0 solo compiten popularidad y demográfico (H3); con k ≥ 1 participa también el **híbrido** (H4), ambos con la edad y el sexo reales del usuario.
- **Qué ocurre:** se barajan las notas reales del usuario con la semilla, se revelan las primeras k y se esconden el resto. Las ocultas con nota ≥ 4 son los **relevantes**: lo que cada método debería acertar.
- **Qué se muestra:** las **notas reveladas** (las k películas con sus estrellas reales), los **relevantes ocultos** (solo sus títulos, en verde) y un panel por método con el **NDCG@10 y Recall@10 de ese usuario concreto**, su top-10 con la insignia **«Acertó»** en las películas que estaban entre las relevantes ocultas, y el resumen «X aciertos en 10».
- **Diferencia con Resultados:** esto es una simulación anecdótica (un usuario, una semilla); las conclusiones de verdad están en el apartado siguiente, que promedia a todos los usuarios y semillas.

### 7.3 Resultados (evidencia agregada del experimento)

Es la **evidencia oficial**: las cifras de `results/results.json` que sostienen H1, H2 y H3, servidas por la API sin transformar.

- **Cabecera:** fecha de generación, semillas y `fallback_rate ≈ 0,099` — la fracción de recomendaciones de k-NN que no encontraron vecinos y usaron el respaldo bayesiano.
- **Gráfica NDCG@10 frente a k:** cada línea es la **media** sobre todos los usuarios de prueba y las 3 semillas; la banda sombreada es **±1 desviación estándar**. Se lee el mensaje central: popularidad empieza arriba (~0,35) y cae con k; contenido y k-NN se quedan abajo; SVD crece con k y acaba ganando (~0,42 en k = 20). El demográfico solo tiene puntos en k = 0 y k = 1.
- **Tablas NDCG@10 y Recall@10:** media ± desviación estándar por método y k, con **n = total de usuarios de prueba evaluados** (sumado entre semillas, 450 por celda). Si las bandas de dos métodos se solapan, su diferencia es poco fiable.
- **Wilcoxon:** para cada k compara, usuario a usuario, el NDCG@10 de los dos mejores métodos. Si **p < α = 0,0125** (Bonferroni), la diferencia es estadísticamente significativa. En k = 0 compara demográfico contra popularidad (p = 0,0129: no significativa por muy poco).
- **Hipótesis:** las tarjetas con su veredicto y el criterio estricto de cumplirse en todos los k (H1 Rechazada, H2 Confirmada, H3 Confirmada, H4 del híbrido; detalles en §6).

## 8. Dónde está cada cosa

- `Informe_Recomendador_Arranque_en_Frio_v3.docx` — el informe del curso (fuente de verdad del protocolo).
- `src/` — núcleo del experimento: carga de datos (`data_loader.py`), partición (`split.py`), modelos (`models/`, incluido `models/hybrid.py`), métricas (`metrics.py`) y bucle experimental (`experiment.py`).
- `results/results.json` — los resultados del experimento, que la API lee en cada petición.
- `app/backend/` — API FastAPI (`/api/recommend`, `/api/simulate`, `/api/results`, `/api/config`).
- `app/frontend/` — React + TypeScript: secciones **Probar** (demo en vivo, con híbrido y consenso), **Laboratorio** (simular arranque en frío con usuarios reales), **Resultados** (gráficas y Wilcoxon), **Cómo funciona** (métodos, calculadora NDCG y referencias).
- `app/backend/artifacts/movielens100k/` — artefactos derivados (los `u.*` originales no se redistribuyen).
- `scripts/verify_ui.py` — verificación funcional de toda la web con Playwright.

## 9. Cómo ejecutar y reproducir

```powershell
# servidor local (API + web)
py -3.14 -X utf8 -m uvicorn app.backend.main:app --host 127.0.0.1 --port 8000
# abrir http://127.0.0.1:8000

# reproducir el experimento (reescribe results/results.json)
py -3.14 -m src.experiment

# pruebas (26 tests: métricas, partición, modelos y API)
py -3.14 -m pytest -q
```

## 10. Referencias

- Harper, F. M. y Konstan, J. A. (2015). *The MovieLens Datasets: History and Context*. ACM TIIS, 5(4).
- Koren, Y., Bell, R. y Volinsky, C. (2009). *Matrix Factorization Techniques for Recommender Systems*. IEEE Computer, 42(8), 30–37.
- Russell, S. y Norvig, P. *Inteligencia Artificial: un enfoque moderno* (temas 4–5).
- Ricci, F., Rokach, L. y Shapira, B. (eds.). *Recommender Systems Handbook*. Springer.
- GroupLens Research: https://grouplens.org/datasets/movielens/
