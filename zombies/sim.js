// The rules. Runs on player 1's phone only. Both players start at (0, 0) looking down -Z, then walk freely.
export const HEARTS = 10;
export const TYPES = {
  walker: { hp: 3, speed: .42, size: 1, reach: 1.15 },
  runner: { hp: 2, speed: .95, size: .9, reach: 1.1 },
  brute: { hp: 24, speed: .27, size: 1.3, reach: 1.45 },
};
// arc: how far to each side of where a player faces zombies may appear, in degrees. alive: most at once. gap: seconds between them.
export const WAVES = [
  { arc: 65, alive: 3, gap: 2, order: 'wwwwwwww' },
  { arc: 120, alive: 4, gap: 1.7, order: 'wwrwrwwrwrrw' },
  { arc: 180, alive: 5, gap: 1.4, order: 'wrwwrrwbrwwrrw' },
];
const LETTER = { w: 'walker', r: 'runner', b: 'brute' };
const RISE = 1.5, DIE = 1.3, BITE_EVERY = 1.8, BITE_WINDUP = .9;
const rad = Math.PI / 180;

export class Sim {
  constructor(players) {
    this.players = players;
    this.score = [{ k: 0, h: 0 }, { k: 0, h: 0 }];
    this.nextId = 1;
    this.pos = [{ x: 0, z: 0, yaw: 0 }, { x: 0, z: 0, yaw: 0 }];
    this.start(0);
    this.lineUp();
  }
  start(wave) {
    this.wave = wave;
    this.hearts = HEARTS;
    this.zombies = [];
    // Alone, a player meets about 60% of the wave. The brute always comes.
    const order = [...WAVES[wave].order];
    this.queue = (this.players > 1 ? order : order.filter((c, i) => c === 'b' || i % 5 < 3)).map(c => LETTER[c]);
    this.spawnIn = 0;
  }
  // Both players go to the start spot and point their phones the same way
  lineUp() {
    this.ready = [false, false];
    this.go('aim');
  }
  // Play the same wave again after losing
  retry() { this.start(this.wave); this.lineUp(); }
  move(player, x, z, yaw) { if ([x, z, yaw].every(Number.isFinite)) this.pos[player] = { x, z, yaw }; }
  nearest(z) {
    const [a, b] = this.pos;
    return this.players > 1 && Math.hypot(z.x - b.x, z.z - b.z) < Math.hypot(z.x - a.x, z.z - a.z) ? b : a;
  }
  setReady(player) {
    if (this.phase === 'aim') this.ready[player] = true;
  }
  get left() { return this.queue.length + this.zombies.filter(z => z.st !== 'die').length; }

  spawn() {
    // They come up around the players, taking turns, wherever in the house those two are now
    const { arc } = WAVES[this.wave], near = this.pos[this.players > 1 ? this.nextId % 2 : 0];
    let angle, tries = 0;
    do angle = near.yaw / rad + (Math.random() * 2 - 1) * arc;
    while (++tries < 20 && this.zombies.some(z => Math.abs(((angle - z.angle + 3780) % 360) - 180) < 28));
    // Rooms are small, so they climb out of the floor 3 to 4.6 m away
    const d = 3 + Math.random() * 1.6, type = this.queue.shift();
    this.zombies.push({
      id: this.nextId++, type, angle, seed: Math.floor(Math.random() * 1000),
      x: near.x + Math.sin(angle * rad) * d, z: near.z - Math.cos(angle * rad) * d,
      hp: TYPES[type].hp, st: 'rise', t: 0, slow: 0,
    });
  }

  step(dt) {
    this.time += dt;
    if (this.phase === 'aim') {
      if (this.ready[0] && (this.players < 2 || this.ready[1])) this.go('count');
    } else if (this.phase === 'count') {
      if (this.time > 3) this.go('play');
    } else if (this.phase === 'play') this.play(dt);
    else if (this.phase === 'clear' && this.time > 3) {
      if (this.wave + 1 < WAVES.length) { this.start(this.wave + 1); this.go('count'); }
      else this.go('win');
    }
  }
  go(phase) { this.phase = phase; this.time = 0; }

  play(dt) {
    const w = WAVES[this.wave], alive = this.zombies.filter(z => z.st !== 'die').length;
    this.spawnIn -= dt;
    if (this.queue.length && alive < w.alive && this.spawnIn <= 0) { this.spawn(); this.spawnIn = w.gap; }

    for (const z of this.zombies) {
      const T = TYPES[z.type], prey = this.nearest(z), dx = z.x - prey.x, dz = z.z - prey.z, d = Math.hypot(dx, dz);
      z.t += dt;
      z.slow = Math.max(0, z.slow - dt);
      if (z.st === 'rise' && z.t > RISE) { z.st = 'walk'; z.t = 0; }
      else if (z.st === 'walk') {
        if (d <= T.reach) { z.st = 'bite'; z.t = 0; }
        else {
          const step = T.speed * (z.slow ? .25 : 1) * dt / d;
          z.x -= dx * step;
          z.z -= dz * step;
        }
      } else if (z.st === 'bite') {
        if (d > T.reach + .15) { z.st = 'walk'; z.t = 0; }
        else if (z.t >= BITE_WINDUP) {
          z.t -= BITE_EVERY;
          this.hearts -= z.type === 'brute' ? 2 : 1;
          if (this.hearts <= 0) { this.hearts = 0; return this.go('lose'); }
        }
      }
    }
    this.zombies = this.zombies.filter(z => z.st !== 'die' || z.t < DIE);
    if (!this.queue.length && !this.zombies.length) this.go('clear');
  }

  hit(player, id, head) {
    const z = this.zombies.find(o => o.id === id);
    if (this.phase !== 'play' || !z || z.st === 'die') return;
    z.hp -= head ? 3 : 1;
    if (z.type !== 'brute') {
      const prey = this.nearest(z), dx = z.x - prey.x, dz = z.z - prey.z, push = .12 / Math.max(.1, Math.hypot(dx, dz));
      z.x += dx * push;
      z.z += dz * push;
      z.slow = .3;
    }
    if (z.hp <= 0) {
      z.st = 'die';
      z.t = 0;
      this.score[player].k++;
      if (head) this.score[player].h++;
    }
  }

  snapshot() {
    return {
      players: this.players, phase: this.phase, time: this.time, wave: this.wave, hearts: this.hearts,
      left: this.left, ready: this.ready, score: this.score, pos: this.pos,
      zombies: this.zombies.map(({ id, type, seed, x, z, hp, st, t }) => ({ id, type, seed, x, z, hp, st, t })),
    };
  }
}
