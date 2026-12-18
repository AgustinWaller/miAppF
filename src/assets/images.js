// Local image helpers for club logos and player photos (escudos locales)
// Escudos sobre fondo blanco, indexados por el identificador del club.

const defaultClub = require('./placeholders/club.png');
const defaultPlayer = require('./placeholders/player.png');

export const clubLogos = {
  elparque: require("./club-badges/elparque.png"),
  sancarlos: require('./club-badges/sancarlos.png'),
  juventud: require('./club-badges/juventud.png'),
  horqueta: require('./club-badges/horqueta.png'),
  elgeneral: require('./club-badges/elgeneral.png'),
  artesano: require('./club-badges/artesano.png'),
  maracana: require('./club-badges/maracana.png'),
  barriosur: require('./club-badges/barriosur.png'),
  progreso: require('./club-badges/progreso.png'),
  sanpedro: require('./club-badges/sanpedro.png'),
  central: require('./club-badges/central.png'),
  huracan: require('./club-badges/huracan.png'),
  semillero: require('./club-badges/semillero.png'),
  sarandi: require('./club-badges/sarandi.png'),
  nacional: require('./club-badges/nacional.png'),
  penarol: require('./club-badges/penarol.png'),
  "peñarol": require('./club-badges/penarol.png'),
};

export const playerPhotos = {
  // Agrega aquí las fotos locales de jugadores.
  // El key debe ser el player_id de players.csv, y el require apunta al archivo en ./players/.
  // Ejemplo:
  // penarol_lopez: require('./players/penarol_lopez.png'),
  sancarlos_laclau: require('./players/sancarlos_laclau.jpg'),
};

// Devuelve el escudo local o null si no existe (para permitir otros fallbacks)
export const getClubLogo = (clubId) => clubLogos[clubId] || null;
export const getPlayerPhoto = (playerId) => playerPhotos[playerId] || defaultPlayer;
