import React, { useState, useEffect, useLayoutEffect, useRef, lazy, Suspense } from 'react';
import { flushSync } from 'react-dom';
import Sidebar from './components/layout/Sidebar';
import TopNavbar from './components/layout/TopNavbar';
import Footer from './components/layout/Footer';
import LandingNavbar from './components/layout/LandingNavbar';
import LandingFooter from './components/layout/LandingFooter';
import ScrollController from './components/layout/ScrollController';
import AboutModal from './components/common/AboutModal';
import CommandPalette from './components/common/CommandPalette';
import { playScanResultSound, unlockAudio } from './lib/sound';

// Pages. Home loads eagerly (landing); every other page is split into its own chunk
// so the first visit does not download charts, maps and graph libraries it may never use.
import Home from './pages/Home';
const Dashboard = lazy(() => import('./pages/Dashboard'));
const Scanner = lazy(() => import('./pages/Scanner'));
const Results = lazy(() => import('./pages/Results'));
const History = lazy(() => import('./pages/History'));
const ThreatIntel = lazy(() => import('./pages/ThreatIntel'));
const Analytics = lazy(() => import('./pages/Analytics'));
const Learn = lazy(() => import('./pages/Learn'));
const Settings = lazy(() => import('./pages/Settings'));
const About = lazy(() => import('./pages/About'));
const Services = lazy(() => import('./pages/Services'));
const PhishTrace = lazy(() => import('./pages/PhishTrace'));
const InvestmentScanner = lazy(() => import('./pages/InvestmentScanner'));

const PageFallback = () => (
  <div className="flex flex-col items-center justify-center gap-3 py-28 text-xs text-ctp-text-2" role="status" aria-live="polite">
    <span className="ctp-spinner" aria-hidden="true" />
    Loading…
  </div>
);
;

import { api } from './services/api';

// The pages people open most often. Their code is fetched in the background once the app is idle,
// so clicking one doesn't wait on the network. (Vite shares the module with the lazy() imports above.)
// Heavy pages (maps, graphs) are left out so the first load stays light.
const PRELOAD_PAGES = [
  () => import('./pages/Dashboard'),
  () => import('./pages/Scanner'),
  () => import('./pages/Results'),
  () => import('./pages/History'),
  () => import('./pages/Settings'),
];

function preloadPages() {
  const conn = typeof navigator !== 'undefined' ? navigator.connection : null;
  if (conn && (conn.saveData || /(^|-)2g$/.test(conn.effectiveType || ''))) return () => {};
  let cancelled = false;
  const idle = window.requestIdleCallback || ((fn) => setTimeout(fn, 1500));
  const cancelIdle = window.cancelIdleCallback || clearTimeout;
  let i = 0;
  let handle;
  const next = () => {
    if (cancelled || i >= PRELOAD_PAGES.length) return;
    PRELOAD_PAGES[i++]().catch(() => {}).finally(() => { handle = idle(next); });
  };
  handle = idle(next);
  return () => { cancelled = true; cancelIdle(handle); };
}

