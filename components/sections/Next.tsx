import { site } from '../../lib/content';
import styles from './sections.module.css';

export default function Next() {
  const { id, heading, goals } = site.next;
  return (
    <section id={id} className={`${styles.section} ${styles.next}`} aria-labelledby={`${id}-title`}>
      {/* A three-point line rising from the baseline below this section. */}
      <svg className={styles.arc} viewBox="0 0 132 100" aria-hidden="true">
        <path d="M1 100V67.5A65 65 0 0 1 131 67.5V100" />
      </svg>
      <h2 id={`${id}-title`}>{heading}</h2>
      <ul className={styles.goals}>
        {goals.map((goal) => (
          <li key={goal}>{goal}</li>
        ))}
      </ul>
    </section>
  );
}
