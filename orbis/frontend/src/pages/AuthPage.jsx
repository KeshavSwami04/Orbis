import React, { useEffect, useRef, useState } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { useAuthStore } from '../store/authStore';
import OrbisLogo from '../components/OrbisLogo';
import './AuthPage.css';

/**
 * AuthPage — Orbis combined Login / Register experience.
 */
export default function AuthPage() {
    const navigate = useNavigate();
    const location = useLocation();

    const login = useAuthStore((s) => s.login);
    const register = useAuthStore((s) => s.register);
    const googleLogin = useAuthStore((s) => s.googleLogin);

    const [isLoginActive, setIsLoginActive] = useState(location.pathname === '/login');

    const [loginForm, setLoginForm] = useState({ email: '', password: '' });
    const [loginError, setLoginError] = useState('');
    const [loginLoading, setLoginLoading] = useState(false);
    const googleButtonRef = useRef(null);

    const [regForm, setRegForm] = useState({
        name: '',
        email: '',
        password: '',
        role: 'STUDENT',
        current_level: '',
    });
    const [regError, setRegError] = useState('');
    const [regLoading, setRegLoading] = useState(false);

    const getErrorMessage = (err, fallback) => {
        const d = err?.response?.data;
        if (!d) return fallback;
        if (Array.isArray(d) && typeof d[0] === 'string') return d[0];
        if (typeof d.detail === 'string') return d.detail;
        if (typeof d.non_field_errors?.[0] === 'string') return d.non_field_errors[0];
        const first = Object.values(d).find((v) => Array.isArray(v) && typeof v[0] === 'string');
        if (first) return first[0];
        return fallback;
    };

    useEffect(() => {
        const clientId = import.meta.env.VITE_GOOGLE_CLIENT_ID;
        if (!clientId) return;

        const handleCredentialResponse = async (response) => {
            setLoginError('');
            setLoginLoading(true);
            try {
                const data = await googleLogin({ id_token: response.credential });
                if (data.role === 'SENIOR' && !data.profile_completed) {
                    navigate('/onboarding/senior');
                } else {
                    navigate(data.role === 'SENIOR' ? '/dashboard/senior' : '/dashboard/student');
                }
            } catch (err) {
                const msg = getErrorMessage(err, 'Google login failed');
                if (msg.toLowerCase().includes('register')) {
                    setLoginError('No account found. Switching to registration...');
                    setTimeout(() => setIsLoginActive(false), 1500);
                } else {
                    setLoginError(msg);
                }
            } finally {
                setLoginLoading(false);
            }
        };

        const initializeGoogle = () => {
            if (!window.google || !googleButtonRef.current) return;

            window.google.accounts.id.initialize({
                client_id: clientId,
                callback: handleCredentialResponse,
                auto_select: false,
            });

            window.google.accounts.id.renderButton(googleButtonRef.current, {
                type: 'standard',
                theme: 'filled_black',
                size: 'large',
                text: 'signin_with',
                shape: 'pill',
            });
        };

        if (window.google?.accounts) {
            initializeGoogle();
            return;
        }

        const existing = document.getElementById('google-identity-script');
        if (existing) {
            existing.addEventListener('load', initializeGoogle);
            return () => existing.removeEventListener('load', initializeGoogle);
        }

        const script = document.createElement('script');
        script.src = 'https://accounts.google.com/gsi/client';
        script.async = true;
        script.defer = true;
        script.id = 'google-identity-script';
        script.onload = initializeGoogle;
        document.body.appendChild(script);

        return () => { script.onload = null; };
    }, [googleLogin, navigate]);

    useEffect(() => {
        if (!isLoginActive) return;
        const clientId = import.meta.env.VITE_GOOGLE_CLIENT_ID;
        if (!clientId || !window.google?.accounts || !googleButtonRef.current) return;

        const t = setTimeout(() => {
            if (!googleButtonRef.current) return;
            googleButtonRef.current.innerHTML = '';
            window.google.accounts.id.renderButton(googleButtonRef.current, {
                type: 'standard',
                theme: 'filled_black',
                size: 'large',
                text: 'signin_with',
                shape: 'pill',
            });
        }, 550);

        return () => clearTimeout(t);
    }, [isLoginActive]);

    const handleLogin = async (e) => {
        e.preventDefault();
        setLoginError('');
        setLoginLoading(true);
        try {
            const data = await login(loginForm);
            if (data.role === 'SENIOR' && !data.profile_completed) {
                navigate('/onboarding/senior');
            } else {
                navigate(data.role === 'SENIOR' ? '/dashboard/senior' : '/dashboard/student');
            }
        } catch (err) {
            setLoginError(getErrorMessage(err, 'Login failed'));
        } finally {
            setLoginLoading(false);
        }
    };

    const handleRegister = async (e) => {
        e.preventDefault();
        setRegError('');
        setRegLoading(true);
        try {
            const data = await register(regForm);
            if (data.role === 'SENIOR' && !data.profile_completed) {
                navigate('/onboarding/senior');
            } else {
                navigate(data.role === 'SENIOR' ? '/dashboard/senior' : '/dashboard/student');
            }
        } catch (err) {
            setRegError(getErrorMessage(err, 'Registration failed'));
        } finally {
            setRegLoading(false);
        }
    };

    const togglePanel = (toLogin) => {
        setIsLoginActive(toLogin);
        window.history.replaceState(null, '', toLogin ? '/login' : '/register');
    };

    return (
        <div className="auth-page">
            <div className="auth-brand">
                <OrbisLogo size={30} subtitle="AI Peer Mentorship" />
            </div>

            <div className={`auth-container ${isLoginActive ? 'login-active' : 'register-active'}`}>
                {/* REGISTER FORM */}
                <div className="auth-form-container register-form">
                    <form className="auth-form" onSubmit={handleRegister}>
                        <h2>Create account</h2>
                        <p className="auth-subtitle">Join the Orbis mentorship network</p>

                        <div className="auth-input-group">
                            <label className="auth-input-label" htmlFor="reg-name">Full name</label>
                            <input
                                id="reg-name"
                                type="text"
                                placeholder="Ada Lovelace"
                                value={regForm.name}
                                onChange={(e) => setRegForm({ ...regForm, name: e.target.value })}
                                required
                            />
                        </div>
                        <div className="auth-input-group">
                            <label className="auth-input-label" htmlFor="reg-email">College email</label>
                            <input
                                id="reg-email"
                                type="email"
                                placeholder="you@iitj.ac.in"
                                value={regForm.email}
                                onChange={(e) => setRegForm({ ...regForm, email: e.target.value })}
                                required
                            />
                        </div>
                        <div className="auth-input-group">
                            <label className="auth-input-label" htmlFor="reg-password">Password</label>
                            <input
                                id="reg-password"
                                type="password"
                                placeholder="Minimum 8 characters"
                                value={regForm.password}
                                onChange={(e) => setRegForm({ ...regForm, password: e.target.value })}
                                required
                            />
                        </div>
                        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                            <div className="auth-input-group">
                                <label className="auth-input-label" htmlFor="reg-role">Role</label>
                                <select
                                    id="reg-role"
                                    value={regForm.role}
                                    onChange={(e) => setRegForm({ ...regForm, role: e.target.value })}
                                >
                                    <option value="STUDENT">Student</option>
                                    <option value="SENIOR">Senior Mentor</option>
                                </select>
                            </div>
                            <div className="auth-input-group">
                                <label className="auth-input-label" htmlFor="reg-level">Level (optional)</label>
                                <input
                                    id="reg-level"
                                    type="text"
                                    placeholder="e.g. 2nd Year"
                                    value={regForm.current_level}
                                    onChange={(e) => setRegForm({ ...regForm, current_level: e.target.value })}
                                />
                            </div>
                        </div>

                        <button type="submit" className="auth-submit-btn" disabled={regLoading}>
                            {regLoading ? 'Creating account...' : 'Create Account'}
                        </button>

                        {regError && <p className="auth-error">{regError}</p>}
                    </form>
                </div>

                {/* LOGIN FORM */}
                <div className="auth-form-container login-form">
                    <form className="auth-form" onSubmit={handleLogin}>
                        <h2>Welcome back</h2>
                        <p className="auth-subtitle">Sign in to your Orbis workspace</p>

                        <div className="auth-input-group">
                            <label className="auth-input-label" htmlFor="login-email">College email</label>
                            <input
                                id="login-email"
                                type="email"
                                placeholder="you@iitj.ac.in"
                                value={loginForm.email}
                                onChange={(e) => setLoginForm({ ...loginForm, email: e.target.value })}
                                required
                            />
                        </div>
                        <div className="auth-input-group">
                            <label className="auth-input-label" htmlFor="login-password">Password</label>
                            <input
                                id="login-password"
                                type="password"
                                placeholder="Enter your password"
                                value={loginForm.password}
                                onChange={(e) => setLoginForm({ ...loginForm, password: e.target.value })}
                                required
                            />
                        </div>

                        <button type="submit" className="auth-submit-btn" disabled={loginLoading}>
                            {loginLoading ? 'Signing in...' : 'Sign In'}
                        </button>

                        {loginError && <p className="auth-error">{loginError}</p>}

                        {import.meta.env.VITE_GOOGLE_CLIENT_ID && (
                            <>
                                <div className="auth-divider">or continue with</div>
                                <div className="auth-google-container">
                                    <div ref={googleButtonRef} />
                                </div>
                            </>
                        )}
                    </form>
                </div>

                {/* SLIDING PANEL */}
                <div className="auth-overlay">
                    <div className="auth-overlay-inner">
                        <span className="auth-overlay-badge">Orbis Mentorship AI</span>
                        {isLoginActive ? (
                            <>
                                <h2>New to Orbis?</h2>
                                <p>
                                    Connect with verified senior mentors, get instant AI-assisted guidance,
                                    and track trustworthy answers across your domains.
                                </p>
                                <ul className="auth-overlay-highlights">
                                    <li>Trust-scored senior mentor matching</li>
                                    <li>Instant provisional RAG synthesis</li>
                                    <li>Transparent consensus &amp; conflict checks</li>
                                </ul>
                                <button
                                    type="button"
                                    className="auth-toggle-btn"
                                    onClick={() => togglePanel(false)}
                                >
                                    Create an account
                                </button>
                            </>
                        ) : (
                            <>
                                <h2>Already on Orbis?</h2>
                                <p>
                                    Sign in to pick up active queries, check your mentor inbox,
                                    and continue direct conversations.
                                </p>
                                <ul className="auth-overlay-highlights">
                                    <li>Role-tailored student &amp; mentor workspaces</li>
                                    <li>Real-time query tracking &amp; follow-ups</li>
                                    <li>Structured 1-on-1 mentorship threads</li>
                                </ul>
                                <button
                                    type="button"
                                    className="auth-toggle-btn"
                                    onClick={() => togglePanel(true)}
                                >
                                    Sign in instead
                                </button>
                            </>
                        )}
                    </div>
                </div>

                {/* MOBILE TOGGLE */}
                <div className="mobile-toggle">
                    {isLoginActive ? (
                        <span>
                            Don&apos;t have an account?{' '}
                            <a onClick={() => togglePanel(false)}>Create account</a>
                        </span>
                    ) : (
                        <span>
                            Already have an account?{' '}
                            <a onClick={() => togglePanel(true)}>Sign in</a>
                        </span>
                    )}
                </div>
            </div>
        </div>
    );
}
