import PlayerCard from '../PlayerCard';
import { site } from '../../lib/content';
import CourtLines from './CourtLines';
import styles from './Hero.module.css';

export default function Hero() {
  const { headline, sub, button } = site.hero;
  return (
    <div className={styles.hero}>
      <h1 className={styles.headline}>{headline}</h1>
      <div className={styles.card}>
        <PlayerCard ground={<CourtLines className={styles.lines} />} />
      </div>
      <div className={styles.intro}>
        <p>{sub}</p>
        <a className="button" href={button.href}>
          {button.label}
        </a>
      </div>
    </div>
  );
}
