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
| `votacion/{voteId}/votes/{userId}` | Un voto por cuenta en cada votación. El ID del documento y el campo `usuarioId` contienen el UID de Firebase Auth. `jugadorId` apunta a `players/{playerId}` y `createdAt` guarda la hora del servidor. Los votos históricos identificados por dispositivo siguen contando en el ranking. |
| `profiles/{userId}` | Perfil del usuario; el ID del documento es el UID de Firebase Auth. |
| `matchComments/{matchId}/messages/{messageId}` | Comentario dentro del partido indicado por `matchId`; `userId` apunta al UID de Auth. |
| `newsComments/{newsId}/messages/{messageId}` | Comentario dentro de la noticia indicada por `newsId`; `userId` apunta al UID de Auth. |
| `teamFavorites/{teamId}/votes/{userId}` | Favorito de un usuario para un equipo. El documento padre también guarda el contador. |

## Perfiles y corresponsales

`profiles/{userId}` puede tener `role: "usuario"`, `role: "corresponsal"` o `role: "admin"`. Los perfiles sin rol se tratan como usuarios normales. El UID es el mismo de Firebase Authentication y aparece en **Más → Mi perfil**.

Un administrador habilita a los corresponsales desde **Más → Corresponsales**. La persona primero inicia sesión y guarda su nombre en **Mi perfil**. Ambas cuentas pueden entrar a **Más → Partidos y goles**, elegir división y tocar **Nueva fecha**. El número siguiente viene sugerido. El día es opcional y cada cruce se elige de los equipos de la división. **Agregar otro partido** permite publicar varios juntos. Para completar una fecha existente, elegila del desplegable y tocá **Agregar partido**. Cada partido pendiente tiene la opción **Cambiar día**.

Para publicar un resultado, tocá el partido, ingresá el marcador y elegí un jugador por gol. Para un autogol, marcá esa opción y elegí al jugador rival. El gol cuenta para el cuadro beneficiado y se excluye del ranking personal. Un 0–0 se carga ingresando dos ceros. El marcador y los eventos se guardan juntos, con el autor y la hora. Si otra persona guardó el mismo partido mientras estaba abierto, **Ver la última carga** abre el marcador actualizado para revisarlo. Los partidos nuevos y los resultados aparecen en la lista de carga de los demás corresponsales conectados.

Los usuarios con sesión pueden comentar partidos y noticias. Cada comentario se guarda en la subcolección `messages` del elemento correspondiente y muestra el nombre del perfil; las reglas de Firestore deben permitir la lectura y autorizar la creación solo al UID autenticado.

Los partidos sin goles cargados deben conservar ausentes `golesLocal` y `golesVisitante` y `resultadoCargado: false`; así no cuentan como 0–0 en la tabla. El importador actual respeta los marcadores vacíos del CSV.

## Ejemplo sencillo

Si `players/juan-perez` contiene `teamId: "sancarlos"`, ese texto apunta a `teams/sancarlos`. Para mostrar el nombre del club, se consulta ese documento y se lee su campo `name`. Si el equipo cambia de nombre, se actualiza un solo documento.

`localId`, `visitanteId` y `jugadorId` funcionan de la misma manera: guardan IDs, no copias de los documentos. Firestore no hace el JOIN automáticamente; la app pide los documentos relacionados.

## Seguridad

Las comprobaciones de la interfaz no alcanzan para proteger votos, comentarios ni resultados: las reglas de Firestore deben exigir sesión y validar el rol en el servidor. No hay un archivo de reglas en este repositorio, así que hay que revisar las reglas publicadas en Firebase Console antes de permitir escrituras a usuarios. Ver `FIRESTORE_ACCESS_NOTES.md` para el flujo de configuración y el bloque de reglas que hay que integrar.
