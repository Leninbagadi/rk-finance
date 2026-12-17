import { useEffect, useState } from 'react';
import api from '../api';
import { Lock, User, ShieldCheck, ArrowRight, UserPlus } from 'lucide-react';

export default function Login({ onLoginSuccess }) {
  const [isSignUp, setIsSignUp] = useState(false);
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [actionPassword, setActionPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const endpoint = isSignUp ? '/auth/register' : '/auth/login';
      const payload = isSignUp
        ? { username, password, actionPassword: actionPassword || 'rkfinance@99' }
        : { username, password };

      const res = await api.post(endpoint, payload);
      sessionStorage.setItem('username', res.data.username || username);
      onLoginSuccess(res.data.token);
    } catch (err) {
      setError(err.response?.data?.message || (isSignUp ? 'Could not create account.' : 'Invalid username or password.'));
    } finally {
      setLoading(false);
    }
  };
  useEffect(() => {
  api.get('/health').catch(() => {});
}, []);

  return (
    <div className="rk-login-viewport">
      <div className="rk-login-shell">
        {/* Left Showcase Panel (Locked Dark Theme) */}
        <div className="rk-login-visual">
          <div className="rk-visual-top">
            <div className="rk-logo-lockup">
              <span className="rk-logo-mark">RK</span>
              <span className="rk-logo-text">RK Finance</span>
            </div>
            <span className="rk-pill-tag">Multi-Client Ledger</span>
          </div>

          <div className="rk-cards-stage">
            <div className="rk-card-float rk-card-back">
              <div className="rk-card-chip" />
              <div className="rk-card-num">•••• •••• •••• 8492</div>
              <div className="rk-card-foot">
                <span><small>SETTLEMENT</small>INSTANT UPI</span>
                <span><small>STATUS</small>ACTIVE</span>
              </div>
            </div>
            <div className="rk-card-float rk-card-front">
              <div className="rk-card-chip" />
              <div className="rk-card-num">•••• •••• •••• 3019</div>
              <div className="rk-card-foot">
                <span><small>REGISTER</small>ISOLATED WORKSPACE</span>
                <span><small>AUDIT</small>PROTECTED</span>
              </div>
            </div>
          </div>

          <div className="rk-visual-bottom">
            <h2>Every client gets a private, real-time card &amp; UPI ledger.</h2>
          </div>
        </div>

        {/* Right Sign-In / Sign-Up Form */}
        <div className="rk-login-form-side">
          <div className="rk-login-form-box">
            <h1>{isSignUp ? 'Create Account' : 'Welcome Back'}</h1>
            <p className="rk-login-sub">
              {isSignUp
                ? 'Set up your private ledger workspace in seconds.'
                : 'Sign in to access your private daily register.'}
            </p>

            <form onSubmit={handleSubmit}>
              <div className="rk-field">
                <label>Username</label>
                <div className="rk-input-wrap">
                  <User size={16} />
                  <input
                    type="text"
                    placeholder="e.g. lenin"
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    required
                  />
                </div>
              </div>

              <div className="rk-field">
                <label>Login Password</label>
                <div className="rk-input-wrap">
                  <Lock size={16} />
                  <input
                    type="password"
                    placeholder="Enter login password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    required
                  />
                </div>
              </div>

              {isSignUp && (
                <div className="rk-field">
                  <label>Edit / Delete Action Password</label>
                  <div className="rk-input-wrap">
                    <ShieldCheck size={16} />
                    <input
                      type="password"
                      placeholder="Protects edits & deletes (default: rkfinance@99)"
                      value={actionPassword}
                      onChange={(e) => setActionPassword(e.target.value)}
                    />
                  </div>
                </div>
              )}

              {error && <div className="error-msg">{error}</div>}

              <button type="submit" className="rk-submit-btn" disabled={loading}>
                {loading
                  ? 'Please wait...'
                  : isSignUp
                  ? <>Create Workspace <UserPlus size={16} /></>
                  : <>Sign In <ArrowRight size={16} /></>}
              </button>
            </form>

            <div className="rk-login-footer" style={{ marginTop: '1.25rem', textAlign: 'center' }}>
              <span style={{ fontSize: '0.84rem', color: '#8b95b0' }}>
                {isSignUp ? 'Already have an account? ' : "Don't have an account yet? "}
              </span>
              <button
                type="button"
                onClick={() => {
                  setIsSignUp(!isSignUp);
                  setError('');
                }}
                style={{
                  background: 'none',
                  border: 'none',
                  color: '#a78bfa',
                  fontWeight: 700,
                  cursor: 'pointer',
                  fontSize: '0.84rem',
                  textDecoration: 'underline',
                }}
              >
                {isSignUp ? 'Sign In' : 'Sign Up'}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
