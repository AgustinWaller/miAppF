# Habilitar la carga segura de resultados

La interfaz de la app ya muestra la carga solo a perfiles con rol `admin` o `corresponsal`. Eso mejora la experiencia, pero la protección real tiene que estar en las reglas publicadas de Firestore.

## Preparar al primer administrador

1. Iniciá sesión en la app con tu cuenta y guardá tu nombre desde **Más → Mi perfil**.
2. En esa pantalla copiá el **ID de usuario** (UID).
3. En Firebase Console abrí Firestore Database y buscá o creá `profiles/{UID}`.
4. Agregá el campo `role` con tipo **string** y valor `admin`.
5. Publicá reglas que incluyan los controles de abajo, integrándolos con las reglas que ya existen.
6. Cerrá y volvé a abrir la app. Desde **Más → Corresponsales** vas a poder habilitar perfiles existentes.

Cada corresponsal primero debe iniciar sesión, guardar su nombre en **Mi perfil**, y después vos lo habilitás desde esa lista. No compartas tu usuario administrador.

## Reglas que hay que integrar

No reemplaces todas las reglas actuales con este ejemplo: este repositorio no contiene las reglas que ya están publicadas y la app usa otras colecciones para partidos, votos, comentarios, favoritos y perfiles. Integrá las funciones y condiciones dentro del bloque existente de `service cloud.firestore`, conservando las lecturas necesarias. Si las reglas actuales permiten escrituras generales (`allow write: if true`, por ejemplo), quitá esa excepción para que no anule estas restricciones.

Agregá funciones auxiliares dentro de `match /databases/{database}/documents`:

```text
function signedIn() {
  return request.auth != null;
}

function isAdmin() {
  return signedIn()
    && exists(/databases/$(database)/documents/profiles/$(request.auth.uid))
    && get(/databases/$(database)/documents/profiles/$(request.auth.uid)).data.role == "admin";
}

function canEditResults() {
  return signedIn()
    && exists(/databases/$(database)/documents/profiles/$(request.auth.uid))
    && get(/databases/$(database)/documents/profiles/$(request.auth.uid)).data.role in ["admin", "corresponsal"];
}
```

En el bloque existente `match /matches/{matchId}`, conservá la lectura del calendario y agregá los siguientes permisos para programar, cambiar el día y cargar el resultado. La app consulta cada ID antes de crear el partido para evitar duplicados.

```text
function validDay(data) {
  return data.dateIso is string
    && (data.dateIso == "" || data.dateIso.matches("[0-9]{4}-[0-9]{2}-[0-9]{2}"))
    && data.scheduledBy == request.auth.uid
    && data.scheduledAt == request.time;
}

allow get: if canEditResults();
allow create: if canEditResults()
  && request.resource.data.keys().hasOnly([
    "divisionId", "fechaNumero", "dateIso", "localId", "visitanteId",
    "eventos", "resultadoCargado", "scheduledBy", "scheduledAt"
  ])
  && request.resource.data.divisionId in ["A", "B"]
  && request.resource.data.fechaNumero is int && request.resource.data.fechaNumero > 0
  && request.resource.data.localId is string && request.resource.data.localId.size() > 0
  && request.resource.data.visitanteId is string && request.resource.data.visitanteId.size() > 0
  && request.resource.data.localId != request.resource.data.visitanteId
  && request.resource.data.resultadoCargado == false && request.resource.data.eventos == []
  && validDay(request.resource.data);

allow update: if canEditResults()
  && resource.data.get("resultadoCargado",
       resource.data.get("golesLocal", resource.data.get("gl", null)) != null
       && resource.data.get("golesVisitante", resource.data.get("gv", null)) != null) == false
  && request.resource.data.diff(resource.data).affectedKeys().hasOnly(["dateIso", "scheduledAt", "scheduledBy"])
  && validDay(request.resource.data);

allow update: if canEditResults()
  && request.resource.data.diff(resource.data).affectedKeys().hasOnly([
    "golesLocal", "golesVisitante", "resultadoCargado",
    "eventos", "resultUpdatedAt", "resultUpdatedBy", "resultUpdatedByName"
  ])
  && request.resource.data.golesLocal is int
  && request.resource.data.golesVisitante is int
  && request.resource.data.golesLocal >= 0
  && request.resource.data.golesLocal <= 50
  && request.resource.data.golesVisitante >= 0
  && request.resource.data.golesVisitante <= 50
  && request.resource.data.resultadoCargado == true
  && request.resource.data.eventos is list
  && request.resource.data.eventos.size() <= 120
  && request.resource.data.resultUpdatedBy == request.auth.uid
  && request.resource.data.resultUpdatedAt == request.time;
```

