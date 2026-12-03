import type { GeoPoint } from "@/lib/place";

// OpenStreetMap's standard tiles. They're light, so the `map-tiles` class in
// globals.css turns them dark and tints them toward the wallpaper's night
// blue. Free with attribution and light use:
// https://operations.osmfoundation.org/policies/tiles/
const TILE_URL = "https://tile.openstreetmap.org";
const TILE = 256;
const ZOOM = 15;

// The map is at most this big, and the point sits in its centre. Only the
// tiles that can show inside it are loaded: up to 4 × 2.
const MAX_WIDTH = 720;
const HEIGHT = 144;

type MiniMapProps = GeoPoint & { place: string | null; org: string };

/**
 * A small dark map with a pin on the job's location. Clicking it opens the
 * spot in Google Maps.
 */
export default function MiniMap({ lat, lng, place, org }: MiniMapProps) {
  const { x, y } = toWorldPixels(lat, lng, ZOOM);
  const label = place ? `${org}, ${place}` : org;

  return (
    <figure className="mt-4">
      <div className="relative overflow-hidden rounded-xl border border-line bg-card" style={{ height: HEIGHT }}>
        <a
          href={`https://www.google.com/maps/search/?api=1&query=${lat},${lng}`}
          target="_blank"
          rel="noreferrer"
          aria-label={`Show ${label} in Google Maps`}
          className="group absolute inset-0"
        >
          {tilesAround(x, y).map((tile) => (
            // Plain img: the tiles are already the right size, and next/image
            // would proxy every tile through the server.
            // eslint-disable-next-line @next/next/no-img-element
            <img
              key={`${tile.x}-${tile.y}`}
              src={`${TILE_URL}/${ZOOM}/${tile.x}/${tile.y}.png`}
              alt=""
              width={TILE}
              height={TILE}
              loading="lazy"
              draggable={false}
              className="map-tiles absolute max-w-none select-none transition-transform duration-700 ease-out group-hover:scale-[1.04]"
              style={{
                left: `calc(50% + ${tile.x * TILE - x}px)`,
                top: `calc(50% + ${tile.y * TILE - y}px)`,
                transformOrigin: `${x - tile.x * TILE}px ${y - tile.y * TILE}px`,
              }}
            />
          ))}

          <Pin />
        </a>

        <p className="absolute right-0 bottom-0 rounded-tl-md bg-black/55 px-1.5 py-0.5 text-[10px] text-faint">
          ©{" "}
          <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer" className="hover:text-fg">
            OpenStreetMap
          </a>
        </p>
      </div>

      <figcaption className="mt-2 flex items-center gap-1.5 text-sm text-muted">
        <PinIcon />
        {place ?? `${lat.toFixed(4)}° N, ${lng.toFixed(4)}° E`}
      </figcaption>
    </figure>
  );
}

/** A dot in the accent colour with a slow ripple, centred on the point. */
function Pin() {
  return (
    <span className="pointer-events-none absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2">
      <span className="absolute inset-0 animate-ping rounded-full bg-accent/60 [animation-duration:2.4s] motion-reduce:hidden" />
      <span className="relative block size-3 rounded-full border-2 border-white bg-accent shadow-[0_0_12px_2px_var(--accent)]" />
    </span>
  );
}

function PinIcon() {
  return (
    <svg viewBox="0 0 16 16" className="size-3.5 shrink-0 text-accent" aria-hidden="true">
      <path
        fill="currentColor"
        d="M8 1.5a4.5 4.5 0 0 0-4.5 4.5c0 3.2 4.5 8.5 4.5 8.5s4.5-5.3 4.5-8.5A4.5 4.5 0 0 0 8 1.5zm0 6.25A1.75 1.75 0 1 1 8 4.25a1.75 1.75 0 0 1 0 3.5z"
      />
    </svg>
  );
}

/** The point's position in pixels on the whole map at this zoom (Web Mercator). */
function toWorldPixels(lat: number, lng: number, zoom: number) {
  const size = TILE * 2 ** zoom;
  const sin = Math.sin((lat * Math.PI) / 180);
  return {
    x: ((lng + 180) / 360) * size,
    y: (0.5 - Math.log((1 + sin) / (1 - sin)) / (4 * Math.PI)) * size,
  };
}

/** The tiles that cover a MAX_WIDTH × HEIGHT box centred on the point. */
function tilesAround(x: number, y: number) {
  const tiles: { x: number; y: number }[] = [];
  for (let ty = Math.floor((y - HEIGHT / 2) / TILE); ty <= Math.floor((y + HEIGHT / 2) / TILE); ty++) {
    for (let tx = Math.floor((x - MAX_WIDTH / 2) / TILE); tx <= Math.floor((x + MAX_WIDTH / 2) / TILE); tx++) {
      tiles.push({ x: tx, y: ty });
    }
  }
  return tiles;
}
