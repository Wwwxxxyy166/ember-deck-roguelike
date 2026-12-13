// Enemy definitions: stats, intent patterns, and hand-drawn SVG figures (no external images).
// Intent kinds: attack (value, maybe hits), defend, buff (gain strength), debuff (player weak/vuln).
export const ENEMIES = {
  slime:  { name: 'Ash Slime',    hp: [30, 38], kind: 'slime',  pattern: [{ k: 'attack', v: 7 }, { k: 'attack', v: 9 }, { k: 'defend', v: 8 }] },
  imp:    { name: 'Cinder Imp',   hp: [26, 34], kind: 'imp',    pattern: [{ k: 'attack', v: 8 }, { k: 'buff', v: 2 }, { k: 'attack', v: 6, hits: 2 }] },
  knight: { name: 'Rust Knight',  hp: [44, 54], kind: 'knight', pattern: [{ k: 'attack', v: 11 }, { k: 'defend', v: 12 }, { k: 'attack', v: 13 }] },
  archer: { name: 'Bone Archer',  hp: [32, 40], kind: 'archer', pattern: [{ k: 'attack', v: 9 }, { k: 'debuff', v: 1 }, { k: 'attack', v: 7, hits: 2 }] },
  cultist:{ name: 'Pyre Cultist', hp: [36, 44], kind: 'cultist',pattern: [{ k: 'buff', v: 3 }, { k: 'attack', v: 10 }, { k: 'attack', v: 12 }] },
  golem:  { name: 'Ember Golem',  hp: [82, 94], kind: 'golem',  elite: true, pattern: [{ k: 'attack', v: 14 }, { k: 'defend', v: 16 }, { k: 'attack', v: 8, hits: 2 }, { k: 'buff', v: 2 }] },
  wraith: { name: 'Ash Wraith',   hp: [70, 80], kind: 'wraith', elite: true, pattern: [{ k: 'debuff', v: 2 }, { k: 'attack', v: 12 }, { k: 'attack', v: 6, hits: 3 }, { k: 'defend', v: 12 }] },
  tyrant: { name: 'The Pyre Tyrant', hp: [150, 150], kind: 'tyrant', boss: true,
            pattern: [{ k: 'attack', v: 16 }, { k: 'buff', v: 3 }, { k: 'attack', v: 9, hits: 2 }, { k: 'defend', v: 20 }, { k: 'attack', v: 22 }] },
};
export const BATTLE_GROUPS = [
  ['slime'], ['imp', 'slime'], ['cultist'], ['archer', 'imp'], ['knight'],
  ['slime', 'slime', 'imp'], ['knight', 'archer'], ['cultist', 'imp'],
];
export const ELITE_GROUPS = [['golem'], ['wraith']];

const eyes = (x1, x2, y, c = '#ffd23e') =>
  `<circle cx="${x1}" cy="${y}" r="5" fill="${c}"/><circle cx="${x2}" cy="${y}" r="5" fill="${c}"/>`;

