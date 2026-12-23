import { site } from '../../lib/content';
import styles from './sections.module.css';

export default function Contact() {
  const { id, heading, text, email, linkedin } = site.contact;
  return (
    <section id={id} className={styles.contact} aria-labelledby={`${id}-title`}>
      <h2 id={`${id}-title`}>{heading}</h2>
      <p>{text}</p>
      <a className={`button ${styles.email}`} href={email.href}>
        {email.label}
      </a>
      <a className={styles.linkedin} href={linkedin.href}>
        {linkedin.label}
      </a>
    </section>
  );
}
