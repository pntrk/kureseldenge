import { geoNaturalEarth1, geoPath, type GeoPermissibleObjects } from 'd3-geo';
import { select } from 'd3-selection';
import { zoom, zoomIdentity, type ZoomTransform } from 'd3-zoom';
import type { GameState } from '../sim/types';
import { invertClick, pickCountry, type MapCountry } from './geo';

const COLORS = {
  background: '#0b1622',
  ocean: '#10243a',
  country: '#3d5166',
  unplayable: '#262d35',
  player: '#e3a63b',
  border: '#0b1622',
  selected: '#f4f1ea',
};

const SPHERE: GeoPermissibleObjects = { type: 'Sphere' };

export function createMapView(
  canvas: HTMLCanvasElement,
  map: MapCountry[],
  opts: { onSelect(id: string): void },
): { render(state: GameState, selectedId: string | null): void } {
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D desteklenmiyor');
  const projection = geoNaturalEarth1();
  let transform: ZoomTransform = zoomIdentity;
  let paths: Path2D[] = [];
  let sphere = new Path2D();
  let current: { state: GameState; selectedId: string | null } | null = null;

  const zoomBehavior = zoom<HTMLCanvasElement, unknown>()
    .scaleExtent([1, 12])
    .on('zoom', (event: { transform: ZoomTransform }) => {
      transform = event.transform;
      draw();
    });
  select(canvas).call(zoomBehavior);

  function resize(): void {
    const dpr = window.devicePixelRatio || 1;
    const w = canvas.clientWidth;
    const h = canvas.clientHeight;
    if (w === 0 || h === 0) return;
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    projection.fitSize([w, h], SPHERE);
    const toPath = geoPath(projection);
    sphere = new Path2D(toPath(SPHERE) ?? '');
    paths = map.map((m) => new Path2D(toPath(m.feature) ?? ''));
    zoomBehavior.translateExtent([[0, 0], [w, h]]).extent([[0, 0], [w, h]]);
    draw();
  }

  function draw(): void {
    if (!current || !ctx) return;
    const { state, selectedId } = current;
    const dpr = window.devicePixelRatio || 1;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = COLORS.background;
    ctx.fillRect(0, 0, canvas.clientWidth, canvas.clientHeight);
    ctx.translate(transform.x, transform.y);
    ctx.scale(transform.k, transform.k);
    ctx.fillStyle = COLORS.ocean;
    ctx.fill(sphere);

    ctx.lineWidth = 0.5 / transform.k;
    ctx.strokeStyle = COLORS.border;
    map.forEach((m, i) => {
      ctx.fillStyle = m.countryId === null ? COLORS.unplayable : m.countryId === state.playerId ? COLORS.player : COLORS.country;
      ctx.fill(paths[i]);
      ctx.stroke(paths[i]);
    });

    if (selectedId) {
      ctx.lineWidth = 2 / transform.k;
      ctx.strokeStyle = COLORS.selected;
      map.forEach((m, i) => {
        if (m.countryId === selectedId) ctx.stroke(paths[i]);
      });
    }
  }

  // d3-zoom, sürüklemeden sonra gelen tıklamayı bastırır; burada yalnızca gerçek tıklamalar işlenir.
  canvas.addEventListener('click', (event) => {
    const [x, y] = transform.invert([event.offsetX, event.offsetY]);
    const id = pickCountry(map, invertClick(projection, [x, y]));
    if (id) opts.onSelect(id);
  });

  new ResizeObserver(resize).observe(canvas);

  return {
    render(state, selectedId) {
      current = { state, selectedId };
      if (paths.length === 0) resize();
      else draw();
    },
  };
}
