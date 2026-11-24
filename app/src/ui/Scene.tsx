/**
 * Built-in picture for a page, drawn from its Scene (place, time, props).
 * Used when there is no cloud picture: offline, no image quota, or built-in books.
 * Flat cut-paper style so it sits happily next to generated pictures.
 */
import type { JSX } from 'react';
import type { Prop, Scene as SceneT } from '../core/story';

const SKY: Record<SceneT['time'], [string, string]> = {
  day: ['#8fd0f0', '#d9f1fb'],
  evening: ['#f7a35c', '#ffe3b3'],
  night: ['#1c2350', '#3b3f7a'],
  rain: ['#8c9bab', '#c9d3dc'],
  harmattan: ['#e8c99a', '#f6e7cc'],
};

const GROUND: Record<SceneT['place'], [string, string]> = {
  market: ['#c98b52', '#b07440'],
  school: ['#8fc069', '#79a957'],
  home: ['#d9a46f', '#c48c57'],
  road: ['#9a8f86', '#7d736b'],
  farm: ['#7fb35a', '#6a9a48'],
  beach: ['#f1d59a', '#e5c27c'],
  compound: ['#cf8c5a', '#b9774a'],
  city: ['#a7a19b', '#8e8780'],
};

const SKIN = ['#6b3e26', '#8a5332', '#5a321d'];
const SHIRT = ['#e4572e', '#2e9e6a', '#3d5a98', '#f2a93b'];

function Kid({ x, k, night }: { x: number; k: number; night: boolean }) {
  const skin = SKIN[k % SKIN.length];
  const shirt = SHIRT[k % SHIRT.length];
  const girl = k % 2 === 0;
  return (
    <g transform={`translate(${x} 150)`} opacity={night ? 0.92 : 1}>
      <ellipse cx="0" cy="62" rx="18" ry="4" fill="#000" opacity="0.12" />
      <rect x="-7" y="38" width="5" height="22" rx="2" fill={skin} />
      <rect x="2" y="38" width="5" height="22" rx="2" fill={skin} />
      <path d={girl ? 'M-14 42 L14 42 L9 8 L-9 8 Z' : 'M-11 40 L11 40 L11 8 L-11 8 Z'} fill={shirt} />
      {!girl && <rect x="-11" y="30" width="22" height="12" rx="2" fill="#2b2f4a" />}
      <rect x="-16" y="10" width="5" height="20" rx="2.5" fill={skin} transform="rotate(12 -14 10)" />
      <rect x="11" y="10" width="5" height="20" rx="2.5" fill={skin} transform="rotate(-25 14 10)" />
      <circle cx="0" cy="-4" r="12" fill={skin} />
      {girl ? (
        <>
          <circle cx="-8" cy="-14" r="4" fill="#1b1b1b" />
          <circle cx="8" cy="-14" r="4" fill="#1b1b1b" />
          <circle cx="0" cy="-16" r="4" fill="#1b1b1b" />
        </>
      ) : (
        <path d="M-12 -8 Q0 -22 12 -8 Q0 -14 -12 -8Z" fill="#1b1b1b" />
      )}
      <circle cx="-4" cy="-4" r="1.4" fill="#1b1b1b" />
      <circle cx="4" cy="-4" r="1.4" fill="#1b1b1b" />
      <path d="M-4 2 Q0 5 4 2" stroke="#1b1b1b" strokeWidth="1.4" fill="none" strokeLinecap="round" />
    </g>
  );
}

