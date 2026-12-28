# Pulso · Tu diario fitness

Aplicación web adaptable a escritorio y móvil para registrar entrenamiento y peso. No necesita instalar dependencias.

[Abrir Pulso en GitHub Pages](https://moravevo.github.io/pulso-fitness/).

## Uso local

```powershell
npm start
```

Abre http://127.0.0.1:4173. Para comprobar la lógica de volumen, fechas, tendencias e importación:

```powershell
npm test
npm run check
```

## Incluido

- 83 ejercicios agrupados en empuje, jale, pierna y core, con búsqueda por nombre, equipo, músculo y patrón. Los personalizados también pueden elegir su grupo.
- Ilustraciones SVG originales por movimiento, con 20 dibujos individuales de jale: figuras humanas con volumen, posturas, agarres y equipos diferenciados en el selector, las rutinas y las sesiones.
- Cuatro plantillas y rutinas propias guardadas: crear, editar, ordenar ejercicios, definir series/repeticiones/RIR y reutilizar. También se puede guardar una sesión como rutina; cada sesión nueva reinicia las casillas de series completadas.
- Series, carga, repeticiones, RIR, sensación, historial y progreso por ejercicio.
- Cardio por actividad, ritmo y minutos: caminata, caminadora, trote/carrera, bicicleta, bicicleta estática, elíptica, remo, escaladora, cuerda y otros. Registro, edición e historial desde el celular; kcal activas estimadas o introducidas desde un reloj o máquina.
- Series directas e indirectas por músculo, con desglose de los ejercicios que contribuyen. Un mismo ejercicio puede tener varios músculos directos y secundarios, editables en cada sesión.
- Análisis de series por video para sentadilla (mide la rodilla), peso muerto (mide el torso y sigue el disco) y press de banca o inclinado (mide el codo), con nota de técnica del 1 al 10 en sentadilla y peso muerto: carga una serie grabada de lado y obtén repeticiones detectadas, ROM por repetición, tiempos de fase excéntrica y concéntrica, recorrido de la barra y velocidad aproximada de subida. Todo se procesa en el navegador; el video no se sube ni se guarda.
- Ventanas de **últimos 7 días móviles** (fecha del diario y los 6 días anteriores) y **semana calendario** (lunes hasta la fecha del diario). No se incluyen registros posteriores a la fecha elegida.
- Volumen con carga calculado como kg × repeticiones de las series completadas. Las series globales se cuentan una sola vez, aunque participen en varios músculos.
- Configuración inicial con edad, estatura, peso y objetivo para personalizar el diario y las estimaciones opcionales.
- Registro diario de peso en kg o lb, con la última unidad elegida guardada en el navegador y en las copias de seguridad; media móvil de siete días y gráfica de peso con porcentaje de grasa estimado en un eje secundario. La estimación opcional usa las circunferencias y la ecuación Navy; es orientativa y depende de la calidad de las medidas. Las medidas se guardan con cada registro y las copias anteriores siguen siendo compatibles.
- Exportación e importación JSON con validación.
- Exportación de un texto listo para una IA: tus registros en JSON compacto con un preset de instrucciones en español, para pegar en ChatGPT, Claude o Gemini y preguntar directamente sobre tus datos.
- Campos de al menos 16 px en móvil para evitar el acercamiento al enfocarlos, viewport limitado a escala 1 y gestos de página sin zoom. Safari y los ajustes de accesibilidad del navegador pueden conservar el zoom manual ([WebKit](https://webkit.org/blog/7367/new-interaction-behaviors-in-ios-10/)).

## Publicación en GitHub Pages

El workflow `.github/workflows/pages.yml` ejecuta las pruebas y publica únicamente `dist/` mediante GitHub Actions. El sitio funciona en la subruta del repositorio usando rutas relativas y no requiere servidor ni claves. En Settings → Pages, la fuente debe ser **GitHub Actions**.

Los registros del sitio anterior no se trasladan automáticamente: exporta la copia desde el navegador y origen anterior e impórtala en GitHub Pages.

## Criterio de conteo muscular

Cada serie completada suma 1 a cada músculo directo y 1 a cada músculo indirecto asignado, con columnas separadas. El total de participación es la suma de ambas; no equipara el estímulo de una serie directa con una indirecta. La carga no cambia el número de series: las flexiones cuentan aunque se registre 0 kg de carga añadida.

Ejemplo: 3 series de press de banca el lunes, 3 de press de pecho en máquina el miércoles y 3 de flexiones el domingo suman 9 directas de pecho, 9 indirectas de deltoides y 9 indirectas de tríceps. El lunes siguiente, el periodo móvil conserva las 6 series de miércoles y domingo, mientras la semana calendario comienza de nuevo.

Los roles iniciales son una clasificación de registro editable, no una medición individual de activación. Consulta la [biblioteca de movimientos de ACE](https://www.acefitness.org/resources/everyone/exercise-library/). Los registros antiguos conservan sus series y recuperan las asociaciones del catálogo por su ID; “Hombros” se agrupa como “Deltoides”. Los ejercicios personalizados antiguos conservan su músculo principal hasta que se editen sus secundarios.

Cada grupo se despliega para consultar sus músculos o porciones y los ejercicios que aportan series directas e indirectas a cada uno. Deltoides distingue anterior, lateral y posterior; Espalda distingue dorsales, romboides y erectores espinales; Trapecios conserva su propio grupo con porciones superior, media e inferior. Los demás grupos también incluyen detalle anatómico. Una serie puede participar en varios músculos del mismo grupo, pero cuenta una sola vez en el resumen de ese grupo. Por eso las filas del detalle no se suman para reconstruir el total. El conteo no diagnostica fatiga ni sobreentrenamiento y no pondera las indirectas como estímulo equivalente.

`dist/muscle-regions.js` contiene la clasificación orientativa por ejercicio. Se registran participaciones, sin porcentajes de activación ni reparto ficticio de series entre porciones. La referencia general es la biblioteca de ACE; para espalda, véase también su [comparación de ejercicios](https://www.acefitness.org/continuing-education/certified/april-2018/6959/ace-sponsored-research-what-is-the-best-back-exercise/), y para hombros, la [revisión de activación de las tres porciones del deltoides](https://pubmed.ncbi.nlm.nih.gov/39593452/). La activación no constituye una medición de hipertrofia ni de recuperación individual.

El botón de músculos de cada ejercicio permite ajustar el detalle en esa sesión. Las asignaciones se conservan en el campo opcional `muscleRegions`, también al guardar rutinas, repetir sesiones y exportar/importar copias. Los registros antiguos del catálogo recuperan una asignación orientativa por ID respetando los grupos editados; los personalizados y grupos sin asignación concreta aparecen como «Sin especificar». No se infiere una porción a partir del nombre libre del ejercicio.

## Análisis por video

El apartado **Entrenamiento → Análisis por video** acepta el video de una serie grabada con la cámara fija de lado (en dominadas, de frente o de espalda), cuerpo completo en cuadro. Los grupos soportados son la sentadilla y sus variantes (la repetición se mide con el ángulo de rodilla) el peso muerto convencional y rumano (se mide la inclinación del torso), las dominadas (se mide lo que sube el cuerpo) y el press de banca, inclinado y sus variantes en máquina o mancuernas (se mide el ángulo de codo). Cada ejercicio elegido indica su grupo. Antes de analizar se puede recortar el video en una tira de fotogramas con un tirador en cada extremo (`dist/video-trim.js`); el archivo original no se modifica y el tramo no puede pasar de 2 minutos. La app procesa los fotogramas en el navegador con [MediaPipe Pose Landmarker](https://developers.google.com/mediapipe) (Apache 2.0, servido desde la propia aplicación: ~20 MB de modelos la primera vez) y estima repeticiones, ROM por repetición, tiempos de bajada y subida, pausa en el fondo, recorrido de la barra y velocidad media de subida.

Si el celular quedó ladeado, inclinado o algo en diagonal, «Enderezar» permite arrastrar cuatro esquinas sobre algo rectangular del fondo (una puerta, una ventana o un espejo). De los lados de ese rectángulo se deduce cómo estaba girada la cámara y los puntos del cuerpo se miden como si hubiera mirado de frente (`dist/straighten.js`; la pantalla está en `dist/video-straighten.js`). Es opcional y vale para todos los ejercicios. Supone que la pared es paralela al movimiento, que la cámara no se mueve y la lente habitual de un celular. No recupera lo que el cuerpo tapa ni una vista muy diagonal. En dominadas sustituye a la corrección automática.

Durante el análisis y en los resultados puedes ver el video con el mapeo del cuerpo y el recorrido de la carga dibujados encima; esa vista vive en memoria durante la sesión, no se guarda con el registro.

En sentadilla, la app revisa además la técnica con ocho criterios: profundidad, inclinación del torso respecto a la espinilla, cadera y pecho al subir, recorrido de la carga, talones, control al bajar, extensión arriba y profundidad constante en la serie. Cada criterio queda «Bien», «En el límite», «A revisar» o «Sin medir», explica por qué importa y señala las repeticiones que se salen del rango. Profundidad y torso siguen el [Back Squat Assessment](https://pmc.ncbi.nlm.nih.gov/articles/PMC4262933); los demás límites son criterios prácticos definidos en `dist/technique-review.js`. Si la cámara no está de lado o el movimiento no parece una sentadilla, no se emite una valoración. La vista lateral no muestra rodillas hacia dentro ni redondeo de la espalda baja, y solo detecta levantamientos evidentes de los talones.

En peso muerto se distingue solo, por el movimiento de la barra, si las repeticiones son en el aire (rumano) o desde el suelo. Colocarse, levantar la barra antes de un rumano y dejarla no cuentan como repeticiones; esa levantada se valora aparte. `dist/plate-tracker.js` busca el borde circular del disco en cada fotograma, porque la pose no ve la barra y, al arrancar, el disco tapa las piernas. El golpe de la barra contra la espinilla no se ve: se estima el riesgo a partir de cuatro causas (cadera baja al empezar, cadera que sube antes que la barra, barra que rueda y barra que despega adelantada), según la [posición inicial de Starting Strength](https://startingstrength.com/training/common-deadlift-error-hips-too-low-and-the-bar-forward). Los centímetros suponen discos de 45 cm. Sin disco visible (mancuernas, por ejemplo) no se mide la barra y el conteo puede incluir colocarse o dejar el peso. La curva de la espalda se mide en peso muerto con la silueta que entrega MediaPipe (`dist/back-curve.js`): se toma el contorno entre cadera y hombro, se descarta lo que tapa el disco y se ajusta una curva. Incluye la ropa y su error ronda los 10°, así que distingue una espalda recta de una claramente redondeada, no una curva leve ni qué vértebras se mueven. En sentadilla no se mide, porque el rack y las personas de atrás ensucian el contorno.

En dominadas se graba de frente, o de espalda, con el celular en el suelo a unos 3 metros: de lado un brazo tapa la cara y al otro brazo, y el detector los confunde. `dist/camera-level.js` deduce cuánto apunta el celular hacia arriba, porque al subir la cadera, las rodillas y los tobillos deben recorrer los mismos centímetros y colgado el cuerpo guarda sus proporciones, y endereza la imagen. `dist/pullup.js` mide respecto a las manos. Arriba la barra puede tapar la cara, así que la altura de la barbilla se toma colgado y luego sigue a la cadera; estirar el cuello no cuenta. Se revisan barbilla sobre la barra, brazos estirados abajo, los dos brazos a la vez, cuerpo centrado, piernas quietas, control al bajar y altura constante. La barbilla tiene un margen de unos 6 cm a 3 metros, peor más cerca, y el balanceo hacia delante y atrás no se ve bien. Se probó con simulaciones y con el modelo 3D de la app, no con personas. No tiene vista 3D.

La nota del 1 al 10 es la media ponderada de los criterios medidos. Con algún criterio «En el límite» no pasa de 9 con alguno «A revisar» no pasa de 7 y con riesgo alto de golpear la espinilla no pasa de 5. No se da nota si la vista no es la indicada o faltan medidas esenciales. Se calcula al mostrarla: el registro solo guarda las medidas.

Cada repetición guarda además 24 posturas en números (`dist/motion-clip.js`, unos 500 bytes), sin imagen. Con ellas, «Verte en 3D» mueve el modelo anatómico como lo hizo la persona, muestra la técnica de referencia o superpone ambas en el mismo punto del recorrido. La referencia (`dist/form-pose.js`) se calcula con las proporciones del modelo y cumple los criterios de la revisión: es una guía, no la única técnica válida. El modelo no copia las proporciones de la persona, y ni el cuello ni las rodillas hacia dentro se miden. En el rumano, el disco tapa la cadera y las piernas son una reconstrucción que no se compara. El press y los análisis anteriores no tienen vista 3D.

Los ángulos se corrigen por la proporción del video. Los análisis guardados antes de esa corrección no tienen el campo `method` y sus grados y velocidades no son comparables con los nuevos. En sentadilla la carga se sigue con los hombros, porque el disco suele tapar las manos; en press, con las muñecas.

Estas medidas son estimaciones a partir de la posición detectada del cuerpo, con desvíos posibles de 5° a 15°: no detectan la carga (regístrala tú en la serie) y no constituyen un diagnóstico ni sustituyen la guía de un profesional. El conteo puede fallar con oclusiones, ropa holgada, cambios de cámara o encuadres parciales; la visibilidad del cuerpo se muestra con cada análisis.

El video elegido nunca sale del dispositivo: se decodifica localmente y no se guarda. Solo se conservan las medidas compactas en el campo opcional `videoAnalyses`, incluido en las copias JSON con validación; las copias anteriores que no lo contienen siguen funcionando. La velocidad en cm/s usa la estatura del perfil como referencia de escala; sin estatura se muestran unidades relativas del video.

## Datos y límites

El apartado **Entrenamiento → Cardio** muestra minutos, kcal activas y registros del periodo elegido. Los días con cardio también cuentan como días de movimiento.

Las estimaciones usan los MET del [Compendio de Actividades Físicas 2024](https://pacompendium.com/), con referencias específicas de [caminata y caminadora](https://pacompendium.com/walking/), [carrera](https://pacompendium.com/running/), [bicicleta](https://pacompendium.com/bicycling/) y [aparatos y cuerda](https://pacompendium.com/conditioning-exercise/). Como 1 MET equivale aproximadamente a 1 kcal/kg/hora, se estiman kcal **activas** mediante `(MET − 1) × peso en kg × minutos / 60`, redondeadas al entero. Se descuenta el reposo de ese tiempo; no es una medición individual. La estimación está disponible con un perfil de 19 a 59 años; otras edades, actividades o intensidades pueden usar kcal activas introducidas. No usar la estimación durante embarazo o lactancia. Confirma que tu dispositivo informa calorías activas y no gasto total.

El peso sugerido usa el último pesaje hasta la fecha del cardio, o el peso del perfil si no hay pesajes anteriores; nunca usa el peso objetivo. El peso confirmado y las kcal se conservan en el registro, de modo que nuevos pesajes no recalculan el historial. El campo opcional `cardio` se incluye en las copias JSON con validación; las copias anteriores que no lo contienen siguen funcionando. Los IDs de intensidad conservan sus MET para mantener la interpretación de los registros históricos.

El cronómetro de descanso comienza al confirmar las repeticiones de una serie nueva en una sesión en curso. Se muestra en una barra compacta, situada encima de la navegación inferior en celular, con el ejercicio y el número de serie. Tocar el nombre vuelve a esa serie; el botón de cierre detiene el cronómetro. Una nueva serie lo reinicia y finalizar la sesión lo detiene. Corregir reps, carga o RIR de una serie ya registrada no cambia su inicio. Las series antiguas y las sesiones finalizadas no reciben una hora ficticia al editarse.

La hora de registro se conserva en `recordedAt` de la serie y la referencia activa en el campo opcional `restTimer`. El tiempo se calcula desde esa hora, por lo que se recupera al cambiar de app, recargar o volver a abrir Pulso en el mismo navegador y origen, mientras se conserven sus datos. La actualización visual se suspende cuando la página está oculta. No incluye alarma ni notificación en segundo plano; depende del reloj del dispositivo. Las copias anteriores siguen siendo compatibles y las series copiadas a una rutina o sesión nueva comienzan sin hora de registro.

Las sesiones pertenecen a su día de entrenamiento, sin límite de 24 horas: si la persona entrena pasando la medianoche con la aplicación abierta, la sesión y su cronómetro continúan. Al volver a abrir Pulso en una fecha posterior, las sesiones que quedaron sin terminar de días anteriores se cierran solas y su cronómetro se detiene; sus series quedan guardadas en su fecha y la sesión puede reabrirse desde Entrenamiento.

La aplicación inicia con los registros vacíos. La demo se puede cargar manualmente desde Mis objetivos. Si el navegador aún conserva la demo anterior, sus datos de ejemplo se eliminan y aparece la configuración inicial. Los registros propios de versiones anteriores se conservan mientras se completa esa configuración.

La primera visita solicita los datos para personalizar el diario y las estimaciones opcionales. Los registros de entrenamiento y peso empiezan vacíos.

Los registros personales y el perfil se guardan en `localStorage` del navegador. Esta versión no incluye cuentas, sincronización entre dispositivos, base de marcas, escaneo de códigos de barras ni aplicación nativa. El JSON exportado permite mover los datos entre navegadores. Si se borran los datos del navegador, se necesita una copia para recuperarlos. Los archivos publicados no contienen registros personales. Los perfiles y registros propios creados con versiones anteriores se conservan; se pide completar el nuevo perfil inicial una sola vez.

Las series de ejercicios con peso corporal reflejan únicamente la carga añadida en el volumen.

## Consulta con una IA

En **Mis objetivos → Consulta tus datos con una IA** se genera un texto que combina un preset de instrucciones en español con un JSON compacto de tus registros del periodo elegido (30 o 90 días, o todo el historial): sesiones con series completadas, cardio, análisis por video y pesajes, más un resumen de conteos. El preset le explica al modelo qué significa cada campo, qué son estimaciones (kcal activas y análisis por video), que la ausencia de registros significa "no registrado" y no cero, y cómo debe responder: en español, con números y fechas concretas, sin juicios ni diagnósticos.

La alimentación está retirada de la interfaz y del texto para IA. Los registros anteriores se conservan en el navegador y en las copias JSON para evitar pérdida de datos.

El texto no se envía a ningún servicio automáticamente: sale del dispositivo solo cuando lo pegas o lo adjuntas al chat que elijas. No incluye el catálogo de alimentos ni datos ajenos a tus registros; la copia de seguridad JSON completa sigue siendo el formato para mover tus datos entre dispositivos.

## Fuente de alimentos

[USDA National Nutrient Database for Standard Reference, Release 28 (2016), archivo abreviado oficial](https://www.ars.usda.gov/ARSUserFiles/80400525/Data/SR/SR28/dnload/sr28abbr.zip).

`dist/foods.json` contiene la selección extraída, sin dependencias de servicios externos. Para regenerarla, extrae `ABBREV.txt` del archivo oficial dentro de `data/usda/` y ejecuta `node data/build-foods.mjs`. Los nombres de alimentos se han traducido; los nutrientes se conservan del registro original. Las medidas domésticas son orientativas.

## Estructura

- `dist/`: aplicación publicable, sin compilación.
- `dist/core.js`: cálculos puros y validación de copias.
- `dist/cardio.js`: catálogo con MET de referencia, kcal activas, peso por fecha y cálculos históricos de objetivo diario con cardio.
- `dist/kinematics.js`: geometría y segmentación de repeticiones sobre landmarks; funciones puras sin DOM.
- `dist/technique-review.js`: criterios, textos y nota de la revisión de técnica en sentadilla y peso muerto; funciones puras sin DOM.
- `dist/deadlift.js`: repeticiones y medidas del peso muerto a partir de la pose y del disco.
- `dist/pullup.js` y `dist/camera-level.js`: repeticiones y medidas de dominadas, y corrección de la inclinación del celular.
- `dist/plate-tracker.js`: localización y seguimiento del disco de la barra en imágenes en gris.
- `dist/back-curve.js`: curva de la espalda a partir de la silueta.
- `dist/pose-cleanup.js`: corrige los saltos del detector comparando cada punto con los fotogramas vecinos; lo que no se puede corregir se marca como no visible.
- `dist/motion.js`: transiciones de ventanas, páginas y pestañas; respeta «reducir movimiento» del sistema.
- `dist/form-viewer.js`, `dist/form-pose.js` y `dist/motion-clip.js`: vista 3D de la repetición y de la técnica de referencia.
- `dist/body-model.js`: piezas del modelo anatómico que comparten el laboratorio y la vista 3D.
- `dist/video-analyzer.js`: carga diferida de MediaPipe y recorrido de fotogramas del video en el navegador.
- `dist/vendor/mediapipe/`: paquete vendido de MediaPipe Tasks Vision y el modelo de pose (Apache 2.0).
- `prototype/`: prototipo aislado con el que se validó el pipeline; su `fixture.json` alimenta los pruebas del motor.
- `dist/app.js`: interfaz, persistencia y flujos de registro.
- `dist/exercise-visuals.js`: clasificación de patrones y dibujos SVG por movimiento.
- [Rig anatómico 3D](docs/rig-anatomico.md) con las reglas de anclaje, deformación y revisión de nuevos movimientos.
- `dist/pull-illustrations.js`: ilustraciones vectoriales de los 20 ejercicios de jale.
- `data/build-foods.mjs`: extracción reproducible de la selección USDA.
- `tests/core.test.mjs`: verificaciones con el ejecutor nativo de Node.js.
- `.openai/hosting.json`: configuración conservada del alojamiento anterior en Sites; GitHub Pages publica `dist/` con su propio workflow.

La tipografía se sirve desde Google Fonts, con fuentes de sistema como alternativa. Los registros no se envían a Google ni al servidor de alojamiento.

El color del modelo 3D representa la suma semanal de participaciones directas e indirectas por región, de verde grisáceo (0) a rojo (12 o más); es una escala visual, no una medida de estímulo ni una meta. Las asignaciones explícitas guardadas se respetan; los cambios del catálogo se aplican a ejercicios nuevos y registros sin detalle guardado.

El modelo incluye infraespinoso, oblicuos y regiones de flexores y extensores del antebrazo y de los dedos. Algunas asignaciones indirectas son aproximaciones dependientes de la técnica; el catálogo incluye ejercicios específicos para los dedos, el cuello, el hombro y los oblicuos. El grupo Cuello incluye el esternocleidomastoideo y la flexión de cuello. Las asignaciones anatómicas guardadas no se modifican automáticamente.
