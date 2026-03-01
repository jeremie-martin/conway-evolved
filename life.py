"""
Conway's Game of Life — terminal edition.

Run it and watch the gliders fly.
Press Ctrl+C to quit.
"""

import os
import random
import sys
import time

ALIVE = "█"
DEAD = " "
FPS = 12


def make_grid(rows, cols, density=0.3):
    return [[random.random() < density for _ in range(cols)] for _ in range(rows)]


def neighbors(grid, r, c, rows, cols):
    count = 0
    for dr in (-1, 0, 1):
        for dc in (-1, 0, 1):
            if dr == 0 and dc == 0:
                continue
            nr, nc = (r + dr) % rows, (c + dc) % cols
            count += grid[nr][nc]
    return count


def step(grid, rows, cols):
    new = [[False] * cols for _ in range(rows)]
    for r in range(rows):
        for c in range(cols):
            n = neighbors(grid, r, c, rows, cols)
            if grid[r][c]:
                new[r][c] = n in (2, 3)
            else:
                new[r][c] = n == 3
    return new


def render(grid, gen, population):
    lines = [f" gen {gen}  pop {population}"]
    for row in grid:
        lines.append("".join(ALIVE if cell else DEAD for cell in row))
    return "\n".join(lines)


def main():
    try:
        size = os.get_terminal_size()
        cols = size.columns - 1
        rows = size.lines - 3
    except OSError:
        cols, rows = 60, 30

    rows = max(rows, 5)
    cols = max(cols, 10)

    grid = make_grid(rows, cols)
    gen = 0

    # hide cursor
    sys.stdout.write("\033[?25l")
    sys.stdout.flush()

    try:
        while True:
            population = sum(sum(row) for row in grid)
            frame = render(grid, gen, population)
            sys.stdout.write(f"\033[H\033[J{frame}")
            sys.stdout.flush()
            time.sleep(1.0 / FPS)
            grid = step(grid, rows, cols)
            gen += 1
    except KeyboardInterrupt:
        pass
    finally:
        # show cursor again
        sys.stdout.write("\033[?25l\033[?25h\n")
        sys.stdout.flush()
        print(f"Ran for {gen} generations. Bye!")


if __name__ == "__main__":
    main()