/** Ground props, drawn with their base at y=0. */
const GROUND_PROPS: Partial<Record<Prop, (night: boolean) => JSX.Element>> = {
  bus: () => (
    <g transform="translate(-55 -52)">
      <rect x="0" y="0" width="110" height="44" rx="8" fill="#f6c32b" />
      <rect x="0" y="22" width="110" height="5" fill="#1b1b1b" />
      <rect x="0" y="31" width="110" height="4" fill="#1b1b1b" />
      {[8, 30, 52, 74].map((x) => (
        <rect key={x} x={x} y="5" width="18" height="13" rx="2" fill="#bfe3f5" />
      ))}
      <rect x="95" y="5" width="11" height="22" rx="2" fill="#bfe3f5" />
      <circle cx="24" cy="46" r="8" fill="#2b2b2b" />
      <circle cx="86" cy="46" r="8" fill="#2b2b2b" />
      <circle cx="24" cy="46" r="3" fill="#999" />
      <circle cx="86" cy="46" r="3" fill="#999" />
    </g>
  ),
  tree: () => (
    <g>
      <rect x="-6" y="-60" width="12" height="60" rx="3" fill="#7a4a2a" />
      <circle cx="0" cy="-74" r="30" fill="#3f9a55" />
      <circle cx="-22" cy="-60" r="20" fill="#4aa862" />
      <circle cx="22" cy="-62" r="20" fill="#358a4a" />
    </g>
  ),
  palm: () => (
    <g>
      <path d="M-4 0 Q2 -40 -2 -88 L5 -88 Q9 -40 6 0Z" fill="#8a5a33" />
      {[-60, -25, 15, 55, 95].map((a) => (
        <path key={a} d="M0 -88 Q30 -100 52 -82 Q28 -92 0 -86Z" fill="#3d9a52" transform={`rotate(${a} 0 -88)`} />
      ))}
    </g>
  ),
  house: () => (
    <g transform="translate(-40 -62)">
      <rect x="0" y="22" width="80" height="40" fill="#f1e3c6" />
      <path d="M-6 24 L40 0 L86 24Z" fill="#9aa6ad" />
      <rect x="32" y="38" width="16" height="24" fill="#7a4a2a" />
      <rect x="8" y="32" width="16" height="12" fill="#bfe3f5" />
      <rect x="56" y="32" width="16" height="12" fill="#bfe3f5" />
    </g>
  ),
  stall: () => (
    <g transform="translate(-42 -58)">
      <rect x="4" y="16" width="4" height="42" fill="#7a4a2a" />
      <rect x="76" y="16" width="4" height="42" fill="#7a4a2a" />
      <path d="M0 18 L84 18 L76 0 L8 0Z" fill="#e4572e" />
      {[8, 24, 40, 56, 72].map((x, i) => (
        <rect key={x} x={x} y="0" width="8" height="18" fill={i % 2 ? '#fff4e0' : '#e4572e'} />
      ))}
      <rect x="0" y="36" width="84" height="8" fill="#a8723f" />
      {[10, 22, 34, 50, 62, 74].map((x, i) => (
        <circle key={x} cx={x} cy="32" r="5" fill={i % 3 === 0 ? '#e23b2e' : i % 3 === 1 ? '#f2a93b' : '#4aa862'} />
      ))}
    </g>
  ),
  pot: () => (
    <g transform="translate(0 -24)">
      <ellipse cx="0" cy="6" rx="22" ry="18" fill="#3b3b3b" />
      <rect x="-24" y="-12" width="48" height="6" rx="3" fill="#555" />
      <path d="M-8 -16 q4 -8 0 -16 M4 -16 q4 -8 0 -16" stroke="#fff" strokeWidth="2.5" fill="none" opacity="0.7" strokeLinecap="round" />
      <path d="M-30 20 L-18 8 M30 20 L18 8 M0 24 L0 14" stroke="#e4572e" strokeWidth="5" strokeLinecap="round" />
    </g>
  ),
  bulb: (night) => (
    <g>
      <rect x="-2" y="-90" width="4" height="90" fill="#555" />
      <circle cx="0" cy="-94" r="9" fill={night ? '#ffe680' : '#fff8d0'} />
      {night && <circle cx="0" cy="-94" r="26" fill="#ffe680" opacity="0.28" />}
    </g>
  ),
  ball: () => (
    <g transform="translate(0 -12)">
      <circle r="12" fill="#e23b2e" />
      <path d="M-12 0 Q0 -6 12 0" stroke="#fff" strokeWidth="2" fill="none" />
    </g>
  ),
  book: () => (
    <g transform="translate(-16 -16)">
      <path d="M0 4 L16 8 L32 4 L32 24 L16 28 L0 24Z" fill="#3d5a98" />
      <path d="M2 6 L16 10 L30 6 L30 22 L16 26 L2 22Z" fill="#fff" />
      <path d="M16 10 L16 26" stroke="#ccc" />
    </g>
  ),
  phone: () => (
    <g transform="translate(-8 -30)">
      <rect width="16" height="28" rx="3" fill="#222" />
      <rect x="2" y="3" width="12" height="20" fill="#7fd3f7" />
    </g>
  ),
  goat: () => (
    <g transform="translate(-26 -40)">
      <ellipse cx="26" cy="20" rx="22" ry="12" fill="#f4efe6" />
      <circle cx="48" cy="10" r="8" fill="#f4efe6" />
      <path d="M46 3 l-4 -8 M52 3 l2 -8" stroke="#8a7a66" strokeWidth="2.5" strokeLinecap="round" />
      {[12, 20, 32, 40].map((x) => (
        <rect key={x} x={x} y="28" width="4" height="12" fill="#d8cfc0" />
      ))}
      <circle cx="51" cy="9" r="1.4" fill="#222" />
    </g>
  ),
  hen: () => (
    <g transform="translate(-16 -30)">
      <ellipse cx="16" cy="18" rx="15" ry="11" fill="#c46a2e" />
      <circle cx="28" cy="8" r="7" fill="#c46a2e" />
      <path d="M28 0 l3 -4 l2 4 l3 -3 l0 5Z" fill="#e23b2e" />
      <path d="M35 8 l6 2 l-6 2Z" fill="#f2a93b" />
      <path d="M12 28 l0 4 M20 28 l0 4" stroke="#f2a93b" strokeWidth="2" />
      <circle cx="30" cy="7" r="1.2" fill="#222" />
    </g>
  ),
  fish: () => (
    <g transform="translate(-20 -26)">
      <ellipse cx="18" cy="10" rx="18" ry="9" fill="#c9d6e3" />
      <path d="M34 10 L46 2 L46 18Z" fill="#aebfd1" />
      <circle cx="8" cy="8" r="2" fill="#222" />
    </g>
  ),
  boat: () => (
    <g transform="translate(-50 -20)">
      <path d="M0 0 L100 0 Q90 18 50 18 Q10 18 0 0Z" fill="#9a5a2e" />
      <rect x="0" y="-2" width="100" height="4" fill="#e4572e" />
    </g>
  ),
  flower: () => (
    <g>
      <path d="M0 0 L0 -26" stroke="#3f9a55" strokeWidth="3" />
      {[0, 72, 144, 216, 288].map((a) => (
        <circle key={a} cx="0" cy="-36" r="5" fill="#f06aa0" transform={`rotate(${a} 0 -30)`} />
      ))}
      <circle cx="0" cy="-30" r="4" fill="#f2c12e" />
    </g>
  ),
  drum: () => (
    <g transform="translate(-14 -34)">
      <path d="M0 4 L28 4 L22 34 L6 34Z" fill="#a0522d" />
      <ellipse cx="14" cy="4" rx="14" ry="4" fill="#f1e3c6" />
      <path d="M2 8 L24 30 M26 8 L4 30" stroke="#f1e3c6" strokeWidth="1.5" />
    </g>
  ),
  mango: () => (
    <g transform="translate(0 -12)">
      <ellipse rx="10" ry="12" fill="#f5a623" transform="rotate(-20)" />
      <path d="M2 -12 q6 -6 12 -4" stroke="#3f9a55" strokeWidth="3" fill="none" />
    </g>
  ),
  bag: () => (
    <g transform="translate(-14 -30)">
      <rect y="6" width="28" height="24" rx="4" fill="#3d5a98" />
      <path d="M7 6 Q14 -4 21 6" stroke="#2b2f4a" strokeWidth="3" fill="none" />
    </g>
  ),
};

