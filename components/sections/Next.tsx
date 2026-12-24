import Stage from '../Board/Stage';
import { site } from '../../lib/content';
import styles from './sections.module.css';

export default function Next() {
  const { id, heading, goals } = site.next;
  return (
    <section id={id} className={`${styles.section} ${styles.next}`} aria-labelledby={`${id}-title`}>
      <h2 id={`${id}-title`} data-calm>{heading}</h2>
      <p className={`note ${styles.nextNote}`}>{site.notes.next}</p>
      <Stage scene="next" className={styles.nextStage} />
      <ul className={styles.goals} data-calm>
        {goals.map((goal) => (
          <li key={goal}>{goal}</li>
        ))}
      </ul>
    </section>
  );
}
