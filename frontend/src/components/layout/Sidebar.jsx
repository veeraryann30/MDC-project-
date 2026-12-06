import React from 'react';
import { motion } from 'framer-motion';
import { 
  LayoutGrid, Search, Clock, 
  Settings, ChevronLeft, ChevronRight, Globe,
  QrCode
} from 'lucide-react';
import Logo from '../common/Logo';
import ThemeToggle from '../common/ThemeToggle';

export default function Sidebar({ 
  activePage, 
  setActivePage, 
  isCollapsed, 
  setIsCollapsed, 
  isMobileOpen, 
  setIsMobileOpen, 
  theme = 'dark',
  toggleTheme,
  openAboutModal
}) {
  const navItems = [
    { id: 'dashboard', label: 'Dashboard', icon: LayoutGrid },
    { id: 'scanner', label: 'URL Scanner', icon: Search },
    { id: 'qr-scanner', label: 'QR Scanner', icon: QrCode },
    { id: 'history', label: 'History', icon: Clock },
    { id: 'settings', label: 'Settings', icon: Settings },
  ];

  const handleNavClick = (id) => {
    setActivePage(id);
    if (setIsMobileOpen) setIsMobileOpen(false);
  };

  return (
    <>
      {/* Mobile Backdrop */}
      {isMobileOpen && (
        <div 
          onClick={() => setIsMobileOpen(false)}
          className="fixed inset-0 z-40 bg-black/80 backdrop-blur-sm lg:hidden"
        />
      )}

      {/* Sidebar Container */}
      <aside
        aria-label="Primary"
        className={`ctp-side fixed top-0 bottom-0 left-0 z-50 flex flex-col transition-[width,transform] duration-200 ease-in-out select-none
          ${isCollapsed ? 'w-16' : 'w-60'}
          ${isMobileOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'}
        `}
      >
        {/* Brand */}
        <div className={`ctp-side-head ${isCollapsed ? 'is-collapsed' : ''}`}>
          <button
            type="button"
            onClick={() => handleNavClick('home')}
            className="ctp-side-brand"
            title="Return to Homepage"
            aria-label="Catch the Phish, return to homepage"
          >
            <span className="ctp-side-mark" aria-hidden="true">
              <Logo size="sm" withWordmark={false} />
            </span>
            {!isCollapsed && (
              <span className="ctp-side-name">
                <span className="ctp-side-title">Catch the Phish</span>
                <span className="ctp-side-sub">Link intelligence</span>
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => setIsCollapsed(!isCollapsed)}
            className="ctp-side-collapse hidden lg:flex"
            title={isCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            aria-label={isCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          >
            {isCollapsed ? <ChevronRight className="w-3.5 h-3.5" /> : <ChevronLeft className="w-3.5 h-3.5" />}
          </button>
        </div>

        {/* Primary Navigation */}
        <nav className="ctp-side-nav" aria-label="Console">
          {!isCollapsed && <p className="ctp-side-label">Workspace</p>}
          {navItems.map((item, i) => {
            const Icon = item.icon;
            const isActive = activePage === item.id;
            return (
              <React.Fragment key={item.id}>
                {item.id === 'history' && !isCollapsed && <p className="ctp-side-label ctp-side-label-2">Records</p>}
                {item.id === 'history' && isCollapsed && <hr className="ctp-side-rule" />}
                <button
                  type="button"
                  onClick={() => handleNavClick(item.id)}
                  className={`ctp-side-item ${isActive ? 'is-active' : ''} ${isCollapsed ? 'is-collapsed' : ''}`}
                  aria-current={isActive ? 'page' : undefined}
                  title={isCollapsed ? item.label : undefined}
                  style={{ '--i': i }}
                >
                  {isActive && <motion.span layoutId="side-active" className="ctp-side-active" transition={{ type: 'spring', stiffness: 500, damping: 40 }} />}
                  <Icon className="ctp-side-icon" strokeWidth={1.6} />
                  {!isCollapsed && <span className="truncate">{item.label}</span>}
                </button>
              </React.Fragment>
            );
          })}
        </nav>

        {/* Footer: theme + landing */}
        <div className="ctp-side-foot">
          {toggleTheme && (
            <div className="ctp-side-theme">
              <ThemeToggle theme={theme} toggleTheme={toggleTheme} size={32} />
              {!isCollapsed && <span>{theme === 'dark' ? 'Dark theme' : 'Light theme'}</span>}
            </div>
          )}
          <button
            type="button"
            onClick={() => handleNavClick('home')}
            className="ctp-side-item ctp-side-item-quiet"
            title="Return to Landing Page"
          >
            <Globe className="ctp-side-icon" strokeWidth={1.6} />
            {!isCollapsed && <span className="truncate">Landing page</span>}
          </button>
        </div>
      </aside>
    </>
  );
}
