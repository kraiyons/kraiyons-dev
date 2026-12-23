import { site } from '../../lib/content';
import styles from './sections.module.css';

export default function Services() {
  const { id, title, intro, items } = site.services;
  return (
    <section id={id} className={`${styles.section} ${styles.services}`} aria-labelledby={`${id}-title`}>
      {/* A free-throw circle straddling the baseline above this section. */}
      <svg className={styles.circle} viewBox="0 0 100 50" aria-hidden="true">
        <path d="M1 0A49 49 0 0 0 99 0" />
      </svg>
      <h2 id={`${id}-title`}>{title}</h2>
      <p className={styles.lead}>{intro}</p>
      <ul className={styles.list}>
        {items.map((item) => (
          <li key={item.title}>
            <h3>{item.title}</h3>
            <p>{item.text}</p>
          </li>
        ))}
      </ul>
    </section>
  );
}
