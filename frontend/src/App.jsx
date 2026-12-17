import { useState, useEffect, useCallback } from 'react';
import Login from './components/Login';
import DailyLedger from './components/DailyLedger';
import PendingAndUpi from './components/PendingAndUpi';
import UpiPayments from './components/UpiPayments';
import SiteMaster from './components/SiteMaster';
import ReportsExport from './components/ReportsExport';
import ChangePasswordModal from './components/ChangePasswordModal';
import LogoutModal from './components/LogoutModal';
import { Palette, UserCheck } from 'lucide-react';
import './App.css';

const IDLE_TIMEOUT_MS = 2 * 60  * 60 * 1000;

const THEMES = [
  { id: 'navy-corporate', label: 'Navy Corporate (Default)' },
  { id: 'dark', label: 'Obsidian Dark' },
  { id: 'light', label: 'Clean Light' },
  { id: 'grey', label: 'Slate Grey' },
  { id: 'beige', label: 'Warm Beige' },
  { id: 'purple', label: 'Royal Purple' },
  { id: 'blue', label: 'Ocean Blue' },
  { id: 'orange', label: 'Sunset Orange' },
  { id: 'yellow', label: 'Amber Gold' },
  { id: 'green', label: 'Emerald Green' },
];

export default function App() {
  localStorage.removeItem('token');

  const [token, setToken] = useState(() => sessionStorage.getItem('token'));
  const [currentUser, setCurrentUser] = useState(() => sessionStorage.getItem('username') || 'User');
const [theme, setTheme] = useState(() => localStorage.getItem('rk_theme') || 'navy-corporate');
  const [activeTab, setActiveTab] = useState('ledger');
  const [selectedDate, setSelectedDate] = useState(() => new Date().toISOString().split('T')[0]);
  const [showChangePwd, setShowChangePwd] = useState(false);
  const [showLogoutConfirm, setShowLogoutConfirm] = useState(false);

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    localStorage.setItem('rk_theme', theme);
  }, [theme]);
  const handleLogout = useCallback(() => {
    sessionStorage.removeItem('token');
    sessionStorage.removeItem('username');
    setToken(null);
    setShowLogoutConfirm(false);
  }, []);

  useEffect(() => {
    if (!token) return;

    let idleTimer;
    const resetTimer = () => {
      clearTimeout(idleTimer);
      idleTimer = setTimeout(() => {
        handleLogout();
        alert('Session expired due to inactivity. Please sign in again.');
      }, IDLE_TIMEOUT_MS);
    };

    const activityEvents = ['mousemove', 'mousedown', 'keydown', 'scroll', 'touchstart'];
    activityEvents.forEach((evt) => window.addEventListener(evt, resetTimer));
    resetTimer();

    return () => {
      clearTimeout(idleTimer);
      activityEvents.forEach((evt) => window.removeEventListener(evt, resetTimer));
    };
  }, [token, handleLogout]);

  if (!token) {
    return (
      <Login
        onLoginSuccess={(newToken) => {
          sessionStorage.setItem('token', newToken);
          setCurrentUser(sessionStorage.getItem('username') || 'User');
          setToken(newToken);
        }}
      />
    );
  }

  return (
    <div className="app-shell">
      <header className="top-nav">
        <div className="brand">
          <span className="brand-badge">RK</span>
          <div>
            <h1>RK Finance</h1>
            <small>Daily Card &amp; UPI Register</small>
          </div>
        </div>

        <nav className="nav-tabs">
          <button className={activeTab === 'ledger' ? 'active' : ''} onClick={() => setActiveTab('ledger')}>
            Daily Ledger
          </button>
          <button className={activeTab === 'pending' ? 'active' : ''} onClick={() => setActiveTab('pending')}>
            Pending &amp; Holds
          </button>
          <button className={activeTab === 'upi' ? 'active' : ''} onClick={() => setActiveTab('upi')}>
            UPI Payments
          </button>
          <button className={activeTab === 'sites' ? 'active' : ''} onClick={() => setActiveTab('sites')}>
            Sites &amp; Cards
          </button>
          <button className={activeTab === 'reports' ? 'active' : ''} onClick={() => setActiveTab('reports')}>
            Reports
          </button>
        </nav>

        <div className="nav-actions">
          <span className="badge" style={{ display: 'inline-flex', alignItems: 'center', gap: '5px', padding: '0.35rem 0.7rem' }}>
            <UserCheck size={14} style={{ color: 'var(--accent)' }} />
            {currentUser}
          </span>

          <div className="theme-dropdown-wrap" title="Select Color Theme">
            <Palette size={15} style={{ color: 'var(--accent)' }} />
            <select
              className="theme-dropdown-select"
              value={theme}
              onChange={(e) => setTheme(e.target.value)}
              aria-label="Theme selector"
            >
              {THEMES.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.label}
                </option>
              ))}
            </select>
          </div>

          <button className="btn-secondary" onClick={() => setShowChangePwd(true)}>
            Security
          </button>
          <button className="btn-danger" onClick={() => setShowLogoutConfirm(true)}>
            Logout
          </button>
        </div>
      </header>

      <main className="main-content">
        {activeTab === 'ledger' && <DailyLedger selectedDate={selectedDate} setSelectedDate={setSelectedDate} />}
        {activeTab === 'pending' && <PendingAndUpi selectedDate={selectedDate} />}
        {activeTab === 'upi' && <UpiPayments selectedDate={selectedDate} setSelectedDate={setSelectedDate} />}
        {activeTab === 'sites' && <SiteMaster />}
        {activeTab === 'reports' && <ReportsExport />}
      </main>

      {showChangePwd && <ChangePasswordModal onClose={() => setShowChangePwd(false)} />}
      {showLogoutConfirm && (
        <LogoutModal onConfirm={handleLogout} onCancel={() => setShowLogoutConfirm(false)} />
      )}
    </div>
  );
}