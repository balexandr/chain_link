const STEEL = '#94a3b8';
const GOLD = '#d4af37';

// Steel chain of dots; the last link gets a gold glint (matches favicon).
export function GameLogo() {
  const grid = [
    [6,6],[24,6],[42,6],
    [6,24],[24,24],[42,24],
    [6,42],[24,42],[42,42],
  ];
  const path = [[6,6],[24,6],[42,6],[42,24],[42,42],[24,42]];
  const inPath = new Set(path.map(([x,y]) => `${x},${y}`));
  const [endX, endY] = path[path.length - 1];

  return (
    <svg viewBox="0 0 48 48" width="24" height="24" aria-hidden="true" style={{ flexShrink: 0 }}>
      {path.slice(0, -1).map(([x1,y1], i) => {
        const [x2,y2] = path[i + 1];
        return (
          <line key={i} x1={x1} y1={y1} x2={x2} y2={y2}
            stroke={STEEL} strokeWidth="2.5" strokeLinecap="round" />
        );
      })}
      {grid.map(([cx,cy]) => (
        <circle key={`${cx},${cy}`} cx={cx} cy={cy}
          r={inPath.has(`${cx},${cy}`) ? 5 : 3.5}
          fill={cx === endX && cy === endY ? GOLD : inPath.has(`${cx},${cy}`) ? STEEL : 'rgba(148,163,184,0.25)'} />
      ))}
    </svg>
  );
}