export default function App() {
  const [activePage, setActivePage] = useState(() => {
    if (typeof window !== 'undefined') {
      const hash = window.location.hash.replace('#', '').toLowerCase();
      if (hash === 'about' || hash === 'about-the-project') return 'about';
      if (hash === 'services') return 'services';
      if ([
        'scanner', 'bulk-scanner', 'qr-scanner', 'qr', 'investment-scanner',
        'phish-trace', 'dashboard', 'history', 
        'threat-intel', 'analytics', 'learn', 'settings', 'results'
      ].includes(hash)) {
        return hash;
      }
      const params = new URLSearchParams(window.location.search);
      const page = params.get('page');
      if (page) return page;
    }
    return 'home';
  });
  const [scanResult, setScanResult] = useState(null);
  const [isAboutModalOpen, setIsAboutModalOpen] = useState(false);
  const [isCollapsed, setIsCollapsed] = useState(false);
  const [isMobileOpen, setIsMobileOpen] = useState(false);
  const [isScanning, setIsScanning] = useState(false);
  const [scanError, setScanError] = useState('');
  const [isTransitioning, setIsTransitioning] = useState(false);
  const [navProgress, setNavProgress] = useState(0);
  const [theme, setTheme] = useState(() => {
    // index.html already resolved saved choice / system preference onto <html> before first paint.
    return document.documentElement.classList.contains('light') ? 'light' : 'dark';
  });

  useLayoutEffect(() => {
    const root = document.documentElement;
    if (theme === 'light') {
      root.classList.remove('dark');
      root.classList.add('light');
    } else {
      root.classList.remove('light');
      root.classList.add('dark');
    }
    // Not persisted here: the saved preference is only written when the user chooses a theme,
    // so the system preference keeps applying until then.
  }, [theme]);

  useEffect(() => preloadPages(), []);

  // Synchronize browser history and hash navigation
  useEffect(() => {
    const handlePopState = () => {
      if (typeof window !== 'undefined') {
        const hash = window.location.hash.replace('#', '').toLowerCase();
        if (hash) {
          setActivePage(hash);
        } else {
          setActivePage('home');
        }
      }
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  // Apple-Inspired Circular Reveal Theme Switcher
  const toggleTheme = (e, targetTheme) => {
    const nextTheme = targetTheme || (theme === 'dark' ? 'light' : 'dark');
    if (nextTheme === theme) return;

    const applyThemeClasses = (t) => {
      const root = document.documentElement;
      if (t === 'light') {
        root.classList.remove('dark');
        root.classList.add('light');
      } else {
        root.classList.remove('light');
        root.classList.add('dark');
      }
      localStorage.setItem('catch_the_phish_theme', t);
    };

    // Check for reduced motion preference or lack of View Transitions API support
    const isReducedMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (!document.startViewTransition || isReducedMotion) {
      applyThemeClasses(nextTheme);
      setTheme(nextTheme);
      return;
    }

    // Determine epicenter of circular expansion
    let x = window.innerWidth / 2;
    let y = window.innerHeight / 2;

    if (e) {
      if (typeof e.clientX === 'number' && typeof e.clientY === 'number' && (e.clientX !== 0 || e.clientY !== 0)) {
        x = e.clientX;
        y = e.clientY;
      } else if (e.currentTarget && typeof e.currentTarget.getBoundingClientRect === 'function') {
        const rect = e.currentTarget.getBoundingClientRect();
        x = rect.left + rect.width / 2;
        y = rect.top + rect.height / 2;
      }
    }

    // Calculate maximum radius to the furthest viewport corner
    const endRadius = Math.hypot(
      Math.max(x, window.innerWidth - x),
      Math.max(y, window.innerHeight - y)
    );

    try {
      const transition = document.startViewTransition(() => {
        flushSync(() => {
          applyThemeClasses(nextTheme);
          setTheme(nextTheme);
        });
      });

      transition.ready.then(() => {
        try {
          document.documentElement.animate(
            {
              clipPath: [
                `circle(0px at ${x}px ${y}px)`,
                `circle(${endRadius}px at ${x}px ${y}px)`
              ],
            },
            {
              duration: 520,
              easing: 'cubic-bezier(0.16, 1, 0.3, 1)',
              pseudoElement: '::view-transition-new(root)',
            }
          );
        } catch {
          // If pseudoElement is not supported by the browser, default view transition runs smoothly
        }
      }).catch(() => {});
    } catch {
      applyThemeClasses(nextTheme);
      setTheme(nextTheme);
    }
  };

  // Smooth Page Redirection Controller
  const navigateToPage = (newPage) => {
    if (newPage === activePage) {
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }

    // 1. Initiate smooth exit & top tactile progress beam
    setIsTransitioning(true);
    setNavProgress(40);

    // 2. Midway switch: swap active page and reset scroll without jump
    setTimeout(() => {
      setNavProgress(80);
      setActivePage(newPage);
      window.scrollTo(0, 0);

      if (typeof window !== 'undefined') {
        if (newPage === 'home') {
          window.history.pushState(null, '', window.location.pathname);
        } else {
          window.history.pushState(null, '', `#${newPage}`);
        }
      }

      // 3. Smooth entrance reveal
      setTimeout(() => {
        setIsTransitioning(false);
        setNavProgress(100);

        setTimeout(() => {
          setNavProgress(0);
        }, 160);
      }, 40);
    }, 120);
  };

  const handleQuickScan = async (url) => {
    if (!url || !url.trim()) return;
    setIsScanning(true);
    setScanError('');
    try {
      unlockAudio();
      const data = await api.scanUrl(url.trim());
      playScanResultSound(data); // real result only; silent unless the user enabled sound
      setScanResult(data);
      navigateToPage('results');
    } catch (err) {
      setScanError(err.message || 'Quick scan failed. Please check the URL format.');
      navigateToPage('scanner');
    } finally {
      setIsScanning(false);
    }
  };

  // Deep link used by the browser extension and bookmarklet: /?scan=<link> scans that link once.
  // The link is only analysed as text (never opened), and the parameter is removed straight away.
  const deepLinkHandled = useRef(false);
  useEffect(() => {
    if (deepLinkHandled.current) return;
    deepLinkHandled.current = true;
    const params = new URLSearchParams(window.location.search);
    const link = (params.get('scan') || '').trim();
    if (!link) return;
    params.delete('scan');
    const rest = params.toString();
    window.history.replaceState(null, '', `${window.location.pathname}${rest ? `?${rest}` : ''}${window.location.hash}`);
    if (link.length <= 2048 && !/[\r\n\t]/.test(link)) handleQuickScan(link);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Command palette (Ctrl/Cmd+K, or the search pill in the top bar)
  const [paletteOpen, setPaletteOpen] = useState(false);
  useEffect(() => {
    const onKey = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setPaletteOpen((o) => !o);
      }
    };
    const onOpen = () => setPaletteOpen(true);
    window.addEventListener('keydown', onKey);
    window.addEventListener('ctp:palette', onOpen);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('ctp:palette', onOpen);
    };
  }, []);
  const renderPage = () => {
    switch (activePage) {
      case 'home':
        return <Home setActivePage={navigateToPage} setScanResult={setScanResult} />;
      case 'dashboard':
        return <Dashboard setActivePage={navigateToPage} setScanResult={setScanResult} />;
      case 'scanner':
        return <Scanner key="scanner-url" setActivePage={navigateToPage} setScanResult={setScanResult} initialTab="URL" />;
      case 'bulk-scanner':
        return <Scanner key="scanner-bulk" setActivePage={navigateToPage} setScanResult={setScanResult} initialTab="BULK" />;
      case 'qr-scanner':
      case 'qr':
        return <Scanner key="scanner-qr" setActivePage={navigateToPage} setScanResult={setScanResult} initialTab="QR" />;
      case 'job-scanner':
        return <Dashboard setActivePage={navigateToPage} setScanResult={setScanResult} />;
      case 'investment-scanner':
        return <InvestmentScanner setActivePage={navigateToPage} />;
      case 'phish-trace':
        return <PhishTrace setActivePage={navigateToPage} />;
      case 'results':
        return <Results result={scanResult} setActivePage={navigateToPage} />;
      case 'history':
        return <History setActivePage={navigateToPage} setScanResult={setScanResult} />;
      case 'threat-intel':
        return <ThreatIntel />;
      case 'analytics':
        return <Analytics />;
      case 'learn':
        return <Learn />;
      case 'settings':
        return <Settings theme={theme} setTheme={setTheme} toggleTheme={toggleTheme} />;
      case 'about':
        return <About />;
      default:
        return <Home setActivePage={navigateToPage} setScanResult={setScanResult} />;
    }
  };

  const paletteEl = (
    <CommandPalette
      open={paletteOpen}
      onClose={() => setPaletteOpen(false)}
      onNavigate={navigateToPage}
      onScan={handleQuickScan}
      theme={theme}
      onToggleTheme={toggleTheme}
    />
  );
  // Top Redirection Progress Beam
  const redirectionBeam = navProgress > 0 && (
    <div 
      className="fixed top-0 left-0 right-0 z-[100] h-[2px] pointer-events-none bg-transparent"
      aria-hidden="true"
    >
      <div 
        className="h-full bg-ctp-accent-solid transition-[width] duration-200 ease-out"
        style={{ width: `${navProgress}%` }}
      />
    </div>
  );

  // Dedicated full-width Minimalist Light Theme Landing Page
  if (activePage === 'home') {
    return (
      <div className="min-h-screen bg-ctp-bg text-ctp-text font-sans selection:bg-ctp-accent selection:text-ctp-bg antialiased relative">
        {redirectionBeam}
        <ScrollController activePage={activePage} theme={theme} />
        <div className={`page-view-wrapper ${isTransitioning ? 'page-view-exit' : 'page-view-enter'}`}>
          <Home 
            setActivePage={navigateToPage} 
            setScanResult={setScanResult} 
            theme={theme} 
            toggleTheme={toggleTheme} 
            openAboutModal={() => setIsAboutModalOpen(true)}
          />
        </div>
        <AboutModal
          isOpen={isAboutModalOpen}
          onClose={() => setIsAboutModalOpen(false)}
          setActivePage={navigateToPage}
        />
        {paletteEl}
      </div>
    );
  }

  // Dedicated full-screen Apple / Linear / Stripe "About the Project" Experience
  if (activePage === 'about' || activePage === 'services') {
    return (
      <div className="ctp-dark ctp-console min-h-screen font-sans antialiased relative">
        {redirectionBeam}
        <ScrollController activePage={activePage} theme={theme} />
        <LandingNavbar
          activePage={activePage}
          setActivePage={navigateToPage}
          theme={theme}
          toggleTheme={toggleTheme}
          tone="dark"
        />
        <div className={`page-view-wrapper ${isTransitioning ? 'page-view-exit' : 'page-view-enter'}`}>
          <Suspense fallback={<PageFallback />}>
            {activePage === 'services' ? (
              <Services setActivePage={navigateToPage} />
            ) : (
              <About setActivePage={navigateToPage} theme={theme} toggleTheme={toggleTheme} />
            )}
          </Suspense>
        </div>
        <LandingFooter setActivePage={navigateToPage} tone="dark" />
        {paletteEl}
      </div>
    );
  }

  // Security Operations Console Layout (Dashboard, Scanner, Results, Records, Intelligence, etc.)
  return (
    <div className="ctp-dark ctp-console min-h-screen flex flex-col font-sans antialiased relative">
      {redirectionBeam}

      {/* Sidebar Navigation */}
      <Sidebar
        activePage={activePage}
        setActivePage={navigateToPage}
        isCollapsed={isCollapsed}
        setIsCollapsed={setIsCollapsed}
        isMobileOpen={isMobileOpen}
        setIsMobileOpen={setIsMobileOpen}
        theme={theme}
        toggleTheme={toggleTheme}
        openAboutModal={() => setIsAboutModalOpen(true)}
      />

      {/* Main Layout Area */}
      <div 
        className={`flex-1 flex flex-col min-w-0 transition-all duration-200 ease-in-out ${
          isCollapsed ? 'lg:pl-16' : 'lg:pl-60'
        }`}
      >
        {/* Top Navbar */}
        <TopNavbar
          activePage={activePage}
          setActivePage={navigateToPage}
          isCollapsed={isCollapsed}
          setIsMobileOpen={setIsMobileOpen}
          theme={theme}
          toggleTheme={toggleTheme}
          openAboutModal={() => setIsAboutModalOpen(true)}
        />

        {/* Scroll-Driven Telemetry Controller (Progress Tracker & Back to Top HUD) */}
        <ScrollController activePage={activePage} theme={theme} />

        {/* Global Quick Scan Status Indicator Banner */}
        {isScanning && (
          <div className="ctp-banner border-b border-ctp-border px-4 py-2.5 text-center text-xs text-ctp-text-2 font-mono flex items-center justify-center gap-2 app-scanning-banner">
            <span className="ctp-scan-dot" aria-hidden="true" />
            <span className="font-medium">Analyzing link with the 34-feature pipeline and ML models</span>
          </div>
        )}

        {scanError && (
          <div className="ctp-banner ctp-banner-danger border-b px-4 py-2.5 text-center text-xs font-mono flex items-center justify-center gap-2">
            <span className="font-medium">Scan error: {scanError}</span>
            <button 
              onClick={() => setScanError('')} 
              className="ml-2 underline underline-offset-2 cursor-pointer font-medium"
            >
              Dismiss
            </button>
          </div>
        )}

        {/* Dynamic Page Content with Smooth Transition */}
        <main className={`flex-1 w-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 page-view-wrapper ${
          isTransitioning ? 'page-view-exit' : 'page-view-enter'
        }`}>
          <Suspense fallback={<PageFallback />}>
            {renderPage()}
          </Suspense>
        </main>

        {/* Footer */}
        <Footer setActivePage={navigateToPage} />
      </div>

      <AboutModal
        isOpen={isAboutModalOpen}
        onClose={() => setIsAboutModalOpen(false)}
        setActivePage={navigateToPage}
      />

      {paletteEl}
    </div>
  );
}