// Each figure is an inline SVG silhouette with layered shapes, sized by the caller.
export function enemyArt(kind, w = 190) {
  const h = Math.round(w * 1.12);
  const open = `<svg class="art" width="${w}" height="${h}" viewBox="0 0 200 224">`;
  const art = {
    slime: `<path d="M28 196 Q22 96 100 62 Q178 96 172 196 Q100 214 28 196Z" fill="#7a8a99"/>
      <path d="M48 178 Q46 112 100 88 Q154 112 152 178 Q100 192 48 178Z" fill="#93a7b8"/>
      <circle cx="72" cy="118" r="10" fill="#c7d6e2" opacity=".7"/>${eyes(78, 122, 140, '#2b1a10')}
      <path d="M82 166 Q100 176 118 166" stroke="#2b1a10" stroke-width="5" fill="none" stroke-linecap="round"/>
      <path d="M100 62 Q92 34 116 24 Q108 48 122 58 Q106 66 100 62Z" fill="#ff7a3c"/>`,
    imp: `<path d="M62 208 L74 128 L126 128 L138 208 L112 208 L100 158 L88 208Z" fill="#8a2b2b"/>
      <path d="M70 132 Q20 108 14 56 Q58 74 76 108Z" fill="#5e1a2b"/><path d="M130 132 Q180 108 186 56 Q142 74 124 108Z" fill="#5e1a2b"/>
      <circle cx="100" cy="88" r="42" fill="#c2542d"/>
      <path d="M66 62 Q48 30 30 26 Q52 52 58 76Z" fill="#f3e5c8"/><path d="M134 62 Q152 30 170 26 Q148 52 142 76Z" fill="#f3e5c8"/>
      ${eyes(84, 116, 86)}<path d="M78 112 L88 104 L96 114 L104 104 L112 114 L122 112 L114 124 L86 124Z" fill="#fff3d6"/>
      <path d="M138 196 Q176 188 172 150" stroke="#8a2b2b" stroke-width="9" fill="none" stroke-linecap="round"/>
      <path d="M172 150 l-12-16 24 2Z" fill="#ff7a3c"/>`,
    knight: `<path d="M58 212 L66 116 L134 116 L142 212 L114 212 L100 150 L86 212Z" fill="#4a4f5a"/>
      <rect x="58" y="104" width="84" height="58" rx="14" fill="#6b7280"/>
      <rect x="58" y="128" width="84" height="10" fill="#8a5a24"/>
      <path d="M62 108 a38 42 0 0 1 76 0 l0 14 -76 0Z" fill="#9aa3b2"/>
      <rect x="72" y="82" width="56" height="9" rx="4" fill="#171017"/>${eyes(86, 114, 86, '#ff5d5d')}
      <path d="M100 40 Q128 12 152 22 Q124 34 112 58Z" fill="#e5484d"/>
      <path d="M146 60 L162 60 L162 150 L146 150Z" fill="#c7d0dc"/><path d="M138 150 h32 l-6 14 h-20Z" fill="#8a5a24"/>
      <path d="M22 108 h34 v64 q-17 16 -34 0Z" fill="#7a3b22" stroke="#c99b4a" stroke-width="4"/>
      <path d="M39 122 l6 14 14 2 -10 10 3 14 -13-7 -13 7 3-14 -10-10 14-2Z" fill="#f2b544"/>`,
    archer: `<path d="M66 212 L78 126 L122 126 L134 212 L110 212 L100 156 L90 212Z" fill="#3a3f4a"/>
      <path d="M60 130 Q100 108 140 130 L132 176 Q100 162 68 176Z" fill="#2e4a3a"/>
      <circle cx="100" cy="82" r="40" fill="#e8e0cc"/>
      <circle cx="84" cy="80" r="11" fill="#171017"/><circle cx="116" cy="80" r="11" fill="#171017"/>${eyes(84, 116, 80, '#7ee787')}
      <path d="M100 92 l-6 14 h12Z" fill="#171017"/>
      <path d="M78 118 v16 M92 122 v16 M106 122 v16 M120 118 v16" stroke="#b8ab8e" stroke-width="5"/>
      <path d="M150 30 Q196 112 150 196" stroke="#8a5a24" stroke-width="8" fill="none"/>
      <path d="M150 30 L150 196" stroke="#e8e0cc" stroke-width="2.5"/>
      <path d="M96 112 L168 112" stroke="#c99b4a" stroke-width="5"/><path d="M168 112 l-16-8 v16Z" fill="#c7d0dc"/>`,
    cultist: `<path d="M52 214 Q58 118 100 96 Q142 118 148 214Z" fill="#4a2148"/>
      <path d="M68 214 Q72 140 100 122 Q128 140 132 214Z" fill="#5e2a5a"/>
      <path d="M100 18 Q142 52 138 104 Q100 88 62 104 Q58 52 100 18Z" fill="#33163a"/>
      <ellipse cx="100" cy="88" rx="27" ry="32" fill="#171017"/>${eyes(90, 110, 86, '#ff9d3c')}
      <circle cx="158" cy="96" r="17" fill="#ff7a3c"/><circle cx="158" cy="96" r="9" fill="#ffd23e"/>
      <path d="M132 150 Q150 128 156 112" stroke="#4a2148" stroke-width="15" fill="none" stroke-linecap="round"/>
      <path d="M84 168 h32 M100 152 v34" stroke="#f2b544" stroke-width="5"/>`,
    golem: `<path d="M44 214 L54 128 L146 128 L156 214 L118 214 L100 164 L82 214Z" fill="#4a3a34"/>
      <rect x="36" y="86" width="128" height="78" rx="22" fill="#5e4a3e"/>
      <path d="M36 104 L6 168 L34 182 L58 130Z" fill="#4a3a34"/><path d="M164 104 L194 168 L166 182 L142 130Z" fill="#4a3a34"/>
      <rect x="64" y="34" width="72" height="62" rx="16" fill="#6e584a"/>${eyes(86, 114, 66, '#ff7a3c')}
      <path d="M78 88 h44" stroke="#2b1a10" stroke-width="6" stroke-linecap="round"/>
      <path d="M100 108 l14 22 -14 22 -14-22Z" fill="#ff7a3c"/><circle cx="100" cy="130" r="7" fill="#ffd23e"/>
      <path d="M52 118 l22 12 M148 118 l-22 12 M70 46 l14 12 M130 46 l-14 12" stroke="#ff9d3c" stroke-width="4"/>`,
    wraith: `<path d="M100 16 Q156 44 150 128 Q146 178 132 214 L114 184 L100 216 L86 184 L68 214 Q54 178 50 128 Q44 44 100 16Z" fill="#3d4a63" opacity=".94"/>
      <path d="M100 44 Q134 64 130 124 Q100 106 70 124 Q66 64 100 44Z" fill="#54678a"/>
      <ellipse cx="100" cy="92" rx="26" ry="34" fill="#101623"/>${eyes(90, 110, 88, '#a8d4f5')}
      <ellipse cx="100" cy="116" rx="8" ry="13" fill="#000"/>
      <path d="M54 138 Q18 150 12 186 Q40 176 58 162Z" fill="#3d4a63"/><path d="M146 138 Q182 150 188 186 Q160 176 142 162Z" fill="#3d4a63"/>`,
    tyrant: `<path d="M40 216 Q48 120 100 104 Q152 120 160 216Z" fill="#33101c"/>
      <path d="M62 216 Q68 142 100 128 Q132 142 138 216Z" fill="#541c2b"/>
      <path d="M52 130 Q6 104 4 44 Q48 70 64 106Z" fill="#1d0a12"/><path d="M148 130 Q194 104 196 44 Q152 70 136 106Z" fill="#1d0a12"/>
      <circle cx="100" cy="80" r="44" fill="#8a2b33"/>
      <path d="M62 54 Q34 16 12 14 Q42 48 50 78Z" fill="#f3e5c8"/><path d="M138 54 Q166 16 188 14 Q158 48 150 78Z" fill="#f3e5c8"/>
      <path d="M74 44 l8-24 12 18 6-28 6 28 12-18 8 24 Q100 34 74 44Z" fill="#f2b544"/>
      ${eyes(84, 116, 80, '#ffd23e')}
      <path d="M72 106 L84 96 L94 108 L100 96 L106 108 L116 96 L128 106 L118 122 L82 122Z" fill="#fff3d6"/>
      <circle cx="100" cy="164" r="17" fill="#ff7a3c"/><circle cx="100" cy="164" r="9" fill="#ffd23e"/>
      <path d="M100 128 v18 M100 182 v18 M64 164 h18 M118 164 h18" stroke="#ff9d3c" stroke-width="5"/>`,
  };
  return open + (art[kind] || art.slime) + '</svg>';
}

