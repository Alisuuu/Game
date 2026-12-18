import { EMPTY_INPUT } from './input';
import { Difficulty, DummyMode, FighterRuntime, InputState, MoveDefinition } from './types';

interface AiConfig {
  reactionChance: number;
  blockChance: number;
  attackRate: number;
  specialChance: number;
  superChance: number;
  rollChance: number;
  maxModeChance: number;
  aggression: number;
}

const AI_CONFIG: Record<Difficulty, AiConfig> = {
  MUITO_FACIL: {
    reactionChance: 0.25,
    blockChance: 0.18,
    attackRate: 0.025,
    specialChance: 0.15,
    superChance: 0.08,
    rollChance: 0.06,
    maxModeChance: 0.01,
    aggression: 0.35,
  },
  FACIL: {
    reactionChance: 0.42,
    blockChance: 0.32,
    attackRate: 0.04,
    specialChance: 0.24,
    superChance: 0.18,
    rollChance: 0.12,
    maxModeChance: 0.03,
    aggression: 0.5,
  },
  NORMAL: {
    reactionChance: 0.62,
    blockChance: 0.48,
    attackRate: 0.058,
    specialChance: 0.34,
    superChance: 0.32,
    rollChance: 0.18,
    maxModeChance: 0.05,
    aggression: 0.65,
  },
  DIFICIL: {
    reactionChance: 0.80,
    blockChance: 0.66,
    attackRate: 0.075,
    specialChance: 0.45,
    superChance: 0.48,
    rollChance: 0.25,
    maxModeChance: 0.08,
    aggression: 0.78,
  },
  CHEFE: {
    reactionChance: 0.92,
    blockChance: 0.78,
    attackRate: 0.095,
    specialChance: 0.55,
    superChance: 0.62,
    rollChance: 0.32,
    maxModeChance: 0.12,
    aggression: 0.9,
  },
};

export class FighterAI {
  private decisionTimer = 0;
  private holdMode: 'IDLE' | 'APPROACH' | 'RETREAT' | 'BLOCK_HIGH' | 'BLOCK_LOW' | 'CROUCH' = 'IDLE';
  public pendingForcedMove: MoveDefinition | null = null;

  public reset() {
    this.decisionTimer = 0;
    this.holdMode = 'IDLE';
    this.pendingForcedMove = null;
  }

  public computeTrainingDummy(
    me: FighterRuntime,
    opp: FighterRuntime,
    mode: DummyMode,
    frame: number,
  ): InputState {
    const out: InputState = { ...EMPTY_INPUT };
    const backKey = me.facing === 1 ? 'left' : 'right';

    if (mode === 'CROUCH') {
      out.down = true;
    } else if (mode === 'GUARD') {
      if (opp.state === 'ATTACK') {
        out[backKey] = true;
        if (opp.currentMove?.hitHeight === 'LOW') out.down = true;
      }
    } else if (mode === 'JUMP') {
      if (me.y === 0 && frame % 72 === 0) out.up = true;
    } else if (mode === 'ATTACK') {
      if (frame % 48 === 0) out.hp = true;
      if (Math.abs(me.x - opp.x) > 130) {
        out[me.facing === 1 ? 'right' : 'left'] = true;
      }
    }
    return out;
  }

