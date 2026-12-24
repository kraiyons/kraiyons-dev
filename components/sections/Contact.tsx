import Stage from '../Board/Stage';
import { site } from '../../lib/content';
import styles from './sections.module.css';

export default function Contact() {
  const { id, heading, text, email, linkedin } = site.contact;
  return (
    <section id={id} className={`painted ${styles.contact}`} aria-labelledby={`${id}-title`} data-court="contact">
      <h2 id={`${id}-title`} data-calm>
        {heading}
      </h2>
      <p className={styles.ask} data-calm>{text}</p>
      <div className={styles.reply}>
        <a className={`button ${styles.email}`} href={email.href}>
          {email.label}
        </a>
        <Stage scene="contact" className={styles.contactStage} />
        <p className={`note ${styles.contactNote}`}>{site.notes.contact}</p>
      </div>
      <a className={styles.linkedin} href={linkedin.href}>
        {linkedin.label}
      </a>
    </section>
  );
}
