// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach } from 'vitest';
import { StrictMode, useState } from 'react';
import { render, fireEvent, cleanup } from '@testing-library/react';
import Grid from './Grid';

const puzzle = {
  grid: [['FIRE', 'PLACE'], ['DOOR', 'MAT']],
  start: [0, 0],
  end: [1, 1],
  connections: [['FIRE', 'PLACE'], ['PLACE', 'MAT']],
};

function Harness({ onSubmit, onReset }) {
  const [path, setPath] = useState([]);
  return (
    <Grid puzzle={puzzle} path={path} gameStatus="playing" onPathChange={setPath}
      onSubmit={onSubmit} onReset={() => { onReset(); setPath([]); }} />
  );
}

function drag(container, cells) {
  const el = (r, c) => container.querySelector(`[data-row="${r}"][data-col="${c}"]`);
  fireEvent.mouseDown(el(...cells[0]));
  for (const [r, c] of cells.slice(1)) {
    document.elementFromPoint = () => el(r, c);
    fireEvent.mouseMove(window, { clientX: 1, clientY: 1 });
  }
  fireEvent.mouseUp(window);
}

describe('Grid drag', () => {
  afterEach(cleanup);

  it('submits exactly once under StrictMode', () => {
    const onSubmit = vi.fn();
    const onReset = vi.fn();
    const { container } = render(<StrictMode><Harness onSubmit={onSubmit} onReset={onReset} /></StrictMode>);
    drag(container, [[0, 0], [0, 1], [1, 1]]);
    expect(onSubmit).toHaveBeenCalledTimes(1);
    expect(onSubmit).toHaveBeenCalledWith([[0, 0], [0, 1], [1, 1]]);
    expect(onReset).not.toHaveBeenCalled();
  });

  it('resets exactly once when released short of END', () => {
    const onSubmit = vi.fn();
    const onReset = vi.fn();
    const { container } = render(<StrictMode><Harness onSubmit={onSubmit} onReset={onReset} /></StrictMode>);
    drag(container, [[0, 0], [0, 1]]);
    expect(onReset).toHaveBeenCalledTimes(1);
    expect(onSubmit).not.toHaveBeenCalled();
  });
});
