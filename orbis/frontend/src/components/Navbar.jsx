import React, { useState } from 'react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import { useAuthStore } from '../store/authStore';
import OrbisLogo from './OrbisLogo';

const ROUTE_TITLES = {
    '/dashboard/student': 'Student Workspace',
    '/dashboard/senior': 'Mentor Workspace',
    '/mentor-match': 'Mentor & Peer Discovery',
    '/query': 'AI Mentorship Queries',
    '/inbox': 'Mentor Inbox',
    '/messages': 'Direct Messages',
    '/profile': 'Account Profile',
};

function getInitials(name) {
    if (!name) return 'O';
    const parts = name.trim().split(/\s+/);
    if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
    return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

function NavIcon({ name }) {
    const common = { width: 17, height: 17, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 1.9, strokeLinecap: 'round', strokeLinejoin: 'round' };
    switch (name) {
        case 'dashboard':
            return <svg {...common}><rect x="3" y="3" width="7" height="9" rx="1.5" /><rect x="14" y="3" width="7" height="5" rx="1.5" /><rect x="14" y="12" width="7" height="9" rx="1.5" /><rect x="3" y="16" width="7" height="5" rx="1.5" /></svg>;
        case 'discover':
            return <svg {...common}><circle cx="11" cy="11" r="7" /><path d="m21 21-4.3-4.3" /></svg>;
        case 'query':
            return <svg {...common}><path d="M12 3a9 9 0 0 0-9 9c0 2.4.9 4.5 2.4 6.1L4 21l3.2-.8A9 9 0 1 0 12 3Z" /><path d="M9.5 9.5a2.5 2.5 0 0 1 4.9.8c0 1.7-2.4 2.1-2.4 3.5" /><circle cx="12" cy="17" r=".6" fill="currentColor" /></svg>;
        case 'inbox':
            return <svg {...common}><polyline points="22 12 16 12 14 15 10 15 8 12 2 12" /><path d="M5.45 5.11 2 12v6a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-6l-3.45-6.89A2 2 0 0 0 16.76 4H7.24a2 2 0 0 0-1.79 1.11z" /></svg>;
        case 'messages':
            return <svg {...common}><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" /></svg>;
        case 'profile':
            return <svg {...common}><circle cx="12" cy="8" r="4" /><path d="M20 21a8 8 0 0 0-16 0" /></svg>;
        default:
            return null;
    }
}

/**
 * Navbar — Orbis persistent sidebar + sticky top bar with responsive mobile drawer.
 */
export default function Navbar({ user, children }) {
    const logout = useAuthStore((state) => state.logout);
    const roleFromStore = useAuthStore((state) => state.role);
    const navigate = useNavigate();
    const { pathname } = useLocation();
    const [mobileOpen, setMobileOpen] = useState(false);

    const effectiveRole = user?.role || roleFromStore;
    const isSenior = effectiveRole === 'SENIOR';

    const navItems = isSenior
        ? [
            { to: '/dashboard/senior', label: 'Dashboard', icon: 'dashboard' },
            { to: '/inbox', label: 'Senior Inbox', icon: 'inbox' },
            { to: '/messages', label: 'Messages', icon: 'messages' },
            { to: '/profile', label: 'Profile & Domains', icon: 'profile' },
        ]
        : [
            { to: '/dashboard/student', label: 'Dashboard', icon: 'dashboard' },
            { to: '/query', label: 'Ask a Query', icon: 'query' },
            { to: '/mentor-match', label: 'Find Mentors', icon: 'discover' },
            { to: '/messages', label: 'Messages', icon: 'messages' },
            { to: '/profile', label: 'Profile', icon: 'profile' },
        ];

    const matchedTitle = Object.entries(ROUTE_TITLES).find(([prefix]) =>
        pathname.startsWith(prefix)
    )?.[1] || 'Workspace';

    const handleLogout = async () => {
        setMobileOpen(false);
        await logout();
        navigate('/login');
    };

    return (
        <div className="orbis-shell">
            {/* Mobile drawer backdrop */}
            <div
                className={`orbis-sidebar-backdrop ${mobileOpen ? 'open' : ''}`}
                onClick={() => setMobileOpen(false)}
            />

            {/* Sidebar */}
            <aside className={`orbis-sidebar ${mobileOpen ? 'open' : ''}`} aria-label="Main navigation">
                <div className="orbis-sidebar-header">
                    <Link to="/" onClick={() => setMobileOpen(false)} style={{ textDecoration: 'none' }}>
                        <OrbisLogo size={28} subtitle="Mentorship AI" />
                    </Link>
                    <button
                        type="button"
                        className="orbis-sidebar-close-btn"
                        aria-label="Close navigation"
                        onClick={() => setMobileOpen(false)}
                    >
                        ✕
                    </button>
                </div>

                <nav className="orbis-sidebar-nav">
                    <div className="orbis-nav-section-label">
                        {isSenior ? 'Mentor Space' : 'Student Space'}
                    </div>
                    {navItems.map((item) => (
                        <NavLink
                            key={item.to}
                            to={item.to}
                            onClick={() => setMobileOpen(false)}
                            className={({ isActive }) =>
                                `orbis-nav-link ${isActive ? 'active' : ''}`
                            }
                        >
                            <NavIcon name={item.icon} />
                            <span>{item.label}</span>
                        </NavLink>
                    ))}
                </nav>

                {user && (
                    <div className="orbis-sidebar-footer">
                        <Link
                            to="/profile"
                            onClick={() => setMobileOpen(false)}
                            className="orbis-user-card"
                        >
                            <span className="orbis-avatar">{getInitials(user.name)}</span>
                            <div style={{ minWidth: 0, flex: 1 }}>
                                <div style={{
                                    fontSize: '0.84rem',
                                    fontWeight: 600,
                                    color: 'var(--text-heading)',
                                    whiteSpace: 'nowrap',
                                    overflow: 'hidden',
                                    textOverflow: 'ellipsis',
                                }}>
                                    {user.name}
                                </div>
                                <div style={{ fontSize: '0.72rem', color: 'var(--cyan)' }}>
                                    {user.role}
                                </div>
                            </div>
                        </Link>
                        <button
                            type="button"
                            onClick={handleLogout}
                            className="btn-ghost"
                            style={{ width: '100%', justifyContent: 'center' }}
                        >
                            Sign out
                        </button>
                    </div>
                )}
            </aside>

            {/* Main area */}
            <div className="orbis-main-area">
                <header className="orbis-topbar">
                    <div className="orbis-topbar-left">
                        <button
                            type="button"
                            className="orbis-mobile-menu-btn"
                            aria-label="Open navigation"
                            onClick={() => setMobileOpen(true)}
                        >
                            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
                                <line x1="3" y1="6" x2="21" y2="6" />
                                <line x1="3" y1="12" x2="21" y2="12" />
                                <line x1="3" y1="18" x2="21" y2="18" />
                            </svg>
                        </button>
                        <span style={{ fontSize: '0.88rem', fontWeight: 600, color: 'var(--text-primary)' }}>
                            {matchedTitle}
                        </span>
                    </div>

                    <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                        {user ? (
                            <>
                                <span className="badge badge-role">{user.role}</span>
                                <Link to="/profile" className="btn-ghost" style={{ padding: '5px 12px' }}>
                                    {user.name}
                                </Link>
                            </>
                        ) : (
                            <div style={{ display: 'flex', gap: 8 }}>
                                <Link to="/login" className="btn-ghost">Sign in</Link>
                                <Link to="/register" className="btn-primary" style={{ padding: '7px 14px' }}>Get started</Link>
                            </div>
                        )}
                    </div>
                </header>

                <div className="orbis-workspace-content">
                    {children}
                </div>
            </div>
        </div>
    );
}
