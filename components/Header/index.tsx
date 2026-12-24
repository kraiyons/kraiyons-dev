import ThemeButton from '../ThemeButton';
import { site } from '../../lib/content';
import styles from './Header.module.css';

export default function Header() {
  return (
    <header className={styles.header}>
      <a className={styles.skip} href="#main">
        Skip to content
      </a>
      <a className={styles.name} href="#main">
        {site.name}
      </a>
      <nav className={styles.nav} data-calm aria-label="Sections">
        <ul className={styles.list}>
          {site.nav.map((link) => (
            <li key={link.href}>
              <a href={link.href}>{link.label}</a>
            </li>
          ))}
        </ul>
      </nav>
      <div className={styles.theme}>
        <ThemeButton />
      </div>
    </header>
  );
}
