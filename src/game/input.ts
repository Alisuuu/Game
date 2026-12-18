import { InputFrame, InputState } from './types';

interface DirHistoryEntry {
  dir: number; // numpad relative to facing
  frame: number;
}

export const EMPTY_INPUT: InputState = {
  left: false,
  right: false,
  up: false,
  down: false,
  lp: false,
  lk: false,
  hp: false,
  hk: false,
  roll: false,
  cd: false,
  max: false,
  sp1: false,
  sp2: false,
  sp3: false,
  dm1: false,
  dm2: false,
  neo: false,
};

const DIR_ARROWS: Record<number, string> = {
  1: '↙',
  2: '↓',
  3: '↘',
  4: '←',
  6: '→',
  7: '↖',
  8: '↑',
  9: '↗',
};

export class PlayerInputBuffer {
  private prev: InputState = { ...EMPTY_INPUT };
  private history: DirHistoryEntry[] = [];
  private displayTape: string[] = [];
  private lastTapRightFrame = -100;
  private lastTapLeftFrame = -100;
  private lastDir = 5;
  private lastDownFrame = -100;
  private holdUpFrames = 0;

  public dashForwardTriggered = false;
  public dashBackTriggered = false;
  public superJumpReady = false;
  public isHop = false;

  public reset() {
    this.prev = { ...EMPTY_INPUT };
    this.history = [];
    this.displayTape = [];
    this.lastTapRightFrame = -100;
    this.lastTapLeftFrame = -100;
    this.lastDir = 5;
    this.lastDownFrame = -100;
    this.holdUpFrames = 0;
    this.dashForwardTriggered = false;
    this.dashBackTriggered = false;
    this.superJumpReady = false;
    this.isHop = false;
  }

  public getDisplayTape(): string[] {
    return this.displayTape;
  }

  public update(curr: InputState, facing: 1 | -1, frame: number): InputFrame {
    const pressed = {
      lp: curr.lp && !this.prev.lp,
      lk: curr.lk && !this.prev.lk,
      hp: curr.hp && !this.prev.hp,
      hk: curr.hk && !this.prev.hk,
      roll: curr.roll && !this.prev.roll,
      cd: curr.cd && !this.prev.cd,
      max: curr.max && !this.prev.max,
      up: curr.up && !this.prev.up,
      down: curr.down && !this.prev.down,
      left: curr.left && !this.prev.left,
      right: curr.right && !this.prev.right,
      sp1: !!curr.sp1 && !this.prev.sp1,
      sp2: !!curr.sp2 && !this.prev.sp2,
      sp3: !!curr.sp3 && !this.prev.sp3,
      dm1: !!curr.dm1 && !this.prev.dm1,
      dm2: !!curr.dm2 && !this.prev.dm2,
      neo: !!curr.neo && !this.prev.neo,
    };

    const rawX = (curr.right ? 1 : 0) - (curr.left ? 1 : 0);
    const relX = rawX * facing;
    const rawY = (curr.up ? 1 : 0) - (curr.down ? 1 : 0);

    const rawDir = (rawY + 1) * 3 + (rawX + 2);
    const dir = (rawY + 1) * 3 + (relX + 2);

    // Double-tap dash detection (relative to facing)
    this.dashForwardTriggered = false;
    this.dashBackTriggered = false;

    const fwdPressed = facing === 1 ? pressed.right : pressed.left;
    const backPressed = facing === 1 ? pressed.left : pressed.right;

    if (fwdPressed) {
      if (frame - this.lastTapRightFrame <= 14) {
        this.dashForwardTriggered = true;
      }
      this.lastTapRightFrame = frame;
    }
    if (backPressed) {
      if (frame - this.lastTapLeftFrame <= 14) {
        this.dashBackTriggered = true;
      }
      this.lastTapLeftFrame = frame;
    }

    // Super jump detection (down -> up quickly)
    if (curr.down) {
      this.lastDownFrame = frame;
    }
    if (pressed.up) {
      this.superJumpReady = frame - this.lastDownFrame <= 10;
      this.holdUpFrames = 1;
    } else if (curr.up) {
      this.holdUpFrames++;
    } else {
      this.isHop = this.holdUpFrames > 0 && this.holdUpFrames <= 5;
      this.holdUpFrames = 0;
    }

    if (dir !== this.lastDir) {
      this.history.push({ dir, frame });
      if (this.history.length > 26) {
        this.history.shift();
      }
      if (DIR_ARROWS[dir]) {
        this.displayTape.push(DIR_ARROWS[dir]);
        if (this.displayTape.length > 8) this.displayTape.shift();
      }
      this.lastDir = dir;
    }

    const pushBtn = (sym: string) => {
      this.displayTape.push(sym);
      if (this.displayTape.length > 8) this.displayTape.shift();
    };
    if (pressed.lp) pushBtn('LP');
    if (pressed.lk) pushBtn('LK');
    if (pressed.hp) pushBtn('HP');
    if (pressed.hk) pushBtn('HK');
    if (pressed.cd) pushBtn('CD');
    if (pressed.sp1) pushBtn('SP1');
    if (pressed.sp2) pushBtn('SP2');
    if (pressed.sp3) pushBtn('SP3');
    if (pressed.dm1) pushBtn('DM1');
    if (pressed.dm2) pushBtn('DM2');
    if (pressed.neo) pushBtn('NEO');

    // prune old history (> 42 frames for smoother motion combos)
    this.history = this.history.filter((h) => frame - h.frame <= 42);

    this.prev = { ...curr };
    return {
      ...curr,
      pressed,
      dir,
      rawDir,
    };
  }

