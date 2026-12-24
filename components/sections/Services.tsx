import Stage from '../Board/Stage';
import { runPlay, useLiveBoard } from '../Board/replay';
import { site } from '../../lib/content';
import styles from './sections.module.css';

export default function Services() {
  const { id, title, intro, items } = site.services;
  const live = useLiveBoard();
  return (
    <section id={id} className={`${styles.section} ${styles.services}`} aria-labelledby={`${id}-title`}>
      <h2 id={`${id}-title`} data-calm>{title}</h2>
      <p className={styles.intro} data-calm>
        {intro}
      </p>
      <div className={styles.options}>
        <Stage scene="services" className={styles.servicesStage} />
        <ul className={styles.list}>
          {items.map((item, i) => {
            const run = () => runPlay(`row${i + 1}`);
            return (
              <li key={item.title} onPointerEnter={run}>
                <div data-calm>
                  <h3>{item.title}</h3>
                  <button type="button" className={`note ${styles.play}`} disabled={!live} onClick={run} onFocus={run}>
                    {live && <span className="visually-hidden">Run the play again. </span>}
                    {item.play.name}: {item.play.note}
                  </button>
                </div>
                <p data-calm>{item.text}</p>
              </li>
            );
          })}
        </ul>
      </div>
    </section>
  );
}
