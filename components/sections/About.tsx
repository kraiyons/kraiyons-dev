import Stage from '../Board/Stage';
import { site } from '../../lib/content';
import styles from './sections.module.css';

export default function About() {
  const { id, title, paragraphs } = site.about;
  return (
    <section id={id} className={`${styles.section} ${styles.about}`} aria-labelledby={`${id}-title`}>
      <Stage scene="about" className={styles.aboutStage} />
      <h2 id={`${id}-title`} data-calm>{title}</h2>
      <p className={`note ${styles.aboutNote}`}>{site.notes.about}</p>
      <div className={styles.prose} data-calm>
        {paragraphs.map((text) => (
          <p key={text}>{text}</p>
        ))}
      </div>
    </section>
  );
}
