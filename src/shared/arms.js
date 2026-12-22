// What the launcher can fire. The physics and the display read the same table. R: blast radius in metres, v: speed in m/s.
export const ROUNDS = [
  { id: 'he', name: 'Grenade', note: 'Goes off on impact', R: 5.2, v: 82, load: 0.62 },
  { id: 'bunker', name: 'Bunker buster', note: 'Punches in, then blows up inside', R: 8.6, v: 74, load: 1.7 },
  { id: 'cluster', name: 'Cluster', note: 'Splits into eight more', R: 3.6, v: 76, load: 1.4 },
  { id: 'charge', name: 'Charges', note: 'Stick them anywhere, then press G', R: 6.4, v: 46, load: 0.26, max: 16 },
];
export const BOMBLET = 4, BOMB = 5, STUCK = 10, STRIKE_WAIT = 18; // other things that fly; STUCK is added to a charge that has landed
