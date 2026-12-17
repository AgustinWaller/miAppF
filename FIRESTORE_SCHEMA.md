# Cómo se relacionan los datos en Firestore

Firestore no tiene tablas con claves foráneas automáticas. Cada documento tiene un ID; otros documentos guardan ese ID para señalar la relación. La app busca el documento relacionado cuando necesita mostrar sus datos.

## Colecciones actuales

| Ruta | Relación |
| --- | --- |
| `teams/{teamId}` | Un equipo. Su ID se usa como `teamId` en jugadores y noticias. |
| `players/{playerId}` | Un jugador. `teamId` apunta a `teams/{teamId}`. |
| `matches/{matchId}` | Un partido. `localId` y `visitanteId` apuntan a documentos de equipos. `golesLocal`, `golesVisitante` y `resultadoCargado` guardan el marcador; `eventos` contiene un evento `tipo: "gol"` por gol y banderas `golLocal`/`golVisitante` que indican a quién se acredita. En un gol normal el jugador pertenece al equipo acreditado; con `autogol: true`, pertenece al rival. Los autogoles cuentan para el marcador, pero no para la tabla individual de goleadores. Los campos de auditoría indican quién hizo la última carga. |
| `news/{newsId}` | Una noticia. `teamId` puede apuntar a un equipo; vacío significa noticia general. |
| `votacion/{voteId}` | Una votación, normalmente asociada a una división. |
| `votacion/{voteId}/votes/{userId}` | Un voto por cuenta en cada votación. El ID del documento y el campo `usuarioId` contienen el UID de Firebase Auth. `jugadorId` apunta a `players/{playerId}` y `createdAt` guarda la hora del servidor. Solo el votante puede leer ese documento. El ranking consulta `totals/{jugadorId}` y las reglas exigen incrementar su contador en la misma transacción. |
| `profiles/{userId}` | Perfil del usuario; el ID del documento es el UID de Firebase Auth. |
| `matchComments/{matchId}/messages/{messageId}` | Comentario dentro del partido indicado por `matchId`; `userId` apunta al UID de Auth. |
| `newsComments/{newsId}/messages/{messageId}` | Comentario dentro de la noticia indicada por `newsId`; `userId` apunta al UID de Auth. |
| `teamFavorites/{teamId}/votes/{userId}` | Favorito de un usuario para un equipo. El documento padre también guarda el contador. |

## Temporada y programación

`seasons/2027` contiene el año, los campeones anteriores (`previous.A`, `previous.B`, `previous.copa`), las cuatro series de la Copa, sus cruces, las clasificaciones confirmadas y una revisión para evitar sobrescribir cambios ajenos. Solo el administrador modifica las series, las llaves y los desempates. La Supercopa enfrenta a Juventud con San Carlos por sus títulos de 2026. Progreso queda como antecedente de la B. La Recopa toma los campeones de 2027.

**Más → Temporada 2027** muestra Supercopa, Copa Colonia, Apertura, Clausura, finales y Recopa. Los estados y cruces se calculan a partir de los partidos. Un cruce propuesto permanece fuera de `matches` hasta que se confirma con **Programar cruce**. Para las series, el administrador elige cuatro equipos por grupo y asigna a cada primero un segundo distinto de otra serie. Se propone una rueda de tres fechas por grupo. El orden de carga de los equipos determina esas tres fechas. Los cuartos siguen el orden de los primeros A, B, C y D. Las semifinales enfrentan a los ganadores de los cuartos 1 y 2, y de los cuartos 3 y 4.

Los campos `season`, `competition`, `stage` y `divisionId` separan las fases. Las copas usan `AB`. Los calendarios de la fase regular distinguen año, torneo, división y número de fecha. Los cruces derivados tienen un `slot` único. Se registra el día local en `dateIso`, la hora de Uruguay en `time` y la cancha en `venue`. Se pueden cambiar mientras el partido siga pendiente.

En **Partidos → Posiciones** se elige Anual, Apertura o Clausura. Solo suman los partidos finalizados de fase regular. La tabla se ordena por puntos, diferencia y goles a favor. Cuando hay igualdad de puntos que puede afectar los puestos de clasificación, el administrador confirma el orden oficial desde **Temporada**. Si se corrige un resultado, la clasificación guardada queda sujeta a revisión. Antes de cerrar manualmente una fase, verificá que esté completa.

Las semifinales de cada torneo conservan el empate y clasifican al equipo indicado en `advantage`. La final se juega en cancha neutral. El marcador incluye los goles del alargue. La tanda se almacena aparte en `penalties`. Los títulos del Apertura, Clausura y la Anual se cuentan por separado. La app resuelve los cruces de la definición y la eventual final extra en cada división.

Cada votación tiene un ID aleatorio. El calendario de la fecha guarda su referencia en `pollId`. Al quitar un partido se cancela esa votación, se quita del calendario y se excluye del ranking. Los votos quedan en el registro original y no se trasladan a una nueva votación. Guardan los `matchIds` y requieren que todos los partidos registrados de la jornada estén finalizados. No se abre ninguna automáticamente.

Para otra temporada, usá un documento nuevo con el año correspondiente, los campeones anteriores y mapas vacíos de `groups`, `crosses` y `seeds`, con `revision` en cero. Cambiá `YEAR` en `src/utils/season.js` para seleccionar el año en la app. Se conservan los documentos de años anteriores.

Las pruebas de formato se ejecutan con `node --test scripts/temporada.test.mjs`.

## Perfiles y corresponsales

