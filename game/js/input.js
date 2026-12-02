// input.js — keyboard and mouse state, read fresh at the top of every
// fixed update so a press answers in the same frame it lands.

const KEYMAP = {
  up: ['ArrowUp', 'KeyW'],
  down: ['ArrowDown', 'KeyS'],
  left: ['ArrowLeft', 'KeyA'],
  right: ['ArrowRight', 'KeyD'],
  handbrake: ['Space'],
  pause: ['KeyP', 'Escape'],
  confirm: ['Enter'],
  restart: ['KeyR'],
  mute: ['KeyM'],
};

export class Input {
  constructor(canvas) {
    this.canvas = canvas;
    this.down = new Set();
    this.pressedEdges = new Set();
    this.mouse = { x: 0, y: 0, clicked: false, isDown: false };
    this.anyGesture = false;

    addEventListener('keydown', (e) => {
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
      if (!e.repeat) this.pressedEdges.add(e.code);
      this.down.add(e.code);
      this.anyGesture = true;
    });
    addEventListener('keyup', (e) => this.down.delete(e.code));
    addEventListener('blur', () => this.down.clear());

    canvas.addEventListener('mousemove', (e) => {
      const p = this.toLogical(e);
      this.mouse.x = p.x;
      this.mouse.y = p.y;
    });
    canvas.addEventListener('mousedown', (e) => {
      const p = this.toLogical(e);
      this.mouse.x = p.x;
      this.mouse.y = p.y;
      this.mouse.isDown = true;
      this.mouse.clicked = true;
      this.anyGesture = true;
    });
    addEventListener('mouseup', () => {
      this.mouse.isDown = false;
    });
  }

  /** Convert a mouse event to the game's 1280x800 logical coordinates. */
  toLogical(e) {
    const r = this.canvas.getBoundingClientRect();
    return {
      x: ((e.clientX - r.left) / r.width) * 1280,
      y: ((e.clientY - r.top) / r.height) * 800,
    };
  }

  held(action) {
    return KEYMAP[action].some((code) => this.down.has(code));
  }

  /** True only on the frame the key went down. */
  tapped(action) {
    return KEYMAP[action].some((code) => this.pressedEdges.has(code));
  }

  /** The player car's control snapshot for one physics step. */
  playerControls() {
    return {
      throttle: this.held('up'),
      brake: this.held('down'),
      steer: (this.held('left') ? -1 : 0) + (this.held('right') ? 1 : 0),
      handbrake: this.held('handbrake'),
    };
  }

  /** Call once per rendered frame, after updates consumed the edges. */
  endFrame() {
    this.pressedEdges.clear();
    this.mouse.clicked = false;
  }
}
