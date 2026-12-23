type GtagArgs =
  | [command: 'js', date: Date]
  | [command: 'config', targetId: string, params?: Record<string, unknown>]
  | [command: 'event', action: string, params?: Record<string, unknown>];

declare global {
  interface Window {
    dataLayer?: unknown[];
    gtag?: (...args: GtagArgs) => void;
  }
}

interface EventProps {
  action: string;
  category: string;
  label: string;
  value: string;
}

/** Analytics is off unless this is set at build time. */
export const GA_TRACKING_ID = process.env.NEXT_PUBLIC_GA_ID;

// https://developers.google.com/analytics/devguides/collection/gtagjs/pages
export const pageview = (url: string) => {
  if (!GA_TRACKING_ID) return;
  window.gtag?.('config', GA_TRACKING_ID, { page_path: url });
};

// https://developers.google.com/analytics/devguides/collection/gtagjs/events
export const event = ({ action, category, label, value }: EventProps) => {
  if (!GA_TRACKING_ID) return;
  window.gtag?.('event', action, {
    event_category: category,
    event_label: label,
    value,
  });
};