  public matchMotion(
    motion: 'QCF' | 'QCB' | 'DP' | 'RDP' | 'QCF2' | 'QCB2' | 'DD' | 'HCF',
    frame: number,
  ): boolean {
    const recent = (maxAge: number) => this.history.filter((h) => frame - h.frame <= maxAge).map((h) => h.dir);

    const hasSequence = (seq: number[], dirs: number[]): boolean => {
      let idx = 0;
      for (let i = 0; i < dirs.length; i++) {
        if (dirs[i] === seq[idx]) {
          idx++;
          if (idx === seq.length) return true;
        }
      }
      return false;
    };

    if (motion === 'QCF2') {
      const dirs = recent(36);
      return hasSequence([2, 3, 6, 2, 3, 6], dirs) || hasSequence([2, 6, 2, 6], dirs);
    }
    if (motion === 'QCB2') {
      const dirs = recent(36);
      return hasSequence([2, 1, 4, 2, 1, 4], dirs) || hasSequence([2, 4, 2, 4], dirs);
    }
    if (motion === 'DP') {
      const dirs = recent(22);
      return (
        hasSequence([6, 2, 3], dirs) ||
        hasSequence([6, 1, 2, 3], dirs) ||
        hasSequence([6, 3, 2, 3], dirs) ||
        hasSequence([6, 2, 6], dirs)
      );
    }
    if (motion === 'RDP') {
      const dirs = recent(22);
      return (
        hasSequence([4, 2, 1], dirs) ||
        hasSequence([4, 1, 2, 1], dirs) ||
        hasSequence([4, 2, 4], dirs)
      );
    }
    if (motion === 'QCF') {
      const dirs = recent(20);
      return hasSequence([2, 3, 6], dirs) || hasSequence([2, 6], dirs);
    }
    if (motion === 'QCB') {
      const dirs = recent(20);
      return hasSequence([2, 1, 4], dirs) || hasSequence([2, 4], dirs);
    }
    if (motion === 'HCF') {
      const dirs = recent(28);
      return (
        hasSequence([4, 1, 2, 3, 6], dirs) ||
        hasSequence([4, 2, 6], dirs) ||
        hasSequence([4, 3, 6], dirs) ||
        hasSequence([4, 1, 3, 6], dirs)
      );
    }
    if (motion === 'DD') {
      const dirs = recent(24);
      return (
        hasSequence([2, 5, 2], dirs) ||
        hasSequence([2, 1, 2], dirs) ||
        hasSequence([2, 3, 2], dirs) ||
        hasSequence([2, 4, 2], dirs) ||
        hasSequence([2, 6, 2], dirs)
      );
    }
    return false;
  }