La app exige un evento `tipo: "gol"` por cada gol del marcador. En goles normales, el jugador pertenece al equipo al que se acredita; en eventos `autogol: true`, pertenece al equipo rival. Los indicadores `golLocal` y `golVisitante` siempre identifican al equipo que recibe el gol en el marcador. La validación de planteles corre en la app; para impedir escrituras directas inconsistentes también hay que validarla en una Cloud Function.

Los comentarios se leen en vivo desde `matchComments/{matchId}/messages` y `newsComments/{newsId}/messages`. Integrá una regla como la siguiente para ambas rutas. Conservá cualquier regla de moderación existente; las reglas de Firestore se combinan con OR, por lo que una regla general de escritura puede anular estas restricciones:

```text
match /{commentCollection}/{targetId}/messages/{messageId} {
  allow read: if commentCollection in ["matchComments", "newsComments"];
  allow create: if commentCollection in ["matchComments", "newsComments"]
    && request.auth != null
    && request.resource.data.userId == request.auth.uid
    && request.resource.data.body is string
    && request.resource.data.body.size() > 0
    && request.resource.data.body.size() <= 500;
  allow update: if false;
  allow delete: if isAdmin();
}
```

En el `match /profiles/{userId}` existente, un perfil puede editar su nombre, foto y correo, pero solo un administrador puede leer la lista completa o cambiar roles:

```text
allow get: if signedIn() && (request.auth.uid == userId || isAdmin());
allow list: if isAdmin();

allow create: if isAdmin()
  || (signedIn() && request.auth.uid == userId
      && !request.resource.data.keys().hasAny(["role"]));

allow update: if isAdmin()
  || (signedIn() && request.auth.uid == userId
      && request.resource.data.diff(resource.data).affectedKeys().hasOnly([
        "displayName", "photoUrl", "email", "updatedAt"
      ]));
```

Si tu perfil administrador ya existe, añadí `role: "admin"` desde Firebase Console antes de habilitar cambios de roles. Si el documento no existe, crealo allí con tu UID, correo, nombre y ese rol. El permiso para leer perfiles ajenos y asignar roles queda reservado al administrador.

## Limitación de asignación por cancha

Los partidos actuales no guardan un campo de cancha ni una asignación de corresponsal. Por eso, hoy cada perfil corresponsal puede editar marcadores de ambas divisiones y todas las fechas. La pantalla permite filtrar por división y fecha, pero la regla de seguridad no puede limitarlo a una cancha. Para restringir cada corresponsal a su cancha, primero hay que agregar `canchaId` a los partidos y guardar en cada perfil las canchas asignadas; luego se valida esa relación en las reglas.

Las reglas publicadas se administran en Firebase Console. Integrá estos permisos con las reglas de las demás secciones de la app.

## Votación de mejor jugador

En Firestore Database → Reglas, integrá este bloque dentro de `match /databases/{database}/documents`. Si ya existe un bloque para esta ruta, revisá sus condiciones junto con las que figuran acá. Conservá las condiciones de elegibilidad o cierre adicionales que use tu liga. Las reglas de Firestore que coinciden con la misma ruta se combinan con OR.

```text
match /votacion/{pollId}/votes/{uid} {
  function validPlayerVote() {
    let vote = request.resource.data;
    let poll = get(/databases/$(database)/documents/votacion/$(pollId)).data;
    let player = get(/databases/$(database)/documents/players/$(vote.jugadorId)).data;
    return poll.abierto == true
      && player.get("divisionId", player.get("divisionalId", player.get("division", "A"))) == poll.divisionId
      && vote.keys().hasOnly(["jugadorId", "usuarioId", "createdAt"])
      && vote.usuarioId == uid && vote.createdAt == request.time;
  }

  allow read: if request.auth != null;
  allow create: if request.auth != null && request.auth.uid == uid
    && request.resource.data.jugadorId is string && validPlayerVote();
}
```

El ranking lee los votos de la subcolección. La transacción lee el documento de la votación y el del voto propio. La política de lectura de `/votacion/{pollId}` debe permitir a las cuentas de la app consultar la división y leer ese documento. El voto nuevo se crea una sola vez por cuenta. Verificá que las reglas existentes reserven cualquier corrección de votos a los responsables de la liga.
