import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuthStore } from '../store/authStore';
import { getSeniorPendingQueries } from '../api/query';
import { getUserDomains } from '../api/domains';
import DomainBadge from '../components/DomainBadge';
import EffectsLayout from '../components/EffectsLayout';

function normalizeList(data) {
    if (Array.isArray(data)) return data;
    if (Array.isArray(data?.results)) return data.results;
    return [];
}

export default function SeniorDashboard() {
    const user = useAuthStore((s) => s.user);
    const userId = useAuthStore((s) => s.userId);

    const [pendingQueries, setPendingQueries] = useState([]);
    const [domains, setDomains] = useState([]);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        if (!userId) return;
        setLoading(true);
        Promise.all([
            getSeniorPendingQueries(userId).catch(() => []),
            getUserDomains(userId).catch(() => []),
        ])
            .then(([pendingData, domainData]) => {
                setPendingQueries(normalizeList(pendingData));
                setDomains(normalizeList(domainData));
            })
            .finally(() => setLoading(false));
    }, [userId]);

    const recentPending = pendingQueries.slice(0, 4);

    return (
        <EffectsLayout
            eyebrow="Mentor Workspace"
            title={`Welcome back, ${user?.name || 'Mentor'}`}
            tagline="Review incoming student questions, manage your mentoring load, and keep your expertise domains current."
            actions={
                <>
                    <Link to="/inbox" className="btn-primary">Open Mentor Inbox</Link>
                    <Link to="/messages" className="btn-secondary">Messages</Link>
                </>
            }
        >
            {/* Availability & KPI Row */}
            <section className="orbis-stats-grid">
                <div className="stat-card">
                    <p className="stat-value">{loading ? '—' : pendingQueries.length}</p>
                    <p className="stat-label">Pending Queries in Inbox</p>
                </div>
                <div className="stat-card">
                    <p className="stat-value" style={{ color: 'var(--cyan)' }}>
                        {user?.active_load ?? 0}
                    </p>
                    <p className="stat-label">Active Mentorship Load</p>
                </div>
                <div className="stat-card">
                    <p className="stat-value" style={{ color: 'var(--accent-hover)' }}>
                        {loading ? '—' : domains.length}
                    </p>
                    <p className="stat-label">Expertise Domains</p>
                </div>
                <div className="stat-card">
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 4 }}>
                        <span className={`status-dot ${user?.availability ? 'online' : 'offline'}`} />
                        <span style={{ fontSize: '1.05rem', fontWeight: 700, color: 'var(--text-heading)' }}>
                            {user?.availability ? 'Available' : 'Paused'}
                        </span>
                    </div>
                    <p className="stat-label">Mentoring Status</p>
                </div>
            </section>

            {/* Two-column workspace */}
            <section className="orbis-grid-2">
                {/* Pending Query Activity */}
                <div className="fx-glass" style={{ marginBottom: 0 }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
                        <h3 className="fx-section-title" style={{ margin: 0 }}>Pending Query Queue</h3>
                        <Link to="/inbox" className="btn-ghost" style={{ fontSize: '0.8rem' }}>
                            Respond in Inbox →
                        </Link>
                    </div>

                    {loading ? (
                        <p style={{ color: 'var(--text-muted)', fontSize: '0.88rem' }}>Loading pending queries...</p>
                    ) : recentPending.length === 0 ? (
                        <div style={{ padding: '20px 0', textAlign: 'center' }}>
                            <p style={{ color: 'var(--text-secondary)', fontSize: '0.9rem', margin: 0 }}>
                                Your inbox is clear — no pending queries right now.
                            </p>
                        </div>
                    ) : (
                        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                            {recentPending.map((q) => (
                                <Link
                                    key={q.query_id}
                                    to="/inbox"
                                    className="list-item"
                                    style={{ display: 'block', marginBottom: 0, textDecoration: 'none' }}
                                >
                                    <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, marginBottom: 4 }}>
                                        <span className="badge badge-pending">{q.status || 'PENDING'}</span>
                                        <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                                            {q.timestamp ? new Date(q.timestamp).toLocaleDateString() : 'Recent'}
                                        </span>
                                    </div>
                                    <p style={{ margin: 0, fontSize: '0.88rem', color: 'var(--text-primary)' }}>
                                        {(q.content || '').slice(0, 110)}{(q.content || '').length > 110 ? '…' : ''}
                                    </p>
                                </Link>
                            ))}
                        </div>
                    )}
                </div>

                {/* Expertise & Quick Actions */}
                <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
                    <div className="fx-glass" style={{ marginBottom: 0 }}>
                        <h3 className="fx-section-title">Your Expertise Domains</h3>
                        {loading ? (
                            <p style={{ color: 'var(--text-muted)', fontSize: '0.88rem' }}>Loading domains...</p>
                        ) : domains.length === 0 ? (
                            <p style={{ color: 'var(--text-secondary)', fontSize: '0.88rem', margin: 0 }}>
                                No domains listed yet. Add domains from your profile to receive relevant queries.
                            </p>
                        ) : (
                            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                                {domains.map((d) => (
                                    <DomainBadge key={d.domain_id} domain={d} />
                                ))}
                            </div>
                        )}
                    </div>

                    <div className="fx-glass" style={{ marginBottom: 0 }}>
                        <h3 className="fx-section-title">Quick Actions</h3>
                        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                            <Link to="/inbox" className="quick-link">
                                <span>Review &amp; Answer Pending Queries</span>
                                <span style={{ color: 'var(--cyan)' }}>→</span>
                            </Link>
                            <Link to="/messages" className="quick-link">
                                <span>Check Direct Message Requests</span>
                                <span style={{ color: 'var(--accent-hover)' }}>→</span>
                            </Link>
                            <Link to="/profile" className="quick-link">
                                <span>Update Availability &amp; Achievements</span>
                                <span style={{ color: 'var(--text-secondary)' }}>→</span>
                            </Link>
                        </div>
                    </div>
                </div>
            </section>
        </EffectsLayout>
    );
}