  public clearMotion() {
    this.history = [];
  }
}

export class KeyboardInputManager {
  private keys = new Set<string>();
  public touchP1: Partial<InputState> = {};
  public analogP1 = { x: 0, y: 0, active: false };

  public setAnalogP1(x: number, y: number, active: boolean) {
    this.analogP1.x = x;
    this.analogP1.y = y;
    this.analogP1.active = active;
    if (!active) {
      this.touchP1.left = false;
      this.touchP1.right = false;
      this.touchP1.up = false;
      this.touchP1.down = false;
      return;
    }
    const mag = Math.hypot(x, y);
    if (mag < 0.24) {
      this.touchP1.left = false;
      this.touchP1.right = false;
      this.touchP1.up = false;
      this.touchP1.down = false;
      return;
    }
    // Classic SNK 8-way arcade gate sectors (22.5 deg boundaries)
    const angle = Math.atan2(-y, x) * (180 / Math.PI); // 0=right, 90=up, -90=down
    this.touchP1.right = angle > -67.5 && angle < 67.5;
    this.touchP1.left = angle > 112.5 || angle < -112.5;
    this.touchP1.up = angle > 22.5 && angle < 157.5;
    this.touchP1.down = angle < -22.5 && angle > -157.5;
  }

  private onKeyDown = (e: KeyboardEvent) => {
    const code = e.code;
    if (
      ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(code)
    ) {
      e.preventDefault();
    }
    this.keys.add(code);
  };

  private onKeyUp = (e: KeyboardEvent) => {
    this.keys.delete(e.code);
  };

  private onBlur = () => {
    this.keys.clear();
  };

  public attach() {
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('blur', this.onBlur);
  }

  public detach() {
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('blur', this.onBlur);
  }

  public isDown(code: string): boolean {
    return this.keys.has(code);
  }

  public getP1(): InputState {
    return {
      left: this.keys.has('KeyA') || !!this.touchP1.left,
      right: this.keys.has('KeyD') || !!this.touchP1.right,
      up: this.keys.has('KeyW') || !!this.touchP1.up,
      down: this.keys.has('KeyS') || !!this.touchP1.down,
      lp: this.keys.has('KeyJ') || !!this.touchP1.lp,
      lk: this.keys.has('KeyK') || !!this.touchP1.lk,
      hp: this.keys.has('KeyU') || !!this.touchP1.hp,
      hk: this.keys.has('KeyI') || !!this.touchP1.hk,
      roll: this.keys.has('KeyL') || !!this.touchP1.roll,
      cd: this.keys.has('KeyO') || !!this.touchP1.cd,
      max: this.keys.has('KeyH') || !!this.touchP1.max,
      sp1: this.keys.has('KeyQ') || !!this.touchP1.sp1,
      sp2: this.keys.has('KeyE') || !!this.touchP1.sp2,
      sp3: this.keys.has('KeyR') || !!this.touchP1.sp3,
      dm1: this.keys.has('KeyZ') || !!this.touchP1.dm1,
      dm2: this.keys.has('KeyX') || !!this.touchP1.dm2,
      neo: this.keys.has('KeyC') || !!this.touchP1.neo,
    };
  }

  public getP2(): InputState {
    return {
      left: this.keys.has('ArrowLeft'),
      right: this.keys.has('ArrowRight'),
      up: this.keys.has('ArrowUp'),
      down: this.keys.has('ArrowDown'),
      lp: this.keys.has('Numpad1') || this.keys.has('Digit1'),
      lk: this.keys.has('Numpad2') || this.keys.has('Digit2'),
      hp: this.keys.has('Numpad4') || this.keys.has('Digit4'),
      hk: this.keys.has('Numpad5') || this.keys.has('Digit5'),
      roll: this.keys.has('Numpad3') || this.keys.has('Digit3'),
      cd: this.keys.has('Numpad6') || this.keys.has('Digit6'),
      max: this.keys.has('Numpad0') || this.keys.has('Digit0'),
    };
  }
}
