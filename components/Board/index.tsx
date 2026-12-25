import dynamic from 'next/dynamic';
import { useLive } from './useLive';

const Board3D = dynamic(() => import('./Board3D'), { ssr: false });

export default function Board() {
  const [live, onLost] = useLive();
  return live ? <Board3D onLost={onLost} /> : null;
}
