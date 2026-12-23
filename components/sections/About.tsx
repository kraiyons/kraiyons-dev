import { site } from '../../lib/content';
import styles from './sections.module.css';

export default function About() {
  const { id, title, paragraphs } = site.about;
  return (
    <section id={id} className={`${styles.section} ${styles.about}`} aria-labelledby={`${id}-title`}>
      <h2 id={`${id}-title`}>{title}</h2>
      <div className={styles.prose}>
        {paragraphs.map((text) => (
          <p key={text}>{text}</p>
        ))}
      </div>
    </section>
  );
}
