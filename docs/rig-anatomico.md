# Rig anatómico 3D de Pulso

Referencia para implementar y revisar patrones de movimiento sobre `muscles.glb`. Las bandas, ángulos y pesos de esta guía son calibraciones del modelo y de las variantes animadas. Sus contratos verificables están en las pruebas enlazadas al final.

## Coordenadas y capas del rig

- Usa el espacio de reposo del GLB para localizar anclajes y medir vértices. `+Y` apunta arriba, `+Z` al frente y `X < 0` corresponde al lado derecho del cuerpo. El lado izquierdo refleja `X`. Para identificar una malla bilateral, `armSide()` y `legSide()` priorizan el centro geométrico. Algunos nombres del GLB tienen el lado cruzado.
- `armJoints()`, `legJoints()` y las funciones de pesos reciben coordenadas crudas. `RAW_TO_METERS = 0.0001` convierte `10 000` unidades crudas en `1 m`. Los desplazamientos de forma y `shoulderOffset` usan metros. Los ángulos del rig usan radianes. Las direcciones de los brazos se expresan en el espacio del cuerpo de pie, antes de aplicar la inclinación del torso.
- Define primero la **pose** y sus contactos. Luego usa **pesos de skinning** para mover cada zona con su anclaje óseo. Si falta acortamiento o volumen visible, añade un **morph target** relativo con desplazamientos locales y deltas de normales, que se aplica antes del skinning. El **tinte** comunica el esfuerzo ilustrado durante la repetición. Ajusta cada capa según su función.
- Para brazos y piernas, `armWeights()` y `legWeights()` mezclan pesos con `smoothstep` según la distancia a los planos articulares. `skinAttributes()` conserva y normaliza las cuatro influencias mayores por vértice. Usa pesos específicos si la banda genérica arrastra una inserción al segmento equivocado.

## Dorsal ancho, pectoral mayor y redondo mayor

### Dorsal ancho al elevar o separar el brazo

En este GLB, el volumen lumbar y la pared lateral del tórax permanecen con el tronco. Solo el tramo axilar cercano a la inserción humeral recibe influencia del hombro y del húmero. Dar peso al brazo a todo el borde lateral abre la espalda y hace que el dorsal atraviese los oblicuos.

`girdleWeights()` usa el producto de dos máscaras suaves. La influencia crece lateralmente entre `|X| = 0.125–0.185 m` y cae con la distancia al hombro entre `0.045–0.140 m`. Multiplica ambas máscaras por `follow = 0.6` y aplica `spread(a) = [(1 − a)², 2a(1 − a), a²]` a `torso`, `shoulder`, `upper`. `follow` es el tope del parámetro de mezcla. En el máximo, los pesos resultan `0.16`, `0.48` y `0.36`. El hueso `shoulder` interpola la mitad de la rotación humeral y distribuye el pliegue de la axila.

| Zona de control | Vértice de ejemplo en unidades crudas, lado derecho | Resultado comprobado |
| --- | --- | --- |
| Dorsal bajo | `[-1700, 10000, -600]` | `torso = 1` |
| Pared torácica bajo la axila | `[-1780, 12350, -400]` | `torso > 0.95` |
| Tramo cercano a la inserción humeral | `[-1800, 13100, -250]` | `shoulder > upper`, `upper < 0.5`, `torso < 0.3` |

### Pectoral mayor y redondo mayor

- **Pectoral mayor.** Conserva los vértices esternales en el tronco. La zona lateral próxima a la inserción sigue más al brazo. `girdleWeights()` usa `follow = 1` y una máscara de distancia al hombro más amplia. El anclaje esternal de ejemplo pesa `torso = 1` y la inserción de ejemplo supera `0.9` entre `shoulder` y `upper`.
- **Redondo mayor.** El perfil general comparte las bandas posteriores del dorsal. En el remo, `rowBackWeights()` aplica un perfil específico que mantiene el extremo medial en la escápula y lleva el lateral al húmero. Toma ese perfil como referencia cuando el nuevo movimiento requiera desplazar la cintura escapular.

## Remo con barra y cintura escapular