const SKY_PROPS: Prop[] = ['sun', 'moon', 'stars', 'cloud', 'rain', 'kite'];

export function SceneArt({ scene, title }: { scene: SceneT; title?: string }) {
  const [top, bottom] = SKY[scene.time];
  const [g1, g2] = GROUND[scene.place];
  const night = scene.time === 'night';
  const props = new Set(scene.props);
  if (scene.time === 'rain') props.add('rain');
  if (scene.time === 'night') props.add('moon');
  const ground = scene.props.filter((p) => !SKY_PROPS.includes(p) && GROUND_PROPS[p]).slice(0, 3);
  const slots = [72, 330, 250];
  const kids = Math.min(3, scene.kids);
  const kidX = kids <= 0 ? [] : kids === 1 ? [170] : kids === 2 ? [150, 195] : [130, 170, 210];
  const id = `g${scene.place}${scene.time}`;
  return (
    <svg viewBox="0 0 400 240" role="img" aria-label={title ?? `A picture of the ${scene.place}`} className="scene" preserveAspectRatio="xMidYMid slice">
      <defs>
        <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={top} />
          <stop offset="1" stopColor={bottom} />
        </linearGradient>
      </defs>
      <rect width="400" height="240" fill={`url(#${id})`} />
      {props.has('sun') && !night && <circle cx="330" cy="46" r="24" fill="#ffd24a" />}
      {props.has('moon') && (
        <g>
          <circle cx="330" cy="46" r="20" fill="#fff6d0" />
          <circle cx="340" cy="40" r="18" fill={top} />
        </g>
      )}
      {(props.has('stars') || night) &&
        [
          [40, 30],
          [90, 60],
          [150, 24],
          [220, 50],
          [270, 20],
          [380, 70],
        ].map(([x, y]) => <circle key={`${x}`} cx={x} cy={y} r="1.8" fill="#fff" opacity={night ? 0.9 : 0.4} />)}
      {props.has('cloud') && (
        <g fill="#fff" opacity="0.92">
          <ellipse cx="110" cy="50" rx="34" ry="14" />
          <ellipse cx="132" cy="40" rx="22" ry="14" />
        </g>
      )}
      {props.has('kite') && (
        <g>
          <path d="M240 30 L262 54 L240 80 L218 54Z" fill="#e4572e" />
          <path d="M240 30 L240 80 M218 54 L262 54" stroke="#fff4e0" strokeWidth="2" />
          <path d="M240 80 Q220 120 190 150" stroke="#555" strokeWidth="1.2" fill="none" />
        </g>
      )}
      <path d={`M0 168 Q100 156 200 164 T400 160 L400 240 L0 240Z`} fill={g1} />
      <path d={`M0 200 Q120 190 220 198 T400 194 L400 240 L0 240Z`} fill={g2} opacity="0.7" />
      {scene.place === 'beach' && <path d="M0 150 Q200 140 400 150 L400 168 Q200 160 0 168Z" fill="#5bb8d6" />}
      {ground.map((p, i) => (
        <g key={p} transform={`translate(${slots[i]} 196)`}>
          {GROUND_PROPS[p]?.(night)}
        </g>
      ))}
      {kidX.map((x, k) => (
        <Kid key={k} x={x} k={k + scene.props.length} night={night} />
      ))}
      {props.has('rain') && (
        <g stroke="#e8f2ff" strokeWidth="1.6" opacity="0.8" strokeLinecap="round">
          {Array.from({ length: 34 }, (_, i) => {
            const x = (i * 53) % 400;
            const y = (i * 37) % 200;
            return <path key={i} d={`M${x} ${y} l-5 12`} />;
          })}
        </g>
      )}
      {scene.time === 'harmattan' && <rect width="400" height="240" fill="#f0dcb6" opacity="0.32" />}
      {night && <rect width="400" height="240" fill="#0b1030" opacity="0.18" />}
    </svg>
  );
}
