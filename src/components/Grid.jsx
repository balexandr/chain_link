import { useRef, useCallback, useEffect } from 'react';
import { endsAt, extendPath } from '../utils/game';
import styles from './Grid.module.css';

function cellKey([r, c]) {
  return `${r},${c}`;
}

export default function Grid({ puzzle, path, gameStatus, onPathChange, onSubmit, onReset }) {
  const { grid, start, end } = puzzle;
  const [sr, sc] = start;
  const [er, ec] = end;
  const rows = grid.length;
  const cols = grid[0].length;

  const drawingRef = useRef(false);
  const gridRef = useRef(null);

  const won = gameStatus === 'won';

  const cellFromPoint = useCallback((x, y) => {
    const el = document.elementFromPoint(x, y);
    if (!el) return null;
    const cell = el.closest('[data-row]');
    if (!cell) return null;
    return [parseInt(cell.dataset.row), parseInt(cell.dataset.col)];
  }, []);

  // Latest path, kept in a ref so pointer handlers can read and extend it
  // without state updater functions. Side effects (submit, reset) must not
  // run inside an updater: StrictMode calls updaters twice in dev.
  const pathRef = useRef(path);
  pathRef.current = path;

  const updatePath = useCallback((next) => {
    pathRef.current = next;
    onPathChange(next);
  }, [onPathChange]);

  const handlePointerDown = useCallback((e, r, c) => {
    if (won) return;
    if (r !== sr || c !== sc) return;
    e.preventDefault();
    drawingRef.current = true;
    updatePath([[r, c]]);
  }, [won, sr, sc, updatePath]);

  const handlePointerMove = useCallback((e) => {
    if (!drawingRef.current || won) return;
    e.preventDefault();
    const point = e.touches ? e.touches[0] : e;
    const pos = cellFromPoint(point.clientX, point.clientY);
    if (!pos) return;
    const next = extendPath(pathRef.current, pos);
    if (next !== pathRef.current) updatePath(next);
  }, [won, cellFromPoint, updatePath]);

  const handlePointerUp = useCallback((e) => {
    if (!drawingRef.current) return;
    drawingRef.current = false;
    e.preventDefault();
    const current = pathRef.current;
    if (current.length === 0) return;
    if (endsAt(current, [er, ec])) {
      onSubmit(current);
    } else {
      pathRef.current = [];
      onReset();
    }
  }, [er, ec, onSubmit, onReset]);

  useEffect(() => {
    const el = gridRef.current;
    if (!el) return;
    el.addEventListener('touchmove', handlePointerMove, { passive: false });
    el.addEventListener('touchend', handlePointerUp, { passive: false });
    window.addEventListener('mousemove', handlePointerMove);
    window.addEventListener('mouseup', handlePointerUp);
    return () => {
      el.removeEventListener('touchmove', handlePointerMove);
      el.removeEventListener('touchend', handlePointerUp);
      window.removeEventListener('mousemove', handlePointerMove);
      window.removeEventListener('mouseup', handlePointerUp);
    };
  }, [handlePointerMove, handlePointerUp]);

  const handleStart = (e) => {
    const cell = e.target.closest('[data-row]');
    if (cell) handlePointerDown(e, parseInt(cell.dataset.row), parseInt(cell.dataset.col));
  };

  // SVG coordinates are percentages, one cell = 100 / size.
  const cellW = 100 / cols;
  const cellH = 100 / rows;

  // cell key -> position in the current path
  const pathIndex = new Map(path.map((pos, i) => [cellKey(pos), i]));

  return (
    <div className={styles.boardFrame} data-board>
      {/* Corner rune decorations */}
      <span className={`${styles.corner} ${styles.tl}`} aria-hidden="true">◈</span>
      <span className={`${styles.corner} ${styles.tr}`} aria-hidden="true">◈</span>
      <span className={`${styles.corner} ${styles.bl}`} aria-hidden="true">◈</span>
      <span className={`${styles.corner} ${styles.br}`} aria-hidden="true">◈</span>

      <div
        className={styles.gridWrap}
        ref={gridRef}
        onMouseDown={handleStart}
        onTouchStart={handleStart}
      >
        <svg className={styles.pathSvg} aria-hidden="true">
          {path.slice(1).map(([r2, c2], i) => {
            const [r1, c1] = path[i];
            return (
              <line
                key={`${i + 1}`}
                x1={`${(c1 + 0.5) * cellW}%`} y1={`${(r1 + 0.5) * cellH}%`}
                x2={`${(c2 + 0.5) * cellW}%`} y2={`${(r2 + 0.5) * cellH}%`}
                className={`${styles.pathLine} ${won ? styles.pathLineWon : ''}`}
              />
            );
          })}
        </svg>

        <div
          className={styles.grid}
          style={{ gridTemplateColumns: `repeat(${cols}, 1fr)`, gridTemplateRows: `repeat(${rows}, 1fr)` }}
        >
          {grid.map((row, r) =>
            row.map((word, c) => {
              const isStart = r === sr && c === sc;
              const isEnd = r === er && c === ec;
              const idx = pathIndex.get(cellKey([r, c]));
              const inPath = idx !== undefined;

              let cellClass = styles.cell;
              if (isStart) cellClass += ` ${styles.cellStart}`;
              else if (isEnd) cellClass += ` ${styles.cellEnd}`;
              if (inPath && !isStart && !isEnd) cellClass += ` ${styles.cellPath}`;
              if (inPath && won) cellClass += ` ${styles.cellWon}`;

              return (
                <div
                  key={`${r}-${c}`}
                  className={cellClass}
                  data-row={r}
                  data-col={c}
                  style={inPath ? { animationDelay: `${idx * (won ? 55 : 30)}ms` } : undefined}
                >
                  <span className={styles.cellWord}>{word}</span>
                  {isStart && <span className={styles.cellBadge} style={{ color: 'var(--start)' }}>START</span>}
                  {isEnd && <span className={styles.cellBadge} style={{ color: 'var(--end)' }}>END</span>}
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
