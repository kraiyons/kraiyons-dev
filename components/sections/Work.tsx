import { site } from '../../lib/content';
import styles from './sections.module.css';

export default function Work() {
  const { id, title, project, more } = site.work;
  return (
    <section id={id} className={`${styles.section} ${styles.work}`} aria-labelledby={`${id}-title`}>
      <h2 id={`${id}-title`}>{title}</h2>
      <p className={styles.project}>
        <a href={project.href}>{project.name}</a>
      </p>
      <p className={styles.lead}>{project.text}</p>
      <p className={styles.more}>{more}</p>
    </section>
  );
}