- **Agarre bilateral.** Fija la trayectoria de la barra, el ancho del agarre y la orientación de la palma. `gripArmPose()` coloca la muñeca a partir del punto de agarre y resuelve el codo con las longitudes de húmero y antebrazo del modelo y una dirección de flexión. Verifica el centro de la palma durante el ciclo completo. Si la mano se despega, revisa primero el objetivo de la muñeca y el alcance de la cadena.
- **Escápula y húmero.** `rowShoulderOffset()` adelanta el hombro abajo y lo lleva hacia atrás y hacia la columna al tirar. `applyArm()` aplica esa traslación al hueso auxiliar `scapula` y al origen del húmero. Trapecios y romboides conservan el anclaje vertebral y acompañan la escápula lateralmente. Redondos e infraespinoso mezclan escápula y húmero con bandas propias de cada malla.
- **Bordes compartidos.** Iguala los pesos de trapecio y deltoides en los puntos donde se unen y lleva el morph a cero en esa unión. Si aparece una separación, compara el desplazamiento de los dos bordes en la misma fase. En el trapecio inferior, `rowBackOffset()` añade un deslizamiento localizado al alcanzar al frente para mantener su relación con el dorsal.
- **Dorsal durante el tirón.** El remo conserva el skinning de `girdleWeights()` para el dorsal. `rowBackOffset("lat", …)` añade acortamiento en la región superolateral y relieve en el vientre posterior. La zona lumbar de control queda sin desplazamiento. Revisa el remo desde atrás y con la opción de ver los romboides debajo del trapecio.
- **Fase del esfuerzo.** `rowMuscleTint()` vincula el color de bíceps, braquial y braquiorradial a la flexión del codo. El trapecio inferior usa la fase de retracción. Mantén las curvas propias de cada acción cuando sus plazos difieran. La intensidad del tinte es ilustrativa.

## Encogimientos de trapecio con mancuernas