  public compute(
    me: FighterRuntime,
    opp: FighterRuntime,
    hasIncomingProjectile: boolean,
    difficulty: Difficulty,
  ): InputState {
    const cfg = AI_CONFIG[difficulty];
    const out: InputState = { ...EMPTY_INPUT };
    this.pendingForcedMove = null;

    const dist = Math.abs(opp.x - me.x);
    const fwd = me.facing === 1 ? 'right' : 'left';
    const back = me.facing === 1 ? 'left' : 'right';

    // Immediate reaction to incoming projectile
    if (hasIncomingProjectile && Math.random() < cfg.reactionChance * 0.25) {
      if (Math.random() < cfg.rollChance) {
        out[fwd] = true;
        out.roll = true;
        return out;
      }
      out[back] = true;
      return out;
    }

    // Immediate block reaction against close attacks
    if (opp.state === 'ATTACK' && dist < 190) {
      if (Math.random() < cfg.blockChance) {
        this.holdMode = opp.currentMove?.hitHeight === 'LOW' ? 'BLOCK_LOW' : 'BLOCK_HIGH';
        this.decisionTimer = 10;
      }
    }

    // Anti-air reaction
    if (opp.y < -65 && dist < 145 && me.y === 0 && Math.random() < cfg.reactionChance * 0.14) {
      const dp = me.def.moves.find((m) => m.motion === 'DP' && m.type === 'SPECIAL');
      if (dp) {
        this.pendingForcedMove = dp;
        return out;
      }
      out.down = true;
      out.hp = true;
      return out;
    }

    // MAX Mode activation when >= 2 stocks and neutral
    if (
      me.power >= 200 &&
      me.maxModeTimer <= 0 &&
      me.state === 'IDLE' &&
      dist > 140 &&
      Math.random() < cfg.maxModeChance * 0.08
    ) {
      out.max = true;
      return out;
    }

    // Super punish / finisher! (DM1, DM2, SDM, and NEO MAX)
    if (
      me.state === 'IDLE' &&
      dist < 250 &&
      me.power >= 100 &&
      Math.random() < cfg.superChance * 0.032
    ) {
      const neo = me.def.moves.find((m) => m.type === 'SUPER_NEO');
      const sdm = me.def.moves.find((m) => m.type === 'SUPER_SDM');
      const dms = me.def.moves.filter((m) => m.type === 'SUPER_DM');
      const canNeo = me.power >= 300 || (me.maxModeTimer > 0 && me.hp / me.maxHp <= 0.35 && me.power >= 100);
      if (neo && canNeo && Math.random() < 0.45) {
        this.pendingForcedMove = neo;
        return out;
      }
      if (sdm && me.maxModeTimer > 0 && me.power >= 200) {
        this.pendingForcedMove = sdm;
        return out;
      }
      if (dms.length > 0 && me.power >= 100) {
        this.pendingForcedMove = dms[Math.floor(Math.random() * dms.length)];
        return out;
      }
    }

    // Air special decision when jumping
    if (me.y < -35 && !me.hasAirAttacked && dist < 360 && Math.random() < cfg.specialChance * 0.07) {
      const airSp = me.def.moves.find((m) => m.isAirSpecial);
      if (airSp) {
        this.pendingForcedMove = airSp;
        return out;
      }
    }

    // Special move decisions across full KOF kit
    if ((me.state === 'IDLE' || me.state === 'WALK_F' || me.state === 'RUN') && Math.random() < cfg.specialChance * 0.075) {
      if (dist > 280) {
        const longMoves = me.def.moves.filter(
          (m) => m.type === 'SPECIAL' && (m.id === 'sp_qcf' || m.id === 'sp_qcf_k' || (m.id === 'sp_hcf' && !m.isGrab)),
        );
        if (longMoves.length > 0) {
          this.pendingForcedMove = longMoves[Math.floor(Math.random() * longMoves.length)];
          return out;
        }
      } else if (dist > 105 && dist <= 270) {
        const midMoves = me.def.moves.filter(
          (m) => m.type === 'SPECIAL' && (m.id === 'sp_qcb' || m.id === 'sp_rekka_1' || m.id === 'sp_qcf_k' || m.id === 'sp_hcf'),
        );
        if (midMoves.length > 0) {
          this.pendingForcedMove = midMoves[Math.floor(Math.random() * midMoves.length)];
          return out;
        }
      } else if (dist <= 120) {
        const closeMoves = me.def.moves.filter(
          (m) => m.type === 'SPECIAL' && (m.id === 'sp_dp' || m.id === 'sp_dp_k' || m.id === 'sp_hcf' || m.id === 'sp_rekka_1' || m.isCounterStance),
        );
        if (closeMoves.length > 0) {
          this.pendingForcedMove = closeMoves[Math.floor(Math.random() * closeMoves.length)];
          return out;
        }
      }
    }

    // Decision timer for movement footsies (lively KOF pace, never stalls idle)
    if (this.decisionTimer <= 0) {
      const roll = Math.random();
      if (dist > 280) {
        this.holdMode = roll < Math.max(0.75, cfg.aggression) ? 'APPROACH' : 'RETREAT';
        this.decisionTimer = 14 + Math.floor(Math.random() * 14);
      } else if (dist > 125) {
        if (roll < Math.max(0.65, cfg.aggression * 0.85)) this.holdMode = 'APPROACH';
        else if (roll < 0.88) this.holdMode = 'RETREAT';
        else this.holdMode = 'IDLE';
        this.decisionTimer = 10 + Math.floor(Math.random() * 10);
      } else {
        if (roll < 0.16 && opp.state === 'ATTACK') this.holdMode = 'BLOCK_LOW';
        else if (roll < 0.34) this.holdMode = 'RETREAT';
        else this.holdMode = 'APPROACH';
        this.decisionTimer = 8 + Math.floor(Math.random() * 8);
      }
    } else {
      this.decisionTimer--;
    }

    if (this.holdMode === 'APPROACH') {
      out[fwd] = true;
      if (dist > 240 && me.y === 0 && Math.random() < 0.015) out.up = true;
      if (dist < 160 && Math.random() < cfg.rollChance * 0.04) {
        out.roll = true;
      }
    } else if (this.holdMode === 'RETREAT') {
      out[back] = true;
    } else if (this.holdMode === 'BLOCK_HIGH') {
      out[back] = true;
    } else if (this.holdMode === 'BLOCK_LOW') {
      out[back] = true;
      out.down = true;
    } else if (this.holdMode === 'CROUCH') {
      out.down = true;
    }

    // Normal attacks when close
    if (dist < 145 && Math.random() < cfg.attackRate) {
      const r = Math.random();
      if (r < 0.22) out.lp = true;
      else if (r < 0.42) { out.down = true; out.lk = true; }
      else if (r < 0.65) out.hp = true;
      else if (r < 0.85) out.hk = true;
      else if (dist < 110 && r < 0.94) { out[fwd] = true; out.hp = true; }
      else out.cd = true;
    }

    return out;
  }
}
