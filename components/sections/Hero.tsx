import Stage from '../Board/Stage';
import PlayerCard from '../PlayerCard';
import { site } from '../../lib/content';
import styles from './Hero.module.css';

export default function Hero() {
  const { headline, sub, button } = site.hero;
  return (
    <div className={`painted ${styles.hero}`} data-court="hero">
      <h1 className={styles.headline} data-calm>
        {headline}
      </h1>
      <div className={styles.card}>
        <Stage scene="hero" className={styles.stage} />
        <PlayerCard />
      </div>
      <div className={styles.intro} data-calm>
        <p>{sub}</p>
        <a className="button" href={button.href}>
          {button.label}
        </a>
      </div>
    </div>
  );
}
