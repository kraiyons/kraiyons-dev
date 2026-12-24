import Stage from '../Board/Stage';
import { site } from '../../lib/content';
import styles from './sections.module.css';

export default function Work() {
  const { id, title, project, more } = site.work;
  const [name, ending] = project.name.split('.');
  return (
    <section id={id} className={`${styles.section} ${styles.work}`} aria-labelledby={`${id}-title`}>
      <Stage scene="work" className={styles.workStage} />
      <h2 id={`${id}-title`} data-calm>{title}</h2>
      <p className={styles.project}>
        <a href={project.href}>
          {name}
          {/* The ball comes down here, on the dot. */}
          <span className={styles.dot} data-dot>
            .
          </span>
          {ending}
        </a>
      </p>
      <div className={styles.detail} data-calm>
        <p className={styles.lead}>{project.text}</p>
        <p className={styles.more}>{more}</p>
      </div>
    </section>
  );
}
