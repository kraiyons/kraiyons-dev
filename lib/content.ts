// The single source of copy for the site.
import type { Step } from './game/loop';

export interface Link {
  label: string;
  href: string;
}

export interface CardBack {
  id: string;
  title: string;
  text: string;
  /** In-page link to the matching section. */
  href: string;
}

export interface Service {
  title: string;
  text: string;
  /** The play that ends at this row, and what it does, in the coach's hand. */
  play: { name: string; note: string };
}

export interface SiteContent {
  name: string;
  meta: { title: string; description: string };
  nav: Link[];
  hero: { headline: string; sub: string; button: Link };
  player: {
    position: string;
    number: string;
    /** The name in katakana, lettered on the card's name plate. */
    kana: string;
  };
  cardBacks: CardBack[];
  /** Notes written on the board in marker. */
  notes: { about: string; next: string; contact: string };
  /** Under the card. */
  court: {
    hint: string;
    keys: string;
    how: string;
    steps: Record<Step, string>;
    line: { short: string; rim: string; long: string };
    share: string;
    copied: string;
  };
  about: { id: string; title: string; paragraphs: string[] };
  services: { id: string; title: string; intro: string; items: Service[] };
  work: {
    id: string;
    title: string;
    project: { name: string; href: string; text: string };
    more: string;
  };
  next: { id: string; title: string; heading: string; goals: string[] };
  contact: {
    id: string;
    title: string;
    heading: string;
    text: string;
    email: Link;
    linkedin: Link;
  };
}

const email = 'me@kraiyons.dev';
const sub =
  "I'm Krai (say “cray”), a software engineer in Singapore. These days I build agentic AI: systems that plan, act, check the result and try again.";

export const site: SiteContent = {
  name: 'Krai',
  meta: {
    title: 'Krai, software engineer in Singapore',
    description: sub,
  },
  nav: [
    { label: 'About', href: '#about' },
    { label: 'Services', href: '#services' },
    { label: 'Work', href: '#work' },
    { label: 'Next', href: '#next' },
    { label: 'Contact', href: '#contact' },
  ],
  hero: {
    headline: 'I build software that can take its own shot.',
    sub,
    button: { label: 'Email Krai', href: `mailto:${email}` },
  },
  player: { position: 'Guard', number: '13', kana: 'クレイ' },
  cardBacks: [
    {
      id: 'about',
      title: 'About',
      text: 'Software engineer since 2015. Based in Singapore. Plays guard, wears 13.',
      href: '#about',
    },
    {
      id: 'services',
      title: 'Services',
      text: 'Agentic AI, product builds and hands-on technical partnership.',
      href: '#services',
    },
    {
      id: 'work',
      title: 'Work',
      text: 'Newest release: HeatCheck.club.',
      href: '#work',
    },
    {
      id: 'next',
      title: 'Next',
      text: 'More products, a stronger team, and businesses that grow because of the work.',
      href: '#next',
    },
  ],
  notes: {
    about: '13, one on one',
    next: 'fill every lane',
    contact: 'wide open',
  },
  court: {
    hint: 'Pull back anywhere on the court and let go.',
    keys: 'Or use the arrow keys and space.',
    how: 'The agent is a small feedback loop running in your browser: shoot, measure the miss, adjust.',
    steps: { plan: 'Plan', shoot: 'Shoot', measure: 'Measure', adjust: 'Adjust' },
    line: { short: 'short', rim: 'rim', long: 'long' },
    share: 'Share my streak',
    copied: 'Link copied',
  },
  about: {
    id: 'about',
    title: 'About',
    paragraphs: [
      "I've been writing software since 2015. The tools have changed a lot since then; the job hasn't: understand the problem, make the right thing, and keep it running.",
      "Now most of my attention goes to agents. A useful one isn't magic. It looks at what happened, decides what to change and goes again, which is also how you fix a jump shot.",
      "Off the clock I play casual basketball. I'm a guard, I wear 13, and I follow the New York Knicks, Jalen Brunson most of all.",
    ],
  },
  services: {
    id: 'services',
    title: 'Services',
    intro:
      'I work best with ambitious, creative people who want a partner, not just a pair of hands.',
    items: [
      {
        title: 'Agentic AI',
        text: 'Agents that use your tools and data to finish real tasks, with checks so you can trust what they did.',
        play: { name: 'Cut', note: 'gets there on its own' },
      },
      {
        title: 'Product builds',
        text: 'From rough idea to a working product people can use, designed and engineered end to end.',
        play: { name: 'Pass', note: 'lands in your hands' },
      },
      {
        title: 'Technical partnership',
        text: 'Help deciding what to build, what to skip and how to get your team there.',
        play: { name: 'Screen', note: 'frees your team up' },
      },
    ],
  },
  work: {
    id: 'work',
    title: 'Work',
    project: {
      name: 'HeatCheck.club',
      href: 'https://heatcheck.club',
      text: 'My newest product.',
    },
    more: "I'm working on other things too. They're private for now, but ask me about them.",
  },
  next: {
    id: 'next',
    title: 'Next',
    heading: "What I'm working toward",
    goals: [
      'Build more products',
      'Help businesses grow',
      'Lead my team well',
      'Widen my network',
      'Keep getting better at the craft',
    ],
  },
  contact: {
    id: 'contact',
    title: 'Contact',
    heading: 'Have something ambitious in mind?',
    text: "Tell me what you're trying to build.",
    email: { label: email, href: `mailto:${email}` },
    linkedin: {
      label: 'LinkedIn',
      href: 'https://www.linkedin.com/in/krai-alapide/',
    },
  },
};
