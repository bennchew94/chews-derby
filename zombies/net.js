// Two phones, one direct connection. Player 1's phone runs the game and is the only authority.
const PREFIX = 'chewzombies-';
const LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
const SILENCE = 5000;

export class Net {
  // on: {code(code), up(), down(), message(m), fail(text)}
  constructor(on) {
    this.on = on;
    this.conn = null;
    this.closed = false;
    this.heard = 0;
    this.beat = setInterval(() => {
      if (!this.conn) return;
      this.send({ t: 'beat' });
      if (Date.now() - this.heard > SILENCE) this.drop(this.conn);
    }, 1000);
  }
  get connected() { return !!this.conn; }

  host() {
    const code = Array.from({ length: 4 }, () => LETTERS[Math.floor(Math.random() * LETTERS.length)]).join('');
    this.isHost = true;
    this.open(PREFIX + code, () => this.on.code(code));
    this.peer.on('connection', c => {
      // The newest phone with the code wins, so player 2 can reload and come back.
      c.on('open', () => { this.conn?.close(); this.use(c); });
    });
  }
  join(code) {
    this.code = code;
    this.open(undefined, () => this.dial());
  }

  open(id, ready) {
    const peer = this.peer = new window.Peer(id);
    let opened = false;
    peer.on('open', () => { if (!opened) { opened = true; ready(); } });
    peer.on('disconnected', () => { if (!this.closed && !peer.destroyed) setTimeout(() => !this.closed && !peer.destroyed && peer.reconnect(), 1500); });
    peer.on('error', e => {
      if (this.closed) return;
      if (e.type === 'unavailable-id' && !opened) { peer.destroy(); this.host(); }
      else if (e.type === 'peer-unavailable') {
        if (this.everUp) this.retry();
        else this.on.fail('No game with that code. Check it on player 1\'s phone.');
      } else if (!opened) this.on.fail('Could not reach the internet to link the phones. Check the Wi-Fi and try again.');
    });
  }
  dial() {
    if (this.closed) return;
    const c = this.peer.connect(PREFIX + this.code, { reliable: true });
    if (!c) return this.retry();
    c.on('open', () => { this.everUp = true; this.use(c); });
    setTimeout(() => {
      if (this.closed || c.open || this.conn) return;
      if (this.everUp) this.dial();
      else this.on.fail('The phones could not link. Put both on the same Wi-Fi and try again.');
    }, 12000);
  }
  retry() { clearTimeout(this.again); this.again = setTimeout(() => !this.conn && this.dial(), 2000); }

  use(c) {
    this.conn = c;
    this.heard = Date.now();
    c.on('data', m => {
      if (this.conn !== c || !m || typeof m !== 'object') return;
      this.heard = Date.now();
      if (m.t !== 'beat') this.on.message(m);
    });
    c.on('close', () => this.drop(c));
    this.on.up();
  }
  drop(c) {
    if (this.conn !== c) return;
    this.conn = null;
    c.close();
    if (this.closed) return;
    this.on.down();
    if (!this.isHost) this.retry();
  }
  send(m) { if (this.conn?.open) this.conn.send(m); }
  close() {
    this.closed = true;
    clearInterval(this.beat);
    clearTimeout(this.again);
    this.peer?.destroy();
    this.conn = null;
  }
}