export function playerArt(w = 190) {
  const h = Math.round(w * 1.12);
  return `<svg class="art" width="${w}" height="${h}" viewBox="0 0 200 224">
    <path d="M56 216 Q62 128 100 110 Q138 128 144 216Z" fill="#274156"/>
    <path d="M74 216 Q78 148 100 134 Q122 148 126 216Z" fill="#33586e"/>
    <path d="M100 22 Q146 56 140 112 Q100 94 60 112 Q54 56 100 22Z" fill="#1d3347"/>
    <ellipse cx="100" cy="90" rx="28" ry="34" fill="#f0c8a0"/>
    <circle cx="90" cy="88" r="4" fill="#2b1a10"/><circle cx="110" cy="88" r="4" fill="#2b1a10"/>
    <path d="M90 110 Q100 116 110 110" stroke="#8a5a3a" stroke-width="4" fill="none" stroke-linecap="round"/>
    <path d="M70 132 Q100 146 130 132 L126 156 Q100 166 74 156Z" fill="#e06a00"/>
    <path d="M138 118 L172 44 L184 50 L156 128Z" fill="#c7d0dc"/>
    <path d="M172 44 l14-18 -2 26Z" fill="#ffd98a"/>
    <path d="M128 132 l22-8 6 12 -22 8Z" fill="#8a5a24"/>
    <circle cx="58" cy="150" r="13" fill="#ff7a3c"/><circle cx="58" cy="150" r="6.5" fill="#ffd23e"/>
    <path d="M66 140 Q56 122 62 108" stroke="#274156" stroke-width="14" fill="none" stroke-linecap="round"/>
  </svg>`;
}

export function intentLabel(intent, strength = 0) {
  if (intent.k === 'attack') {
    const v = intent.v + strength;
    return { icon: '⚔', text: intent.hits > 1 ? `Attack ${v}×${intent.hits}` : `Attack ${v}`, cls: 'atk' };
  }
  if (intent.k === 'defend') return { icon: '🛡', text: `Defend ${intent.v}`, cls: 'def' };
  if (intent.k === 'buff') return { icon: '⬆', text: `Buff +${intent.v} Str`, cls: 'buff' };
  return { icon: '☠', text: 'Debuff', cls: 'buff' };
}
