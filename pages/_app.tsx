import { useEffect } from 'react';

import Script from 'next/script';
import { useRouter } from 'next/router';
import type { AppProps } from 'next/app';

import '@fontsource-variable/anybody/wdth.css';
import '@fontsource-variable/schibsted-grotesk';
import '@fontsource/covered-by-your-grace/latin-400.css';
import '../styles/globals.css';
import * as gtag from '../lib/gtag';

const App = ({ Component, pageProps }: AppProps) => {
  const router = useRouter();
  useEffect(() => {
    if (!gtag.GA_TRACKING_ID) return;
    router.events.on('routeChangeComplete', gtag.pageview);
    return () => {
      router.events.off('routeChangeComplete', gtag.pageview);
    };
  }, [router.events]);

  return (
    <>
      {gtag.GA_TRACKING_ID && (
        <>
          <Script
            strategy="afterInteractive"
            src={`https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(gtag.GA_TRACKING_ID)}`}
          />
          <Script id="gtag-init" strategy="afterInteractive">
            {`
              window.dataLayer = window.dataLayer || [];
              function gtag(){dataLayer.push(arguments);}
              gtag('js', new Date());
              gtag('config', ${JSON.stringify(gtag.GA_TRACKING_ID)}, {
                page_path: window.location.pathname,
              });
            `}
          </Script>
        </>
      )}
      <Component {...pageProps} />
    </>
  );
};

export default App;
