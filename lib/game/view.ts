// How the court is seen. Flat, it is a side view in metres; in depth, the same view
// is a window that the eye looks through. The window is the plane the ball flies in,
// so a point on it is at the same pixel wherever the eye goes. Aiming relies on it.

/** The slice of the world that must always be on screen, in metres. */
const VIEW = { left: -0.85, right: 6.7, floor: 0.7, top: 4.7 };

export type Camera = {
  w: number;
  h: number;
  scale: number;
  originX: number;
  groundY: number;
  x: (m: number) => number;
  y: (m: number) => number;
};

export function makeCamera(w: number, h: number): Camera {
  const width = VIEW.right - VIEW.left;
  const scale = Math.min(w / width, h / (VIEW.floor + VIEW.top));
  const originX = (w - width * scale) / 2 - VIEW.left * scale;
  // Spare height on tall screens goes mostly to the sky, a little to the floor.
  const spare = h - (VIEW.floor + VIEW.top) * scale;
  const groundY = h - VIEW.floor * scale - spare * 0.28;
  return { w, h, scale, originX, groundY, x: (m) => originX + m * scale, y: (m) => groundY - m * scale };
}

export type Eye = { x: number; y: number; z: number };

/** Edges of the frustum at `near` for an eye looking straight ahead through the window. */
export function frustum({ w, h, scale, originX, groundY }: Camera, eye: Eye, near: number) {
  const k = near / eye.z;
  return {
    left: (-originX / scale - eye.x) * k,
    right: ((w - originX) / scale - eye.x) * k,
    top: (groundY / scale - eye.y) * k,
    bottom: ((groundY - h) / scale - eye.y) * k,
  };
}
