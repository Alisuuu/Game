import { X } from 'lucide-react';
import { useState } from 'react';
import { FIGHTERS, FIGHTER_MAP } from '../game/roster';
import { ControlScheme, FighterId } from '../game/types';
import { PortraitCanvas } from './PortraitCanvas';

interface MoveListModalProps {
  initialFighterId?: FighterId;
  controlScheme: ControlScheme;
  onClose: () => void;
}

export function MoveListModal({
  initialFighterId = 'ryuji',
  controlScheme,
  onClose,
}: MoveListModalProps) {
  const [selected, setSelected] = useState<FighterId>(initialFighterId);
  const [tab, setTab] = useState<'moves' | 'combos' | 'systems' | 'controls'>('moves');
  const fighter = FIGHTER_MAP[selected];

  const closeNormals = fighter.moves.filter((m) => m.isCloseNormal);
  const specials = fighter.moves.filter((m) => m.type === 'SPECIAL');
  const supers = fighter.moves.filter((m) => m.type === 'SUPER_DM' || m.type === 'SUPER_SDM' || m.type === 'SUPER_NEO');
  const commands = fighter.moves.filter((m) => m.type === 'COMMAND' || m.type === 'BLOWBACK' || m.type === 'THROW');
  const sp1 = fighter.moves.find((m) => m.id === 'sp_qcf');
  const sp2 = fighter.moves.find((m) => m.id === 'sp_dp');
  const sp3 = fighter.moves.find((m) => m.id === 'sp_rekka_1');
  const rekka2 = fighter.moves.find((m) => m.id === 'sp_rekka_2');
  const rekka3 = fighter.moves.find((m) => m.id === 'sp_rekka_3');
  const cmdLp = fighter.moves.find((m) => m.id === 'cmd_fwd_lp');
  const dm1 = fighter.moves.find((m) => m.type === 'SUPER_DM' && m.id !== 'dm_rush');
  const dm2 = fighter.moves.find((m) => m.id === 'dm_rush');
  const neo = fighter.moves.find((m) => m.type === 'SUPER_NEO');

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Lista de Golpes e Mecânicas"
    >
      <div className="w-full max-w-5xl max-h-[88vh] flex flex-col bg-[#121018] border border-amber-500/40 shadow-2xl overflow-hidden kof-cut">
        {/* Header */}
        <div className="flex items-center justify-between gap-6 px-6 py-4 bg-gradient-to-r from-[#1f131b] via-[#15121d] to-[#1f131b] border-b border-white/10">
          <div className="flex items-center gap-6">
            <h2 className="font-arcade italic text-3xl font-extrabold tracking-wide text-amber-400">
              Guia de Combate
            </h2>
            <div className="flex items-center gap-1 bg-black/40 p-1">
              {(
                [
                  ['moves', 'Golpes'],
                  ['combos', 'Combos & Sequências'],
                  ['systems', 'Sistemas KOF'],
                  ['controls', 'Controles'],
                ] as const
              ).map(([id, label]) => (
                <button
                  key={id}
                  onClick={() => setTab(id)}
                  className={`px-4 py-1.5 text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    tab === id
                      ? 'bg-amber-500 text-stone-950 font-semibold'
                      : 'text-stone-300 hover:text-white'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>
          <button
            onClick={onClose}
            aria-label="Fechar"
            className="p-2 text-stone-400 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-6">
          {tab === 'moves' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              {/* Fighter Selector */}
              <div className="lg:col-span-4 grid grid-cols-5 sm:grid-cols-6 lg:grid-cols-3 gap-1.5 content-start max-h-[62vh] overflow-y-auto pr-1">
                {FIGHTERS.map((f) => (
                  <button
                    key={f.id}
                    onClick={() => setSelected(f.id)}
                    className={`relative overflow-hidden border transition-all cursor-pointer text-left ${
                      selected === f.id
                        ? 'border-amber-400 ring-2 ring-amber-400/40 scale-[1.02]'
                        : 'border-white/10 opacity-75 hover:opacity-100 hover:border-white/30'
                    }`}
                  >
                    <PortraitCanvas fighterId={f.id} width={96} height={80} className="w-full h-14 object-cover object-top block" />
                    <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/95 to-transparent px-1 py-0.5">
                      <span className="font-arcade italic text-xs font-bold text-white tracking-wide truncate block leading-none">
                        {f.name}
                      </span>
                    </div>
                  </button>
                ))}
              </div>

              {/* Fighter Move Sheet */}
              <div className="lg:col-span-8 space-y-5">
                <div className="flex items-center gap-4 pb-4 border-b border-white/10">
                  <PortraitCanvas
                    fighterId={fighter.id}
                    width={92}
                    height={92}
                    className="w-20 h-20 border border-white/20 shrink-0"
                  />
                  <div>
                    <div className="font-arcade italic text-4xl font-extrabold text-white leading-none">
                      {fighter.name}
                    </div>
                    <div className="text-sm text-amber-400 mt-1">
                      {fighter.title} · {fighter.fightingStyle} · <span className="text-white font-semibold">{fighter.moves.length} golpes</span>
                    </div>
                    <p className="text-xs text-stone-400 mt-1.5 max-w-xl">{fighter.bio}</p>
                  </div>
                </div>

                <div className="space-y-4">
                  <section>
                    <h3 className="font-arcade italic text-xl font-bold text-stone-300 tracking-wide mb-2">
                      Normais de Proximidade (Close) &amp; Comandos
                    </h3>
                    <div className="divide-y divide-white/10 border border-white/10 bg-white/[0.02]">
                      {[...commands, ...closeNormals].map((m) => (
                        <div key={m.id} className="flex items-center justify-between gap-4 px-4 py-2 text-sm">
                          <div>
                            <span className="font-semibold text-white">{m.name}</span>
                            {m.isBackThrow && (
                              <span className="text-xs text-sky-300 ml-2">· Troca de Lado</span>
                            )}
                            {m.isCloseNormal && (
                              <span className="text-xs text-emerald-300 ml-2">· Starter Rápido</span>
                            )}
                          </div>
                          <span className="font-mono text-xs text-amber-300 tabular-nums whitespace-nowrap">
                            {m.notation}
                          </span>
                        </div>
                      ))}
                    </div>
                  </section>

                  <section>
                    <h3 className="font-arcade italic text-xl font-bold text-red-400 tracking-wide mb-2">
                      Golpes Especiais (Canceláveis de Normais)
                    </h3>
                    <div className="divide-y divide-white/10 border border-red-500/20 bg-red-950/10">
                      {specials.map((m) => (
                        <div key={m.id} className="flex items-center justify-between gap-4 px-4 py-2.5 text-sm">
                          <div>
                            <span className="font-semibold text-white">{m.name}</span>
                            {m.projectile && (
                              <span className="text-xs text-stone-400 ml-2">· Projétil</span>
                            )}
                            {m.isGrab && (
                              <span className="text-xs text-stone-400 ml-2">· Agarrão</span>
                            )}
                            {m.rekkaStage && (
                              <span className="text-xs text-orange-300 ml-2">· Cadeia {m.rekkaStage}/3</span>
                            )}
                            {m.isCounterStance && (
                              <span className="text-xs text-sky-300 ml-2">· Parry/Contra</span>
                            )}
                            {m.isTeleport && (
                              <span className="text-xs text-violet-300 ml-2">· Cross-Up</span>
                            )}
                            {m.isAirSpecial && (
                              <span className="text-xs text-cyan-300 ml-2">· Aéreo</span>
                            )}
                            {m.motion === 'HCF' && (
                              <span className="text-xs text-amber-300 ml-2">· Meia-Lua</span>
                            )}
                          </div>
                          <span className="font-mono text-xs text-amber-300 tabular-nums whitespace-nowrap">
                            {controlScheme === 'SIMPLE' && m.simpleNotation ? m.simpleNotation : m.notation}
                          </span>
                        </div>
                      ))}
                    </div>
                  </section>

                  <section>
                    <h3 className="font-arcade italic text-xl font-bold text-amber-400 tracking-wide mb-2">
                      Desperation Moves (DM, SDM &amp; NEO MAX)
                    </h3>
                    <div className="divide-y divide-white/10 border border-amber-500/30 bg-amber-950/15">
                      {supers.map((m) => (
                        <div key={m.id} className="flex items-center justify-between gap-4 px-4 py-3 text-sm">
                          <div>
                            <span className={`font-semibold ${m.type === 'SUPER_NEO' ? 'text-yellow-300' : 'text-amber-200'}`}>
                              {m.name}
                            </span>
                            <span className="text-xs text-stone-400 ml-2">
                              {m.type === 'SUPER_NEO'
                                ? '· 3 barras ou MAX + Vida <35%'
                                : m.type === 'SUPER_SDM'
                                  ? '· 2 barras + MAX'
                                  : '· 1 barra'}
                            </span>
                          </div>
                          <span className="font-mono text-xs text-amber-300 tabular-nums whitespace-nowrap">
                            {controlScheme === 'SIMPLE' && m.simpleNotation ? m.simpleNotation : m.notation}
                          </span>
                        </div>
                      ))}
                    </div>
                  </section>
                </div>
              </div>
            </div>
          )}

          {tab === 'combos' && (
            <div className="space-y-5">
              <div className="flex flex-wrap items-center gap-2">
                {FIGHTERS.map((f) => (
                  <button
                    key={f.id}
                    onClick={() => setSelected(f.id)}
                    className={`px-3 py-1 text-xs font-arcade italic font-bold border cursor-pointer ${
                      selected === f.id
                        ? 'bg-amber-500 text-stone-950 border-amber-300'
                        : 'bg-white/5 text-stone-300 border-white/15 hover:text-white'
                    }`}
                  >
                    {f.name}
                  </button>
                ))}
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {[
                  {
                    title: '1. Rush Combo Automático (0 barras)',
                    badge: 'Fácil',
                    color: 'border-emerald-500/40 bg-emerald-950/15',
                    route: `Perto LP (J) → LP → LP → LP → LP → LP`,
                    detail: `Encadeia automaticamente: Soco Curto → ${cmdLp?.name ?? 'Comando'} → ${sp3?.name ?? 'Cadeia I'} → ${rekka2?.name ?? 'II'} → ${rekka3?.name ?? 'III'} (e cancela em ${dm1?.name ?? 'Hyper 1'} se tiver 1 barra!).`,
                  },
                  {
                    title: '2. Combo Básico / BnB (0 barras)',
                    badge: 'Clássico',
                    color: 'border-sky-500/40 bg-sky-950/15',
                    route: `Perto HP (U) → →+LP → ${sp1?.name ?? 'Especial 1'} [Q]`,
                    detail: `Starter rápido de proximidade cancelado no golpe de comando e finalizado no especial principal (${sp1?.notation ?? '↓↘→+P'}).`,
                  },
                  {
                    title: '3. Cadeia Rekka → Super Cancel (1 barra)',
                    badge: 'Intermediário',
                    color: 'border-red-500/40 bg-red-950/15',
                    route: `Perto HK (I) → ${sp3?.name ?? 'Cadeia I'} [R] → R → R → ${dm1?.name ?? 'Hyper 1'} [Z]`,
                    detail: `Pressione R (ou ↓↙←+P) 3x seguidas para completar a sequência Rekka e cancele direto em ${dm1?.name ?? 'DM1'} ou ${dm2?.name ?? 'DM2'} [X].`,
                  },
                  {
                    title: '4. Combo MAX → Dream Cancel → NEO MAX (3 barras)',
                    badge: 'Supremo',
                    color: 'border-amber-500/50 bg-amber-950/20',
                    route: `Perto HP → MAX [H] → ${sp2?.name ?? 'Especial 2'} [E] → ${dm1?.name ?? 'DM1'} [Z] → ${neo?.name ?? 'NEO MAX'} [C]`,
                    detail: `Dano massivo com Super Cancel + Dream Cancel e explosão cósmica completa em tela cheia! No Modo Treino suas barras ficam sempre cheias para testar.`,
                  },
                ].map((c) => (
                  <div key={c.title} className={`border p-4 space-y-2 ${c.color}`}>
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="font-arcade italic text-xl font-bold text-white">{c.title}</h3>
                      <span className="font-mono text-[10px] uppercase tracking-wider text-amber-300">{c.badge}</span>
                    </div>
                    <div className="bg-black/60 border border-white/10 px-3 py-2 font-mono text-xs text-amber-200">
                      {c.route}
                    </div>
                    <p className="text-xs text-stone-300 leading-relaxed">{c.detail}</p>
                  </div>
                ))}
              </div>
            </div>
          )}

          {tab === 'systems' && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6 text-sm">
              <div className="space-y-3 border border-white/10 p-5 bg-white/[0.02]">
                <h3 className="font-arcade italic text-2xl font-bold text-amber-400">
                  Sistema de 4 Pulos e Normais de Comando
                </h3>
                <p className="text-stone-300 leading-relaxed">
                  Toque rápido em <span className="font-mono text-white">Cima</span> para <strong>Hop</strong>, segure para <strong>Pulo Normal</strong> ou pressione <span className="font-mono text-white">Baixo → Cima</span> para <strong>Super Jump</strong>. Todos os lutadores têm 3 comandos: <span className="font-mono text-white">→+LP</span> (Quebra-Ritmo), <span className="font-mono text-white">→+HP</span> (Overhead) e <span className="font-mono text-white">↘+HK</span> (Deslize baixo).
                </p>
              </div>
              <div className="space-y-3 border border-white/10 p-5 bg-white/[0.02]">
                <h3 className="font-arcade italic text-2xl font-bold text-sky-400">
                  Cadeia Rekka, Parry e Teleporte
                </h3>
                <p className="text-stone-300 leading-relaxed">
                  Execute <span className="font-mono text-white">↓↙← + LP/HP</span> e aperte <span className="font-mono text-white">LP/HP</span> novamente até 3x para uma <strong>Cadeia Marcial (Rekka)</strong>. Use <span className="font-mono text-white">↓↓ + LP</span> para <strong>Contra-Ataque</strong> (parry) e <span className="font-mono text-white">↓↓ + LK/HK</span> para <strong>Deslocamento Fantasma</strong> atrás do rival.
                </p>
              </div>
              <div className="space-y-3 border border-white/10 p-5 bg-white/[0.02]">
                <h3 className="font-arcade italic text-2xl font-bold text-red-400">
                  Modo MAX, Super Cancel e Dream Cancel
                </h3>
                <p className="text-stone-300 leading-relaxed">
                  Ative o <strong>Modo MAX (H / 0)</strong> para +15% de dano e <strong>MAX Cancel</strong> entre Especiais. Cancele Especiais em DM/SDM (<strong>Super Cancel</strong>) ou DM diretamente em SDM / <strong>NEO MAX</strong> (<strong>Dream Cancel</strong>). O <strong>NEO MAX (↓↓ + CD)</strong> custa 3 barras ou apenas MAX + vida &lt;35%.
                </p>
              </div>
              <div className="space-y-3 border border-white/10 p-5 bg-white/[0.02]">
                <h3 className="font-arcade italic text-2xl font-bold text-emerald-400">
                  Esquiva, Guard Cancel e Time 3x3
                </h3>
                <p className="text-stone-300 leading-relaxed">
                  Pressione <span className="font-mono text-white">Roll (L / 3)</span> para atravessar golpes e projéteis. Defendendo, gaste 1 barra para <strong>Guard Cancel Roll</strong> ou <strong>CD</strong>. Em 3x3, o 1º lutador acumula até <strong>3 barras</strong>, o 2º até <strong>4</strong> e o âncora até <strong>5</strong>!
                </p>
              </div>
            </div>
          )}

          {tab === 'controls' && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6 text-sm">
              <div className="border border-white/10 bg-white/[0.02] p-5 space-y-2.5">
                <h3 className="font-arcade italic text-2xl font-bold text-amber-400 mb-3">Jogador 1</h3>
                {[
                  ['3 Especiais Rápidos (SP1 / SP2 / SP3)', 'Q / E / R (ou botões na tela)'],
                  ['3 Hypers Rápidos (DM1 / DM2 / NEO)', 'Z / X / C (ou botões na tela)'],
                  ['Rush Combo Automático', 'J → J → J → J (perto)'],
                  ['Analógico Virtual na Tela', 'Arrastar / Toque (8 direções)'],
                  ['Mover / Agachar / Pular', 'W A S D'],
                  ['Soco / Chute Fraco (LP / LK)', 'J / K'],
                  ['Soco / Chute Forte (HP / HK)', 'U / I'],
                  ['Rolamento / Golpe CD / MAX', 'L / O / H'],
                  ['Pausar Luta', 'Esc ou P'],
                ].map(([action, key]) => (
                  <div key={action} className="flex items-center justify-between py-1.5 border-b border-white/5">
                    <span className="text-stone-300">{action}</span>
                    <span className="font-mono text-xs text-amber-300 font-bold">{key}</span>
                  </div>
                ))}
              </div>

              <div className="border border-white/10 bg-white/[0.02] p-5 space-y-2.5">
                <h3 className="font-arcade italic text-2xl font-bold text-red-400 mb-3">Jogador 2 (Versus Local)</h3>
                {[
                  ['Mover / Agachar / Pular', 'Setas'],
                  ['Soco Fraco (LP)', '1'],
                  ['Chute Fraco (LK)', '2'],
                  ['Soco Forte (HP)', '4'],
                  ['Chute Forte (HK)', '5'],
                  ['Rolamento / Esquiva (AB)', '3'],
                  ['Golpe CD (Repulsão)', '6'],
                  ['Ativar Modo MAX (BC)', '0'],
                  ['Atalhos Modo Simples', '→ + LP / ← + HK / ↓ + O'],
                ].map(([action, key]) => (
                  <div key={action} className="flex items-center justify-between py-1.5 border-b border-white/5">
                    <span className="text-stone-300">{action}</span>
                    <span className="font-mono text-xs text-red-300 font-bold">{key}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
