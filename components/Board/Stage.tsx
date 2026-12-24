import type { SceneId, Shape } from '../../lib/board/play';
import { drawScene } from './markup';
import styles from './Board.module.css';

/**
 * The still version of a scene, in a box that also tells the WebGL version where
 * the scene goes. The drawing is made on the server and left alone afterwards, so
 * the browser never downloads or runs the code that draws it.
 */
export default function Stage({ scene, className }: { scene: SceneId; className: string }) {
  return (
    <>
      <Drawing scene={scene} shape="wide" className={className} />
      <Drawing scene={scene} shape="narrow" className={className} />
    </>
  );
}

function Drawing({ scene, shape, className }: { scene: SceneId; shape: Shape; className: string }) {
  const { markup, viewBox } = drawScene(scene, shape);
  return (
    <svg
      className={`${styles.stage} ${styles[shape]} ${className}`}
      data-scene={scene}
      data-shape={shape}
      viewBox={viewBox}
      aria-hidden="true"
      suppressHydrationWarning
      dangerouslySetInnerHTML={{ __html: markup }}
    />
  );
}
