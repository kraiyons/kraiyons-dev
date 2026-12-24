import type { NextPage } from 'next';
import Head from 'next/head';
import Board from '../components/Board';
import Whiteboard from '../components/Board/Whiteboard';
import Header from '../components/Header';
import About from '../components/sections/About';
import Contact from '../components/sections/Contact';
import Hero from '../components/sections/Hero';
import Next from '../components/sections/Next';
import Services from '../components/sections/Services';
import Work from '../components/sections/Work';
import { site } from '../lib/content';

const Home: NextPage = () => {
  return (
    <>
      <Head>
        <title>{site.meta.title}</title>
        <meta name="description" content={site.meta.description} />
      </Head>
      {/* One stacking context for the page, so the board can run behind all of it. */}
      <div style={{ position: 'relative', isolation: 'isolate', overflow: 'clip' }}>
        <Board />
        <Header />
        <main id="main" tabIndex={-1}>
          <Hero />
          <Whiteboard>
            <About />
            <Services />
            <Work />
            <Next />
          </Whiteboard>
          <Contact />
        </main>
      </div>
    </>
  );
};

export default Home;
