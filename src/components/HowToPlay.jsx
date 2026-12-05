import Tutorial from './Tutorial';
import styles from './HowToPlay.module.css';

// 3x3 word grid; path FIRE > PLACE > MAT (FIREPLACE, PLACEMAT).
const WORDS = ['FIRE', 'PLACE', 'SUN', 'DOG', 'MAT', 'CUP', 'BOX', 'TOP', 'HAT'];
const PATH = [0, 1, 4];

function PathDemo() {
  return (
    <div className={styles.grid}>
      {WORDS.map((w, i) => {
        const step = PATH.indexOf(i);
        const cls = [styles.cell];
        if (i === 0) cls.push(styles.start);
        if (i === 4) cls.push(styles.end);
        if (step >= 0) cls.push(styles.lit);
        return (
          <span key={w} className={cls.join(' ')} style={{ '--d': `${0.4 + step * 0.45}s` }}>
            {w}
            {i === 0 && <small>START</small>}
            {i === 4 && <small>END</small>}
          </span>
        );
      })}
    </div>
  );
}

function Pairs() {
  const pairs = [['FIRE', 'PLACE'], ['PLACE', 'MAT']];
  return (
    <div className={styles.pairs}>
      {pairs.map(([a, b], i) => (
        <div key={a + b} className={styles.pair} style={{ '--d': `${i * 1.2}s` }}>
          <span className={`${styles.chip} ${styles.left}`}>{a}</span>
          <span className={`${styles.chip} ${styles.right}`}>{b}</span>
          <span className={styles.joined}>{a + b}</span>
        </div>
      ))}
    </div>
  );
}

function Directions() {
  const ok = 'M0,-30 L0,-50 M0,30 L0,50 M-30,0 L-50,0 M30,0 L50,0';
  return (
    <svg viewBox="-70 -70 140 140" className={styles.dirs} aria-hidden="true">
      <path d={ok} className={styles.arrowOk} />
      {[[0, -1], [0, 1], [-1, 0], [1, 0]].map(([dx, dy]) => (
        <path key={`${dx}${dy}`} className={styles.headOk} d={`M${dx * 50 + dy * 6},${dy * 50 + dx * 6} L${dx * 58},${dy * 58} L${dx * 50 - dy * 6},${dy * 50 - dx * 6}`} />
      ))}
      <g className={styles.diag}>
        <path d="M24,-24 L44,-44" />
        <path d="M34,-46 L46,-46 L46,-34" />
        <path className={styles.cross} d="M25,-45 L45,-25 M25,-25 L45,-45" />
      </g>
      <rect x="-22" y="-22" width="44" height="44" rx="9" className={styles.center} />
    </svg>
  );
}

export default function HowToPlay({ onClose }) {
  const cards = [
    { demo: <PathDemo />, title: 'START to END', text: 'Drag a path from green START to red END.' },
    { demo: <Pairs />, title: 'Every step is a word', text: 'FIRE + PLACE = FIREPLACE. Every link has to work.' },
    { demo: <Directions />, title: 'No diagonals', text: 'Up, down, left, right. Lift your finger and it resets.' },
  ];
  return <Tutorial cards={cards} onClose={onClose} />;
}