- **Patrón.** La variante bilateral mantiene los pies paralelos, el tronco erguido y la cabeza alineada con la columna. Las mancuernas cuelgan al lado de los muslos, con agarre neutro y codos casi extendidos. Ambos hombros suben hacia las orejas, se sostienen brevemente y vuelven abajo con control. [Técnica de ACE](https://www.acefitness.org/resources/everyone/exercise-library/75/standing-shrug/) y [variante estándar con los brazos a los lados](https://pubmed.ncbi.nlm.nih.gov/24342452/).
- **Cintura escapular.** El centro del hombro sigue un arco de elevación clavicular en el plano frontal. La escápula gira ligeramente alrededor del hombro ya elevado. El recorrido de unos `52 mm` y el giro escapular de unos `11°` son calibraciones del GLB. Mantén los segmentos del brazo y la muñeca en la misma orientación durante el ciclo y comprueba que ambas mancuernas sigan a los hombros. [Cinemática de clavícula y escápula en el encogimiento](https://pmc.ncbi.nlm.nih.gov/articles/PMC9937811/).
- **Anclajes y tinte.** `shrugShoulderWeights()` fija los orígenes cervicales del trapecio superior y del elevador de la escápula, y deja que sus inserciones sigan la cintura escapular. `shrugTrapOffset()` concentra el relieve entre los anclajes. El tintado enfatiza el trapecio superior y refleja el aporte menor de las otras porciones. [Electromiografía de las tres porciones](https://pubmed.ncbi.nlm.nih.gov/12774999/) y [participación del elevador de la escápula](https://pubmed.ncbi.nlm.nih.gov/26409441/).

## Dominadas pronadas, supinas y barra fija

- **Agarre y recorrido.** `pullupPose()` fija la barra en coordenadas de mundo y resta la traslación vertical del cuerpo para calcular el objetivo local de cada mano. El solucionador bilateral conserva las longitudes de húmero y antebrazo. Comprueba ambas palmas en fases intermedias, la extensión inferior y el cierre del ciclo.
- **Despeje facial.** En el GLB en reposo, el extremo anterior de la nariz está en `Z ≤ 0.1168 m`. Con la barra en `Z = 0.140 m` y radio `0.014 m`, su superficie posterior queda al menos `0.0092 m` delante de esa caja envolvente. La medición es en el espacio del cuerpo de pie y no sustituye la inspección de perfil.
- **Orientación del agarre.** En reposo las mallas palmares están hacia `+Z` (interóseos palmares alrededor de 0.056 m frente a dorsales alrededor de 0.053 m; oponente del pulgar alrededor de 0.060 m). La flexión distal también apunta a `+Z`. El giro de mano `X = π` lleva la palma a `−Z`, hacia el cuerpo: es supino. Para pronar, se añade un giro de `±π` alrededor del eje longitudinal local `Y`, con signos espejados, y se reparte parcialmente en el antebrazo. `gripArmPose()` rota el desplazamiento de la palma en ese mismo marco antes de resolver la muñeca. Revisa pulgares, continuidad de la malla y contacto en ambos lados.
- **Evidencia y tinte.** Las dos variantes mantienen dorsal y redondo mayor como protagonistas; el tinte es ilustrativo, no representa porcentajes EMG ni modifica estadísticas. Bíceps y pectoral mayor reciben un énfasis discretamente mayor en supina, y el trapecio inferior en pronada; dorsal y braquiorradial mantienen el mismo perfil en ambas. [Youdas et al., 2010](https://pubmed.ncbi.nlm.nih.gov/21068680/) observaron mayor activación de bíceps y pectoral mayor en supina y del trapecio inferior en pronada. [Dickie et al.](https://research.winchester.ac.uk/en/publications/electromyographic-analysis-of-muscle-activation-during-pull-up-va-3/) no encontraron una ventaja global por agarre para dorsal, bíceps o braquiorradial. [Urbanczyk et al., 2020](https://onlinelibrary.wiley.com/doi/full/10.1111/sms.13780) estimaron fuerzas mediante un modelo, una medida distinta de EMG.
- **Dedos.** `pullupFingerOffset()` curva la zona distal en el espacio de reposo, antes del skinning, y se desvanece en `Y = 0.815 m`; la muñeca queda sin desplazamiento. Las dominadas y el hip thrust con barra comparten esta flexión. En los demás ejercicios la influencia vuelve a cero. Revisa visualmente el contacto de los dedos y la palma con la barra.
- **Deltoides posterior.** Resalta la porción espinal en ambos lados. El tinte aumenta desde el inicio del tirón según la dirección del húmero y representa la participación de forma ilustrativa. La señal se observó con electromiografía en dominadas pronadas y un modelo biomecánico estimó su contribución al iniciar la subida. [Snarr et al., 2017](https://digitalcommons.georgiasouthern.edu/health-kinesiology-facpubs/85/) y [Urbanczyk et al., 2020](https://onlinelibrary.wiley.com/doi/full/10.1111/sms.13780).

## Sentadilla con barra y tejidos que cruzan articulaciones

- **Apoyo.** `squatLegPose()` parte del tobillo fijo, reconstruye rodilla y cadera con las longitudes de tibia y fémur, y conserva la orientación del pie. `squatPose()` ajusta la inclinación del torso para mantener la barra cerca del mediopié. Reutiliza esa secuencia cuando el nuevo patrón tenga un apoyo fijo comparable.
- **Cuádriceps.** En `squatLegWeights()`, los vastos siguen el fémur por arriba y el recto femoral también recibe peso del tronco en la zona de la cadera. Los cuatro extremos reciben peso de la rótula. `squatQuadAttachmentOffset()` reúne las puntas en una huella patelar común y desvanece la corrección arriba del tendón. El perfil `PATELLAR_PROFILE` conecta el anclaje patelar con el tibial. Si las cuatro puntas parecen tiras separadas en flexión profunda, revisa primero esa huella y el enlace con el tendón.
- **Aductor mayor y pantorrilla.** Mantén el extremo distal del aductor mayor en el fémur. En el gastrocnemio, la zona proximal puede seguir el fémur cerca de la rodilla. El sóleo sigue la pierna bajo la rodilla. Los pesos específicos preservan esas diferencias cuando aumenta la flexión.

## Sentadilla búlgara con mancuerna

- **Patrón.** El pie delantero queda plano y la rodilla sigue la dirección del pie con un avance gradual. La pelvis baja entre los apoyos y el torso se inclina ligeramente desde la cadera. La subida combina extensión de cadera y rodilla delanteras. La variante del laboratorio usa un banco estable, el empeine como apoyo trasero y una mancuerna colgando en la mano contraria a la pierna delantera. El control del laboratorio invierte los dos lados. [Técnica de la sentadilla búlgara](https://doi.org/10.1519/SSC.0000000000000319).
- **Apoyos en el rig.** La planta delantera permanece en el suelo. El tobillo posterior gira alrededor de `BULGARIAN_INSTEP` en el plano sagital, con el apoyo en `Y = 0.31 m` y `Z = −0.64 m`. Resuelve la rodilla trasera con la intersección inferior de los arcos del fémur y la tibia. La pelvis y los dos segmentos conservan sus anclajes durante el ciclo. Reutiliza el perfil de rótula y los pesos de la sentadilla con barra.
- **Trabajo medido.** La pierna delantera recibe la gran mayoría de la fuerza vertical y el apoyo trasero también influye en el momento que deben vencer los extensores de cadera delanteros. Estudios con electromiografía registraron actividad de cuádriceps, glúteo mayor y medio e isquiotibiales. La inclinación del torso puede modificar el aporte del glúteo mayor y del bíceps femoral. [Fuerzas bajo los pies](https://pubmed.ncbi.nlm.nih.gov/32796420/), [momentos de cadera](https://pmc.ncbi.nlm.nih.gov/articles/PMC12408075/) y [electromiografía](https://pmc.ncbi.nlm.nih.gov/articles/PMC12382192/).
- **Interpretación visual.** El cuádriceps y el glúteo mayor delanteros comparten el énfasis principal. Controlan la bajada y ayudan a extender rodilla y cadera al subir. Se ilustra un aporte secundario de los isquiotibiales y, por su función, del aductor mayor en la extensión de cadera y de la pantorrilla en el control del tobillo. La cabeza corta del bíceps femoral tiene menos énfasis porque cruza la rodilla. El glúteo medio, los erectores y los oblicuos se muestran como estabilizadores. Los flexores de la mano cargada mantienen el agarre. Los colores son ilustrativos. [Momentos articulares de la búlgara](https://pmc.ncbi.nlm.nih.gov/articles/PMC8136570/) y [función del aductor mayor](https://doi.org/10.1152/japplphysiol.00600.2024).

## Hip thrust con barra

- **Dos apoyos fijos.** `hipThrustPose()` lleva un punto posterior del tronco, `[0, 1.285, −0.105] m` en reposo, al borde de la banca, `[0, 0.372, −0.380] m` en mundo. El torso pivota sobre ese apoyo, entre `−0.98 rad` abajo y `−π/2` arriba. En el GLB, los vértices del trapecio ascendente más próximos al borde quedan a unos `1.2 mm` durante el recorrido.
- **Cadena de la pierna.** `hipThrustLegPose()` fija ambos tobillos y obtiene la rodilla en la intersección superior de los arcos de tibia y fémur. Mantiene la abducción con la proyección sagital del fémur. Coloca el tobillo `4.1 mm` por debajo de su altura de reposo para que el punto inferior del flexor corto de los dedos toque el suelo. El pie conserva una apertura fija y permanece horizontal. Arriba los muslos quedan casi paralelos al torso y las tibias, cerca de la vertical.
- **Carga y manos.** Sitúa el eje de la barra en el marco del torso y desplaza el centro de su almohadilla ligeramente hacia el abdomen y hacia delante al bajar. El radio de `0.039 m` se comprueba contra la superficie anterior del pliegue de cadera. Usa el mismo objetivo local de barra para resolver ambas palmas a `0.52 m` de separación y oriéntalas hacia la cadera para sujetar la barra desde arriba.
- **Cabeza y esfuerzo.** `headWeights()` mezcla tronco y cabeza entre `Y = 1.38–1.50 m` en reposo, con el pivote en `[0, 1.473, −0.013] m`. El giro relativo aumenta de `0.12` a `0.34 rad` para que la cara acompañe la elevación con el mentón recogido. El tinte y el relieve del glúteo mayor aumentan durante la extensión, con tinte secundario en los isquiotibiales según el catálogo.

## Elevación de talones y continuidad del Aquiles

- **Pivote en el antepié.** `CALF_FOREFOOT` indica el punto de apoyo en los metatarsianos. `calfPose()` compensa la traslación de la raíz en `Y` y `Z` al rotar el tobillo para conservar el contacto con el escalón. La corrección de los dedos es leve. La variante actual repite parciales en dorsiflexión, de `−34°` a `−8°` según la convención del rig, con la rodilla estable. Esos extremos describen esta variante.
- **Anclajes del tendón.** `calfLegWeights()` asigna el extremo inferior del Aquiles al calcáneo, con peso `foot`, y el superior a la pantorrilla, con peso `shin`. `calfMuscleOffset()` comparte el desplazamiento longitudinal entre el extremo superior del tendón y el vientre contiguo. El desplazamiento se desvanece hacia el calcáneo y hacia los orígenes proximales.
- **Forma bajo carga.** Concentra el relieve en el vientre, con perfiles distintos para gastrocnemio y sóleo. La influencia del morph pasa de negativa en el estiramiento a positiva al subir. Usa una vista posterior oblicua y la opción de ver el sóleo para revisar la transición al Aquiles.

## Press de banca con mancuernas

- **Tinte del tríceps.** La cabeza larga recibe un tinte más tenue en ambos brazos. Las cabezas lateral y medial usan el tinte secundario general. La diferencia es ilustrativa. El estudio observó una menor área activada en la cabeza larga respecto a las otras dos en un corte de la zona media del brazo, mediante resonancia magnética tras un press unilateral con mancuerna. [Wakahara et al., 2013, fig. 4B](https://doi.org/10.1249/MSS.0b013e3182995349).

## Referencias para otros patrones

| Patrón | Punto de partida en el rig | Qué reutilizar |
| --- | --- | --- |
| Flexión libre de codo | `curlFlexionAt()`, `elbowFlexionAxis()` | Flexión bilateral hacia delante. Al usar landmarks, `flexionFromLandmarks()` descuenta la flexión ya presente en reposo. |
| Empuje horizontal con apoyo | `benchArmPose()`, `benchLegPose()` | Define el húmero en coordenadas del cuerpo de pie. La rotación del cuerpo lleva `+Z` hacia arriba en la banca. Verifica antebrazos cerca de la vertical abajo y pies apoyados. |
| Elevación lateral | `scapularPlaneDir()`, `lateralRaiseArmPose()`, `hingeLegPose()` | El ejemplo eleva el brazo en un plano unos `25°` por delante del plano frontal, con flexión de codo estable. La pronación se reparte entre codo y muñeca y las piernas compensan la inclinación del torso. |

## Incorporar y verificar un patrón

1. Identifica la variante del catálogo, los puntos de apoyo o agarre y los extremos de la repetición. Toma como base el prototipo que comparta esos contactos y las articulaciones que los sostienen.
2. Implementa la pose continua de ambos lados en `EXERCISE_MOTIONS`. Antes de ajustar la malla, comprueba alcance, longitud de segmentos, continuidad del ciclo, apoyos y agarres en fases intermedias.
3. Para cada zona que cruce una articulación, identifica el hueso de cada extremo y comprueba un vértice por anclaje y otro de transición. Si hace falta relieve, aplícalo localmente entre anclajes. Revisa las mallas vecinas en los extremos y durante la transición. Conserva coordenadas de control y el criterio de aceptación cuando una corrección sea reutilizable.
4. Si agregas pesos o morphs específicos, restablece las influencias y los pesos correspondientes al cambiar de ejercicio. Para publicar la animación en la guía muscular, conecta el botón `data-exercise`, el parámetro `?ejercicio=` del laboratorio y el ID del catálogo en `dist/exercise-animations.js`. Los IDs del catálogo, las claves internas y los parámetros de URL pueden diferir.
5. Ejecuta `node --test tests/body-rig.test.mjs tests/exercise-animations.test.mjs`. Con `npm start`, abre `/animation-lab.html` y usa el control de fase para revisar ambos lados, las poses extremas e intermedias y el cierre del ciclo. Repite en `?ejercicio=<clave>&embed=1` al tamaño de la guía muscular. Las pruebas comprueban la geometría calculada y el enlace al catálogo. En el laboratorio se comprueban las intersecciones y la lectura visual de la malla.

- [Rig, poses, máscaras y desplazamientos](../dist/body-rig.js)
- [Montaje de la escena, skinning y morph targets](../dist/animation-lab.js)
- [Laboratorio de animación](../dist/animation-lab.html)
- [Enlace de animaciones con el catálogo](../dist/exercise-animations.js)
- [Pruebas del rig](../tests/body-rig.test.mjs) y [pruebas de integración con el catálogo](../tests/exercise-animations.test.mjs)
