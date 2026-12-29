import { forceCollide, forceLink, forceManyBody, forceSimulation, forceX, forceY } from "d3-force";
import type { SimulationNodeDatum } from "d3-force";
import type { Connection } from "./types";

export type Point = { x: number; y: number };
type Node = SimulationNodeDatum & { id: string };

/** Place books so connected ones sit near each other, filling the space given. */
export function layout(ids: string[], links: Connection[], w: number, h: number): Map<string, Point> {
  // Small webs get many tries, keeping the least tangled. Big ones get one, for speed.
  const tries = ids.length <= 25 ? 300 : 1;
  let best = attempt(ids, links, w, h, 0), low = tries > 1 ? tangle(best, links, w, h) : 0;
  for (let i = 1; i < tries && low > 0; i++) {
    const next = attempt(ids, links, w, h, i), t = tangle(next, links, w, h);
    if (t < low) [best, low] = [next, t];
  }
  return best;
}

function attempt(ids: string[], links: Connection[], w: number, h: number, seed: number): Map<string, Point> {
  // Fixed seeds, so the same books always land in the same places.
  let r = seed * 7919 + 1;
  const random = () => (r = (r * 16807) % 2147483647) / 2147483647 - 0.5;
  const nodes: Node[] = ids.map((id) => (seed ? { id, x: random() * w, y: random() * h } : { id }));
  forceSimulation(nodes)
    .force("link", forceLink<Node, { source: string; target: string }>(links.map((c) => ({ source: c.a, target: c.b }))).id((n) => n.id).distance(130))
    .force("charge", forceManyBody().strength(-500))
    .force("collide", forceCollide(62))
    .force("x", forceX(0).strength(0.08 * Math.max(1, h / w)))
    .force("y", forceY(0).strength(0.08 * Math.max(1, w / h)))
    .stop()
    .tick(120);

  const xs = nodes.map((n) => n.x!), ys = nodes.map((n) => n.y!);
  const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  const pad = { x: 62, top: 44, bottom: 72 };
  return new Map(nodes.map((n) => [n.id, {
    x: pad.x + (x1 > x0 ? (n.x! - x0) / (x1 - x0) : 0.5) * (w - pad.x * 2),
    y: pad.top + (y1 > y0 ? (n.y! - y0) / (y1 - y0) : 0.5) * (h - pad.top - pad.bottom),
  }]));
}

/** Count what makes a web hard to read: crossed strings, strings behind books, crowded books. */
function tangle(at: Map<string, Point>, links: Connection[], w: number, h: number): number {
  const side = (p: Point, q: Point, r: Point) => Math.sign((q.x - p.x) * (r.y - p.y) - (q.y - p.y) * (r.x - p.x));
  let bad = 0;
  links.forEach((l, i) => {
    const a = at.get(l.a)!, b = at.get(l.b)!;
    // Too short for a label. Matters most on the most surprising strings.
    if (Math.abs(a.x - b.x) < 160 && Math.abs(a.y - b.y) < 148) bad += 0.5 + 2.5 * l.score ** 2;
    for (const m of links.slice(i + 1)) {
      if ([m.a, m.b].some((id) => id === l.a || id === l.b)) continue;
      const c = at.get(m.a)!, d = at.get(m.b)!;
      if (side(a, b, c) !== side(a, b, d) && side(c, d, a) !== side(c, d, b)) bad += 2;
    }
    for (const [id, p] of at) {
      if (id === l.a || id === l.b) continue;
      const len2 = (b.x - a.x) ** 2 + (b.y - a.y) ** 2 || 1;
      const t = Math.max(0, Math.min(1, ((p.x - a.x) * (b.x - a.x) + (p.y + 12 - a.y) * (b.y - a.y)) / len2));
      if (Math.hypot(a.x + t * (b.x - a.x) - p.x, a.y + t * (b.y - a.y) - p.y - 12) < 42) bad += 2;
    }
  });
  const spots = [...at.values()];
  spots.forEach((p, i) => {
    if (p.x > w - 175 && p.y > h - 135) bad += 12; // under the zoom buttons
    for (const q of spots.slice(i + 1)) if (Math.abs(p.x - q.x) < 112 && Math.abs(p.y - q.y) < 100) bad += 3;
  });
  return bad;
}
