import * as THREE from 'three';

export type WorldMarkerKind =
  | 'question'
  | 'exclaim'
  | 'key'
  | 'camera'
  | 'radio'
  | 'dms'
  | 'commander'
  | 'escort_follow'
  | 'escort_hold'
  | 'escort_exposed'
  | 'escort_spotted';

export interface WorldMarkerItem {
  id: string;
  kind: WorldMarkerKind;
  x: number;
  y: number;
  z: number;
  opacity: number;
  scale?: number;
  label?: string;
}

export interface WorldMarkersOverlayController {
  render(
    items: readonly WorldMarkerItem[],
    camera: THREE.Camera,
    viewportWidth: number,
    viewportHeight: number,
  ): void;
  dispose(): void;
}

const KEY_SVG = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="8" cy="12" r="4"/><path d="M12 12h9M17 12v3.5M20 12v2.5"/></svg>`;
const CAM_SVG = `<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><rect x="3" y="7" width="12" height="10" rx="1.5"/><path d="M15 10l6-3v10l-6-3z"/></svg>`;
const RADIO_SVG = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><rect x="6" y="9" width="8" height="11" rx="1" fill="currentColor" stroke="none"/><path d="M9 9V4"/><path d="M17 7.5a5 5 0 0 1 0 7"/><path d="M19.8 5a8.5 8.5 0 0 1 0 12"/></svg>`;
const CMD_SVG = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 13l7-6 7 6"/><path d="M5 18l7-6 7 6"/></svg>`;

function buildInnerMarkup(kind: WorldMarkerKind, label?: string): { cls: string; html: string } {
  switch (kind) {
    case 'question':
      return { cls: 'world-marker-badge world-marker-badge--question', html: '?' };
    case 'exclaim':
      return { cls: 'world-marker-badge world-marker-badge--exclaim', html: '!' };
    case 'key':
      return { cls: 'world-marker-badge world-marker-badge--key', html: KEY_SVG };
    case 'camera':
      return { cls: 'world-marker-badge world-marker-badge--camera', html: CAM_SVG };
    case 'radio':
      return { cls: 'world-marker-badge world-marker-badge--radio', html: RADIO_SVG };
    case 'dms':
      return { cls: 'world-marker-badge world-marker-badge--dms', html: 'DMS' };
    case 'commander':
      return { cls: 'world-marker-badge world-marker-badge--commander', html: CMD_SVG };
    case 'escort_follow':
      return {
        cls: 'world-marker-pill world-marker-pill--follow',
        html: label ?? 'FOLLOW',
      };
    case 'escort_hold':
      return {
        cls: 'world-marker-pill world-marker-pill--hold',
        html: label ?? 'HOLD · CONCEALED',
      };
    case 'escort_exposed':
      return {
        cls: 'world-marker-pill world-marker-pill--exposed',
        html: label ?? 'HOLD · EXPOSED',
      };
    case 'escort_spotted':
      return {
        cls: 'world-marker-pill world-marker-pill--spotted',
        html: label ?? 'SPOTTED !',
      };
  }
}

export function createWorldMarkersOverlay(
  container: HTMLElement,
): WorldMarkersOverlayController {
  if (typeof document === 'undefined') {
    return {
      render() {},
      dispose() {},
    };
  }

  const layer = document.createElement('div');
  layer.className = 'world-markers-layer';
  layer.setAttribute('aria-hidden', 'true');
  container.appendChild(layer);

  const pool = new Map<
    string,
    {
      el: HTMLElement;
      inner: HTMLElement;
      key: string;
      lastDisplay: string;
      lastOpacity: string;
      lastTransform: string;
    }
  >();
  const projected = new THREE.Vector3();

  return {
    render(items, camera, viewportWidth, viewportHeight) {
      const seen = new Set<string>();
      const canProject = viewportWidth > 0 && viewportHeight > 0;

      if (canProject) {
        for (const item of items) {
          if (item.opacity <= 0.03) continue;
          projected.set(item.x, item.y, item.z).project(camera);
          if (projected.z < -1 || projected.z > 1) continue;
          const sx = (projected.x * 0.5 + 0.5) * viewportWidth;
          const sy = (-projected.y * 0.5 + 0.5) * viewportHeight;
          if (sx < -60 || sx > viewportWidth + 60 || sy < -60 || sy > viewportHeight + 60) {
            continue;
          }

          seen.add(item.id);
          let slot = pool.get(item.id);
          if (!slot) {
            const el = document.createElement('div');
            el.className = 'world-marker-item';
            const inner = document.createElement('div');
            el.appendChild(inner);
            layer.appendChild(el);
            slot = {
              el,
              inner,
              key: '',
              lastDisplay: '',
              lastOpacity: '',
              lastTransform: '',
            };
            pool.set(item.id, slot);
          }

          const contentKey = `${item.kind}:${item.label ?? ''}`;
          if (slot.key !== contentKey) {
            const markup = buildInnerMarkup(item.kind, item.label);
            slot.inner.className = markup.cls;
            slot.inner.innerHTML = markup.html;
            slot.key = contentKey;
          }

          const sc = item.scale ?? 1;
          const opacityStr = Math.max(0, Math.min(1, item.opacity)).toFixed(2);
          const transformStr = `translate3d(${sx.toFixed(1)}px, ${sy.toFixed(1)}px, 0) translate(-50%, -100%) scale(${sc.toFixed(2)})`;
          if (slot.lastDisplay !== 'flex') {
            slot.el.style.display = 'flex';
            slot.lastDisplay = 'flex';
          }
          if (slot.lastOpacity !== opacityStr) {
            slot.el.style.opacity = opacityStr;
            slot.lastOpacity = opacityStr;
          }
          if (slot.lastTransform !== transformStr) {
            slot.el.style.transform = transformStr;
            slot.lastTransform = transformStr;
          }
        }
      }

      for (const [id, slot] of pool) {
        if (!seen.has(id) && slot.lastDisplay !== 'none') {
          slot.el.style.display = 'none';
          slot.lastDisplay = 'none';
        }
      }
    },

    dispose() {
      pool.clear();
      layer.remove();
    },
  };
}