`profiles/{userId}` puede tener `role: "usuario"`, `role: "corresponsal"` o `role: "admin"`. Los perfiles sin rol se tratan como usuarios normales. El UID es el mismo de Firebase Authentication y aparece en **Más → Mi perfil**.

Un administrador habilita a los corresponsales desde **Más → Corresponsales**. La persona primero inicia sesión y guarda su nombre en **Mi perfil**. El administrador elige un club por corresponsal. Cada corresponsal puede cargar y finalizar partidos de ese club. Solo el administrador puede corregir resultados finalizados, eliminar partidos y programar una **Nueva fecha** desde **Más → Partidos y goles**. El número siguiente viene sugerido. Elegí el torneo, el día, la hora, la cancha y los equipos de la división. **Agregar otro partido** permite publicar varios juntos. Para completar una fecha existente, elegila del desplegable y tocá **Agregar partido**. Cada partido pendiente tiene la opción **Cambiar programación**.

Para publicar un resultado, tocá el partido, ingresá el marcador y elegí un jugador por gol. Para un autogol, marcá esa opción y elegí al jugador rival. El gol cuenta para el cuadro beneficiado y se excluye del ranking personal. Un 0–0 se carga ingresando dos ceros. El marcador y los eventos se guardan juntos, con el autor y la hora. Si otra persona guardó el mismo partido mientras estaba abierto, **Ver la última carga** abre el marcador actualizado para revisarlo. Los partidos nuevos y los resultados aparecen en la lista de carga de los demás corresponsales conectados.

Los usuarios con correo verificado pueden comentar cada diez segundos, con un máximo de 500 caracteres. Se muestran los últimos cien comentarios. El servidor valida la hora con `commentLimits/{uid}`. Cada comentario se guarda en la subcolección `messages` del elemento correspondiente y muestra el nombre del perfil; las reglas de Firestore deben permitir la lectura y autorizar la creación solo al UID autenticado.

Los partidos sin goles cargados deben conservar ausentes `golesLocal` y `golesVisitante` y `resultadoCargado: false`; así no cuentan como 0–0 en la tabla. El importador actual respeta los marcadores vacíos del CSV.

## Ejemplo sencillo

Si `players/juan-perez` contiene `teamId: "sancarlos"`, ese texto apunta a `teams/sancarlos`. Para mostrar el nombre del club, se consulta ese documento y se lee su campo `name`. Si el equipo cambia de nombre, se actualiza un solo documento.

`localId`, `visitanteId` y `jugadorId` funcionan de la misma manera: guardan IDs, no copias de los documentos. Firestore no hace el JOIN automáticamente; la app pide los documentos relacionados.

## Seguridad

Las comprobaciones de la interfaz no alcanzan para proteger votos, comentarios ni resultados: las reglas de Firestore deben exigir sesión y validar el rol en el servidor. El archivo `firestore.rules` contiene los permisos de la app. Ver `FIRESTORE_ACCESS_NOTES.md` para el flujo de configuración y el bloque de reglas que hay que integrar.

## Operación de la liga

- Para probar sin guardar datos, usá **Probar demo sin cuenta** o **Más → Modo demostración**. La demo se reinicia al salir. El ejemplo de temporada completa se calcula aparte de la práctica de la fecha 7.
- Al ingresar, solicitá el enlace de verificación y abrilo desde tu correo. Luego tocá **Ya verifiqué mi correo**. Se actualiza el token de la sesión. La recuperación de contraseña se inicia desde el ingreso.
- La tarea de Windows **Liga Colonia - respaldo de Firebase** ejecuta `scripts/respaldo.ps1` los lunes a las 19 con la cuenta local. Las copias se guardan en `%LOCALAPPDATA%\LigaColonia\Respaldos` y se cifran con DPAPI para ese usuario. Incluyen los documentos de la liga, subcolecciones conocidas, archivos de Storage y datos básicos de Auth. Las contraseñas y los segundos factores quedan fuera. Son copias locales y requieren acceso al perfil de Windows original. Para verificar una copia, usá `scripts/verificar-respaldo.ps1` con su ruta. Antes de restaurar, validá las fechas y los tipos de Firestore en un proyecto de pruebas.
- Los documentos de pretemporada archivados están en `privateArchive/pretemporada2027/players` y `privateArchive/pretemporada2027/news`. Solo son accesibles con credenciales administrativas.
- La firma local de Android vive en `%LOCALAPPDATA%\LigaColonia\Firma`. Usá `scripts/android-release.ps1` para el paquete firmado. Conservá la clave de carga y su contraseña en una copia independiente y protegida antes de ir a Play.
- Para habilitar el autenticador, verificá primero el costo y la configuración de Identity Platform y TOTP. Una vez habilitados en el proyecto, compilá con `EXPO_PUBLIC_ENABLE_TOTP=true`. El administrador debe inscribirse en **Mi perfil** y comprobar el acceso desde sus dispositivos.
- Para App Check web, registrá primero el dominio publicado y la clave de sitio de reCAPTCHA Enterprise. Compilá con `EXPO_PUBLIC_APP_CHECK_SITE_KEY` y revisá las métricas antes de exigir tokens. Verificá por separado el proveedor de Android y las aplicaciones instaladas. Las alertas de facturación requieren acceso a la cuenta de Google Cloud correspondiente.
- Para las pruebas de permisos usá exclusivamente el emulador de Firestore con el proyecto `demo-final`, puerto local 18531, reglas del repositorio y Java en inglés. `node scripts/seed-emulator.cjs` reinicia ese emulador. Luego ejecutá `node scripts/liga-emulator.cjs`.
