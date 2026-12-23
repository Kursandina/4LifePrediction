# 🔮 4Life Predict — Intelligence Hub

Dashboard inteligente para analizar y predecir el avance de afiliados en **4Life Colombia (Plan Tu Proyecto de Vida / Life Rewards Plan™)**.

## ⚡ Flujo Mensual Ultra-Rápido (Opción 1 — Menos de 2 segundos)

Cada mes, para actualizar la organización completa con los dos reportes oficiales de 4Life:

1. **Descarga tus 2 reportes oficiales desde 4Life:**
   * **Target Report / Who is Close** (`.csv` o `.xls`) → Se guarda en tu carpeta `Descargas` o `Escritorio`.
   * **Distributor Performance** (`.csv`, `.txt` o `.xlsb`) → Se guarda en tu carpeta `Descargas` o `Escritorio`.
2. **Abre la plataforma:**
   * Ve a [http://localhost:8765/](http://localhost:8765/)
3. **Procesa en 1 Clic:**
   * Entra a **📥 Importar y Procesar Datos** en el menú lateral.
   * El sistema detecta automáticamente ambos archivos en tu equipo.
   * Haz clic en **⚡ Procesar Archivos del Mes**.
   * En **1 a 2 segundos**, procesa las **56.836 filas**, salta automáticamente las filas de metadatos/encabezados y actualiza toda la base de datos sin congelar tu navegador.
4. **Listo:**
   * Ve al **Dashboard**, a **🔮 Predicciones** o al **🌳 Árbol Organizacional** para ver los análisis y recomendaciones de avance de rango en tiempo real.

---

## 🚀 Opciones Adicionales de Carga

### Carga Manual en el Navegador
Si prefieres no usar la detección automática, puedes arrastrar los archivos `.csv`, `.xls`, `.xlsb` o `.xlsx` directamente en el área de carga manual de la página de importación.

### Cargar Datos de Demostración
Haz clic en **"🎲 Cargar Demo"** para explorar 6 meses de historial realista adaptado al plan vigente de 4Life sin necesidad de subir archivos.

---

### Columnas del CSV
| Columna | Descripción | Ejemplo |
|---------|-------------|---------|
| `id` | ID único del afiliado | A001 |
| `name` | Nombre completo | Juan García |
| `email` | Correo electrónico | juan@email.com |
| `phone` | Teléfono | +57 300 123 4567 |
| `join_date` | Fecha de inscripción | 2026-01-15 |
| `rank` | Rango actual 4Life | Constructor |
| `vp` | Volumen Principal (compras personales + clientes preferentes / MiTienda) | 120 |
| `lp3` | Volumen en LP de los primeros 3 niveles (sin compresión) | 920 |
| `ov` | Volumen Organizacional total (LP de toda la red) | 1450 |
| `enrolled` | Inscritos personales activos (≥ 100 VP) | 3 |
| `qualified_legs` | Piernas independientes calificadas al rango requerido | 2 |
| `sponsor_id` | ID del patrocinador directo (para ubicar en pierna y nivel exacto) | A001 / L001 |
| `leader_id` | ID del líder/cabeza de red | L001 |
| `leader_name` | Nombre del líder | Carlos López |
| `leader_rank` | Rango del líder | Presidencial |

> **Compatibilidad:** El importador también acepta alias en español (`volumen_principal`, `volumen_3_niveles`, `volumen_organizacional`, `inscritos`, `piernas`) y columnas de plantillas anteriores (`lp`, `bv`, `gv`, `enrollments`).

### Rangos Oficiales Vigentes (Expansión de Rango — Plan Tu Proyecto de Vida)
- **Nivel inicial:** Afiliado
- **Inicio y Construcción:** Asociado · Constructor · Constructor Élite
- **Liderazgo Diamante:** Diamante · Diamante Élite · Presidencial · Presidencial Élite
- **Liderazgo Ejecutivo:** Bronce · Bronce Élite · Plata · Plata Élite · Oro · Oro Élite · Platino · Platino Élite

En la vista **🔮 Predicciones** puedes desplegar la **Guía Oficial de Rangos 4Life** con los requisitos exactos de `VP`, `Inscritos`, `LP 3 Niveles`, `OV` y `Piernas Calificadas`, junto al resumen de **Bono Constructor ("Yo y Mis 3")** y **Recompensas Rápidas (25%)**.

## 📊 Vistas del Dashboard

### 1. Dashboard Principal
- **Velocímetro Semicircular de Salud de Red (Radial Speedometer)**: Puntuación compuesta 0–100% que integra retención de lealtad (2+ meses con VP ≥ 100), tasa de activos y factor de duplicación frontal.
- **Fondo de Bono Constructor Proyectado ("Yo y Mis 3")**: Simulador multinivel que calcula el pozo en USD del equipo en Nivel 1 ($50), Nivel 2 ($200) y Nivel 3 ($800), con alerta de constructores a un paso de calificar.
- **Tarjetas Bento de Recomendaciones Estratégicas IA**: Asistente proactivo que detecta alertas de retención inmediata, ascensos inminentes y aceleradores de bonos.
- **Gráfica de Tendencia Spline con Área Gradiente (Glow SVG Area)**: Curvas suaves con sombreado de gradiente y tooltips interactivos al pasar el mouse.
- **Gráfica de Barras Cápsula Bicolor (Cumplimiento VP por Rango)**: Muestra visualmente la proporción de calificados (≥100 VP) vs en riesgo por cada rango.

### 2. Afiliados
- Lista completa con filtros por rango, estado y búsqueda
- Métricas reales (`VP`, `LP 3N`, `OV`, `Inscritos`, `Piernas`)
- Progreso hacia el próximo rango
- Probabilidad de avance (predicción IA) y exportación a CSV

### 3. Perfil Individual
- **Plan de Acción Prescriptivo IA**: La IA genera la recomendación exacta de lo que le falta hacer al afiliado para calificar su rango o su bono.
- **Alerta de Inactividad Temprana (Churn Risk Radar)**: Advertencia cuando un afiliado activo reduce su VP o LP para llamar a tiempo.
- **Indicador de Bono Constructor Multinivel**: Estatus de calificación a Nivel 1 ($50 USD), Nivel 2 ($200 USD) o Nivel 3 ($800 USD).
- Gráfico interactivo mensual (`LP 3N` / `OV` / `VP`)
- Historial de actividad mes a mes

### 4. Estructura de Red 4Life (Organigrama Interactivo)
- **Representación gráfica fiel al modelo 4Life**: Línea Ascendente ➔ Patrocinador ➔ **TÚ** ➔ Línea Frontal ➔ Piernas ➔ Volumen de Tres Niveles (N1–N3) ➔ Línea Descendente (N4+ Profundidad)
- **Selector de enfoque dinámico**: Enfoca la vista como "TÚ" en cualquier líder o afiliado de tu red para explorar su estructura y piernas
- **Semáforo de cumplimiento en tiempo real**:
  - `✓ Verde`: Cumple con el requisito de calificación (`VP ≥ 100`)
  - `⚠️ Ámbar`: En riesgo o inactivo (`VP < 100`) con llamado de atención inmediato
  - `🚀 Púrpura`: Listo para avanzar (probabilidad IA `≥ 80%`)
- **Agrupación por Piernas (Legs)**: Métricas clave por pierna (OV acumulado, rango máximo alcanzado, miembros activos)
- **Zona de Volumen de Tres Niveles**: Destacado visual de los niveles 1, 2 y 3 para control de bonos y calificaciones de rango
- **Filtros rápidos interactivos**: Todos, Cumplen VP ≥ 100, Faltantes/Riesgo, Listos para avanzar

### 5. Líderes
- Vista por líder con su red de afiliados y oportunidades detectadas
- Botón **"📋 Copiar Reporte para Líder"** con resumen listo para enviar por WhatsApp o correo

### 6. Predicciones
- **Filtros de ETA (Tiempo Estimado de Ascenso)**: `🚀 Califica este mes`, `⏱️ En ~1 mes`, `⏱️ En ~2 meses`, `⏱️ En 3+ meses`.
- **Columna de Plan de Acción Prescriptivo IA**: Cada afiliado tiene una instrucción personalizada generada por el motor analítico.
- Motor de IA con nivel de confianza según meses cargados
- Ranking ordenado por probabilidad de ascenso
- Guía desplegable oficial de requisitos por rango

### 🎯 Oportunidades
* **Recuperar rango:** quienes hoy califican por debajo de su rango más alto, ordenados por cercanía (solo Target Report).
* **Primeros 90 días:** primer volumen (de los últimos 12 meses) en el mes en curso o los dos anteriores. Los reportes no traen fecha de inscripción.
* **Logros y aniversarios:** ascensos del mes y aniversarios con las fechas oficiales de rango (Diamante+). Datos ya procesados deben volver a procesarse.
* **Países:** resumen de todos los países que el usuario puede ver (`/api/countries/summary`).

* **Reactivar / Riesgo 3 meses / supervivencia de nuevos** (`retention.py`): probabilidades con su acierto validado en cada pestaña.
* **Modelo de ascenso** (`boosting.py`): al reentrenar se comparan tres candidatos en dos periodos; solo se reemplaza el actual si otro mejora en ambos.
* **Vista previa:** antes de procesar se muestran filas, personas, totales y alertas (`/api/preview`); nada se guarda hasta confirmar.
* **Borrar país:** *Accesos → Países* (solo los creados en la app; borra también sus datos).

## 🤖 Motor de Predicción (v2 — calibrado con tus datos)

Cada vez que procesas los reportes, `predictor.py` hace esto:

1. **Backtest con 12 meses reales** (Distributor Performance): para cada afiliado y mes pregunta "¿con lo que se sabía entonces, subió a un nuevo pico de rango en 1, 3 o 6 meses?" y entrena una **regresión logística** con features de progreso, nivel y deriva de LP3/OV, consistencia de VP y rango.
2. **Validación temporal honesta**: entrena con los meses antiguos y mide en los recientes. Las métricas (AUC, Brier, tabla de confiabilidad) se ven en *Predicciones → Precisión del modelo*.
3. **Probabilidad por horizonte** (cierre actual, 1, 2, 3 y 6 meses) en vez de un promedio de requisitos. El "progreso de requisitos" sigue disponible aparte.
4. **Complejidad por requisito** (`config/complexity.json`, editable): VP = 1, inscritos = 3, LP3 = 3, OV = 4, piernas = 5. El tiempo de cada uno sale de la **velocidad real** del afiliado (volumen) o de la tasa de reclutamiento/desarrollo de piernas ajustada por su actividad. El **cuello de botella** define el ETA.
5. **Complejidad real por rango en Colombia**: tasa mensual de avance observada y % de afiliados activos que ya cumplen el LP3/OV exigido.

> **Qué esperar:** avanzar de rango es un evento poco frecuente (≈5% en 3 meses). En la validación el modelo ordena mejor que mirar solo el LP3 (AUC ≈ 0.67 vs 0.62; el 10% de mayor probabilidad captura ≈ 28% de los avances reales), pero **no es una bola de cristal**: las probabilidades altas (>35%) están algo sobreestimadas y se apoyan en pocos casos. Las cifras exactas se recalculan en cada importación.

**Limitaciones conocidas**
- El historial solo trae VP / LP3 / OV / rango pagado. Inscritos y piernas **solo existen para quienes están en el Target Report**; para el resto (confianza "baja") se asume el promedio de la red.
- El Target Report no trae columna de piernas Presidencial Élite; se aproxima con las de rangos superiores.
- Los **Clientes Preferentes** no tienen plan de carrera y se excluyen del pronóstico (`includePreferredCustomers` en `config/complexity.json`).
- Se corrigió un bug: las piernas "Constructor Élite" nunca se contaban (clave `build_elite` vs `builder_elite`), lo que dejaba en 0 las piernas requeridas para Diamante Élite.

## 🎯 Precisión real mes a mes (snapshots)

Cada importación guarda en `data/snapshots/YYYY-MM.json` lo que el modelo predijo. Al procesar el mes siguiente se compara contra lo que realmente pasó y aparece en *Predicciones → Precisión del modelo → Precisión real* (AUC, Brier, tabla predicho vs. real). **No borres esa carpeta**: es tu único registro propio de aciertos. El primer snapshot ya está guardado (2026-11); la medición aparece al importar diciembre.

## ✅ Qué hacer hoy, WhatsApp y Excel

- **Qué hacer hoy** (menú lateral): lista priorizada por probabilidad real, días al cierre y cuello de botella. Tipos: cierre de rango, y retención (cayó el VP). El Bono Constructor no se analiza (requiere otro informe). Cada fila tiene mensaje de WhatsApp listo (`wa.me`; **tú** lo envías, no se automatiza), copiar mensaje y marcar como hecho. Los teléfonos solo vienen en el Target Report.
- **Excel**: botón 📊 en *Predicciones* y en *Qué hacer hoy* (`.xlsx` con SheetJS; si no hay internet baja un CSV compatible con Excel).
- **Rendimiento**: el dataset se sirve comprimido (`dataset.json.gz`, ≈1,4 MB de transferencia en vez de ≈21 MB) y el servidor ya no deja el CSS/JS en caché.

## 📬 Automatización de correos

**Oculto en la interfaz** (los informes no traen correos; el contacto se hace por WhatsApp desde *Qué hacer hoy*). El código del mailer sigue en el proyecto y se reactiva restaurando el ítem de menú en `js/app.js`. Pestaña **Generador de Emails → 📬 Automatización**. Campañas: *Avance de rango*, *Recordatorio de cierre*, *Alerta de retención* y *Resumen para el matriculador*.

1. **Contactos:** los reportes de 4Life **no traen correos**. Descarga la *Plantilla de contactos* (ya incluye los IDs del segmento), completa `email` y súbela. Se guarda en `data/contacts.csv`.
2. **SMTP:** configura servidor/usuario en el panel y define la contraseña **fuera de la app**:
   ```powershell
   setx FOURLIFE_SMTP_PASSWORD "tu-contraseña-de-aplicación"
   ```
   (Gmail/Outlook exigen "contraseña de aplicación".) Usa *Probar conexión SMTP*.
3. **Seguro por defecto:** todo arranca en **simulación**. El envío real requiere marcar *Habilitar envío real* **y** confirmar en el botón. Hay límite por ejecución/día, pausa entre envíos, no repetir a la misma persona (7 días), lista de bajas, cabecera `List-Unsubscribe`, y toda la bitácora queda en `data/email_log.jsonl`.
4. **Automático:** activa *Programación automática* (hora y días del mes) y deja `server.py` corriendo, o usa el Programador de tareas de Windows sin servidor abierto:
   ```powershell
   schtasks /Create /SC DAILY /TN "4Life Predict" /ST 09:00 /TR "python C:\ruta\4LifePrediction\run_scheduled.py"
   ```
   La rutina procesa reportes nuevos de `import/` y ejecuta las campañas (respeta el modo simulación).
5. **CLI:** `python mailer.py plan --kind avance`, `python mailer.py send --kind avance [--live]`.

Los endpoints de correo solo responden desde `localhost`. Pruebas: `python -m unittest test_engine -v`.

## ⚙️ Instalación
```powershell
pip install -r requirements.txt
python server.py
```

> **💡 Tip:** Importa datos cada mes para entrenar el historial. Con 6+ meses el modelo alcanza confianza alta.

## 💾 Almacenamiento
Los datos se guardan localmente en `localStorage` del navegador. No se envían a ningún servidor externo.

### Validación de requisitos contra el rango real
El Target Report trae el rango que cada afiliado califica **hoy**. El sistema aplica la tabla oficial (VP, inscritos totales y frontales, LP 3 niveles, OV y piernas) y compara el resultado con ese rango real: coincide en ~95% de los casos. Reglas de la guía oficial incluidas: las piernas son independientes y nacen en la línea frontal (nunca hay más piernas que frontales); Asociado/Constructor/Constructor Élite exigen todos los inscritos en la línea frontal y los demás al menos la mitad; Oro exige haber alcanzado Plata Élite (se cumple por construcción porque el objetivo es HighRank+1).
Si alguien cumple en papel pero el reporte no lo sube de rango, queda marcado con ⚠️ ("requisito no verificable": normalmente piernas no independientes o volumen comprimido), no cuenta como "listo" y su probabilidad y tiempo se calculan con una pierna faltante.

### Riesgo de caída (`churn.py`)
Probabilidad de que un afiliado activo (VP ≥ 100 el último mes cerrado) **no** llegue a 100 VP el mes siguiente. Se entrena con el historial de 12 meses de toda la red y se valida con los últimos 3 meses (AUC ≈ 0,83). Aparece en el perfil, en el dashboard (*Riesgo de caída este mes*) y como tarea en *Qué hacer hoy* (solo afiliados valiosos: Constructor o más, con equipo o volumen). Si el afiliado ya superó 100 VP en el Target Report del mes, queda "asegurado".

### Importación asistida
- Un aviso en todas las pantallas indica si los datos están vencidos o si hay reportes más nuevos en el equipo.
- En *Importar* (o sobre el aviso) puedes arrastrar el Target Report y el Distributor Performance: se reconocen por su contenido, se guardan en `data/uploads/` y se procesan en segundo plano con barra de progreso.
- Seguridad: si el Target Report es de un mes anterior al dataset actual se pide confirmación (“procesar de todos modos”), y se avisa si el Distributor Performance no llega al mes anterior del Target Report.

## De dónde sale cada cifra (mes en curso vs. meses cerrados)

- **Mes en curso (p. ej. diciembre)**: SOLO del Target Report. VP = `LP`, LP 3 Niveles = `Lvl3GLP`, OV = `OrgLP`, Inscritos Frontales = `FrontLineEnrolled`, Inscritos Totales = `TotalEnrolled`, Piernas = columnas `*Legs`. El Target solo lista a los afiliados "cercanos" (no a toda la red).
- **Meses cerrados (12)**: Distributor Performance (historial VP/LP3/OV, rango pagado, HighRank, enrolador, fechas de logro de rango). El último mes cerrado es el anterior al del Target.
- **Afiliados fuera del Target**: sus VP/LP3/OV son del último mes cerrado (se marca con el mes) y no tienen inscritos/piernas ni pronóstico.
- **Avances nuevos de rango**: Diamante+ por la fecha oficial "When Rank Achieved"; Constructor/Constructor Élite solo si el rango pagado supera la base (primeros 3 meses de la ventana) y no supera su HighRank. Una recalificación no cuenta.
- **Avances esperados (3 meses)**: suma de P(3 meses) solo de los afiliados del Target (requisitos verificables).

## Inicio de sesión con Google (fase 1)

El login es opcional en local y obligatorio cuando se define `GOOGLE_CLIENT_ID`.

1. En Google Cloud Console → *APIs y servicios → Credenciales* crea un **ID de cliente OAuth** tipo "Aplicación web".
   En *Orígenes autorizados de JavaScript* agrega `http://localhost:8765` (y luego la URL de Vercel).
2. Arranca el servidor con las variables (PowerShell):
   ```powershell
   $env:GOOGLE_CLIENT_ID="xxxx.apps.googleusercontent.com"; $env:ADMIN_EMAILS="tucorreo@gmail.com"; python server.py
   ```
3. Entra con tu cuenta; en **Accesos** (solo administradores) agregas los correos de Gmail que pueden entrar y su rol
   (lector: solo ve; administrador: importa reportes y gestiona usuarios).

Seguridad implementada: verificación del token de Google (RS256) sin dependencias, cookie de sesión `HttpOnly` + `SameSite=Lax`
firmada con HMAC (8 h), la lista se revisa en cada petición (quitar a alguien corta el acceso al instante), protección de origen en
los POST, límite de 10 intentos por minuto, cabeceras (CSP, X-Frame-Options, nosniff), auditoría en `data/audit.log` y
**ya no se sirven por HTTP** `server.py`, `config/`, `import/`, `data/uploads/` ni `data/*.json` salvo el dataset (que exige sesión).
Variables: `FOURLIFE_SESSION_SECRET` (secreto propio), `FOURLIFE_SECURE_COOKIE=1` (con HTTPS), `FOURLIFE_AUTH=off` (solo desarrollo).

## Base de datos y subida de reportes (fase 2)

Con la variable `MONGODB_URI` (cadena de conexión de MongoDB Atlas, plan gratis M0) la app guarda en la base: usuarios, auditoría,
el dataset procesado (comprimido y troceado), los snapshots y los reportes subidos. Sin esa variable todo sigue en archivos locales.
Los reportes se suben **por partes de 3,5 MB** para esquivar el límite de cuerpo de las funciones serverless; al procesarse se borran de la base.
En Vercel hay que definir además `FOURLIFE_SESSION_SECRET` (texto largo aleatorio). Los datos temporales van a `/tmp/4life`.
La página **Accesos** muestra también el registro de auditoría.

---

## 🌎 Varios países

La app maneja un país a la vez, con selector arriba a la derecha. **Cada país tiene sus propios reportes (Target y Distributor Performance), dataset, pronósticos y snapshots**: cargar uno no toca a los demás. Colombia conserva los datos y rutas originales.

* **Países incluidos** (`config/countries.json`): Colombia (COP) y, en USD, Venezuela, Brasil y **Centroamérica** (`CA`: Guatemala, Honduras, El Salvador, Nicaragua, Costa Rica, Panamá y Belice juntos, con un solo mapa, dataset y reportes). Los requisitos de rango son los del plan Colombia.
* **Crear otro país:** *Accesos → Países → Crear país* (código ISO de 2 letras, nombre y moneda). Sin mapa funciona igual; solo no se dibuja el mapa por departamento.
* **Importar:** elige el país en el selector y sube/procesa sus dos reportes en *Importar Datos* (API: `?country=XX`). Con login activo, la subida en carpeta local usa `import/<PAÍS>/` para países distintos de Colombia.
* **Accesos por país:** en *Accesos* cada usuario puede tener "Todos" o una lista de países. Los administradores ven todo.
* **Mapas:** `data/geo/<país>.json` (generados con `python tools/build_geo.py <carpeta con los *Low.json de @amcharts/amcharts4-geodata>`). Fronteras: amCharts geodata / Natural Earth (licencia en `data/geo/LICENSE-amcharts.md`; se conserva la atribución en el mapa). Para el departamento, el nombre del Target (`BillState`) se compara con el nombre del estado/departamento (o sus alias).
* El **Builder Bonus** (montos en COP) solo se calcula para Colombia.
* En MongoDB: Colombia usa las claves de siempre; los demás usan el prefijo `XX:` (`meta`, `snapshots`, `uploads`) y la colección `countries` para los países creados en la app.

### 🔐 Permisos por país (ver / editar)
En **Accesos** cada correo puede tener, país por país, **Sin acceso**, **Solo ver** o **Editar** (o "Todos los países: solo ver / ver y editar").
- *Solo ver*: consulta dashboard, predicciones y reportes de ese país; no puede importar ni procesar.
- *Editar*: además puede cargar el Target y el Performance y procesar **solo en ese país**.
- Administrar usuarios, países, correo y contactos sigue siendo solo para administradores.
Los usuarios creados antes de esta versión conservan su acceso de lectura y no tienen permiso de edición.

### 🚀 Camino de rangos
El detalle de cada afiliado muestra los próximos 3 rangos con su probabilidad a 1/3/6 meses, tiempo estimado, dificultad, requisitos cumplidos y el principal obstáculo (la probabilidad baja en cada rango porque exige cumplir los anteriores). Los PDF de afiliado y de líder incluyen el desglose completo por rango.

## 📦 Procesar en local y subir el dataset a la nube
Los reportes grandes pueden pasar el límite de tiempo/memoria de Vercel. Alternativa sin procesar en la nube:
1. En tu computador: `python server.py`, elige el país, sube los dos reportes y procesa. Al terminar crea `exports/dataset_<PAÍS>_<AAAA-MM-DD>.json` (país y día de la carga; p. ej. `dataset_CA_2026-12-21.json`) y muestra un enlace para descargarlo (`/api/dataset/export?country=XX`).
2. En la app de la nube: elige el mismo país en *Importar Datos* y arrastra ese archivo (`.json` o `.json.gz`). Se instala tal cual, sin procesar. Si el país del nombre no coincide con el país activo, la app lo rechaza.

## ⚡ Importación directa en la nube (Vercel)
Al soltar los reportes en *Importar Datos* en la nube, el navegador hace el trabajo pesado y Vercel solo calcula:
1. `js/csvworker.js` lee el CSV en segundo plano (PapaParse), quita metadatos y filas sin ID, deja solo las columnas necesarias y comprime con gzip.
2. Se envía a `POST /api/import/direct` en **una sola petición** si pesa menos de 3,5 MB; si no, en lotes de máx. 40.000 filas (`upload_id`, `batch_index`, `total_batches`) que el servidor une antes de calcular.
3. El servidor aplica los **coeficientes ya entrenados** (inferencia). El dataset resultante se descarga por partes si pasa de 4 MB, porque Vercel tampoco responde más de 4,5 MB.

**Reentrenar los modelos** es opcional. Tres formas: procesar un Performance nuevo en local (siempre entrena), subir a la nube el `dataset_<PAÍS>_<fecha>.json` generado en local (lleva sus coeficientes) o el botón *🧠 Reentrenar modelos*. En la nube se guardan en MongoDB (colección `models`); si no hay, se usa `config/trained_models.json`.
Si el navegador no soporta esta vía, la app usa automáticamente la subida de archivos anterior. El flujo local (carpeta `import/` o arrastrar) no cambia.

Pruebas: `pip install -r requirements.txt mongomock` y `python -m unittest test_engine` (las de importación directa requieren Node).

**Hora:** todo el proyecto usa la hora de Colombia (America/Bogota): `clock.py` en el servidor y `bogNow()`/`bogToday()` en `js/countries.js`.

## ✅ Validación, seguimiento y cambios entre cargas

* **Validación previa** (`changes.review`): antes de procesar se compara el Target Report con la carga anterior (mes, personas, VP total). Si algo no cuadra (archivo viejo, incompleto, de otro país o con números mal leídos), no se toca nada hasta que alguien pulse *Procesar de todos modos*.
* **Qué cambió** (`changes.diff`): el Dashboard muestra quién subió de rango, quedó cerca de su meta, llegó a 100 VP, dejó de estar activo o es nuevo. Viaja dentro del dataset (`changes`).
* **Seguimiento compartido** (`followups.py`, `/api/followups`): lo que se marca en *Qué hacer hoy* lo ve todo el equipo con acceso al país. En MongoDB, colección `followups`; en local, `data/followups.json`.
* **Reportes PDF** (`js/reports.js`): el contenido fluye y se adapta a Carta o A4, sin alturas fijas.
* **Banderas**: `img/flags/` (country-flag-icons, licencia MIT).
* **Pines de rango**: `img/ranks/<id>.webp` (192 px). Para cambiar uno, reemplaza el archivo con el mismo nombre.
