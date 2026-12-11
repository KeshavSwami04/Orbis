import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuthStore } from '../store/authStore';
import { getUserDomains, addDomain } from '../api/domains';
import { getStudentQueries } from '../api/query';
import DomainBadge from '../components/DomainBadge';
import QueryCard from '../components/QueryCard';
import EffectsLayout from '../components/EffectsLayout';
import './StudentDashboard.css';

function normalizeList(data) {
    if (Array.isArray(data)) return data;
    if (Array.isArray(data?.results)) return data.results;
    return [];
}

/**
 * StudentDashboard — Orbis student workspace backed strictly by live API data.
 */
export default function StudentDashboard() {
    const user = useAuthStore((s) => s.user);
    const userId = useAuthStore((s) => s.userId);

    const [domains, setDomains] = useState([]);
    const [queries, setQueries] = useState([]);
    const [newDomain, setNewDomain] = useState('');
    const [loadingDomains, setLoadingDomains] = useState(true);
    const [loadingQueries, setLoadingQueries] = useState(true);
    const [addingDomain, setAddingDomain] = useState(false);
    const [domainError, setDomainError] = useState('');

    useEffect(() => {
        if (!userId) return;

        setLoadingDomains(true);
        getUserDomains(userId)
            .then((data) => setDomains(normalizeList(data)))
            .catch(() => setDomains([]))
            .finally(() => setLoadingDomains(false));

        setLoadingQueries(true);
        getStudentQueries(userId)
            .then((data) => setQueries(normalizeList(data)))
            .catch(() => setQueries([]))
            .finally(() => setLoadingQueries(false));
    }, [userId]);

    const handleAddDomain = async (e) => {
        e.preventDefault();
        if (!newDomain.trim() || !userId) return;
        setAddingDomain(true);
        setDomainError('');
        try {
            const result = await addDomain({ user_id: userId, raw_interest_text: newDomain.trim() });
            setDomains((prev) =>
                prev.some((d) => d.domain_id === result.domain_id) ? prev : [...prev, result]
            );
            setNewDomain('');
        } catch (err) {
            setDomainError(err?.response?.data?.detail || 'Could not add domain. Please try again.');
        } finally {
            setAddingDomain(false);
        }
    };

    const resolvedCount = queries.filter((q) => q.is_resolved || q.status === 'RESOLVED').length;
    const activeCount = queries.length - resolvedCount;
    const recentQueries = queries.slice(0, 3);

    return (
        <EffectsLayout
            eyebrow="Student Workspace"
            title={`Welcome back, ${user?.name || 'Student'}`}
            tagline="Track your active questions, refine your learning domains, and connect with verified senior mentors."
            actions={
                <>
                    <Link to="/query" className="btn-primary">Ask a Question</Link>
                    <Link to="/mentor-match" className="btn-secondary">Discover Mentors</Link>
                </>
            }
        >
            {/* Welcome / Overview Banner */}
            <section className="sd-welcome-card">
                <div>
                    <span className="badge badge-cyan">
                        {user?.current_level ? user.current_level : 'Student Account'}
                    </span>
                    <h2 className="sd-welcome-title">AI-guided mentoring, backed by senior consensus</h2>
                    <p className="sd-welcome-desc">
                        Submit a question to get an immediate provisional RAG response while matched seniors review
                        and synthesize trusted advice.
                    </p>
                </div>
                <div className="sd-hero-actions">
                    <Link to="/mentor-match" className="btn-primary">
                        Find Mentors &amp; Peers
                    </Link>
                    <Link to="/messages" className="btn-secondary">
                        Open Messages
                    </Link>
                </div>
            </section>

            {/* Real Metrics Grid */}
            <section className="orbis-stats-grid" aria-label="Overview statistics">
                <div className="stat-card">
                    <p className="stat-value">{loadingDomains ? '—' : domains.length}</p>
                    <p className="stat-label">Interest Domains</p>
                </div>
                <div className="stat-card">
                    <p className="stat-value">{loadingQueries ? '—' : queries.length}</p>
                    <p className="stat-label">Total Queries</p>
                </div>
                <div className="stat-card">
                    <p className="stat-value" style={{ color: 'var(--cyan)' }}>
                        {loadingQueries ? '—' : activeCount}
                    </p>
                    <p className="stat-label">Active / Pending</p>
                </div>
                <div className="stat-card">
                    <p className="stat-value" style={{ color: 'var(--success)' }}>
                        {loadingQueries ? '—' : resolvedCount}
                    </p>
                    <p className="stat-label">Resolved Queries</p>
                </div>
            </section>

            {/* Two-column workspace: Domains + Discovery/Actions */}
            <section className="orbis-grid-2" style={{ marginBottom: 24 }}>
                <div className="fx-glass" style={{ marginBottom: 0 }}>
                    <h3 className="fx-section-title">Your Learning Domains</h3>
                    {loadingDomains ? (
                        <p style={{ color: 'var(--text-muted)', fontSize: '0.88rem' }}>Loading domains...</p>
                    ) : domains.length === 0 ? (
                        <p style={{ color: 'var(--text-secondary)', fontSize: '0.88rem', marginBottom: 14 }}>
                            No domains added yet. Add a topic below to unlock tailored mentor matches and queries.
                        </p>
                    ) : (
                        <div className="sd-domain-area">
                            {domains.map((d) => (
                                <DomainBadge key={d.domain_id} domain={d} />
                            ))}
                        </div>
                    )}

                    <form onSubmit={handleAddDomain} className="sd-add-form">
                        <input
                            type="text"
                            placeholder="Add a domain (e.g. Machine Learning)"
                            value={newDomain}
                            onChange={(e) => setNewDomain(e.target.value)}
                            className="dark-input"
                            style={{ flex: '1 1 200px' }}
                        />
                        <button
                            type="submit"
                            disabled={addingDomain || !newDomain.trim()}
                            className="btn-primary"
                        >
                            {addingDomain ? 'Adding...' : '+ Add'}
                        </button>
                    </form>
                    {domainError && <p className="msg-error" style={{ marginTop: 10 }}>{domainError}</p>}
                </div>

                <div className="sd-discovery-card">
                    <div>
                        <span className="badge badge-role" style={{ marginBottom: 10 }}>Mentor Discovery</span>
                        <h3 className="fx-section-title" style={{ marginBottom: 6 }}>
                            Match with trust-scored seniors &amp; peers
                        </h3>
                        <p style={{ color: 'var(--text-secondary)', fontSize: '0.87rem', margin: 0 }}>
                            Explore experienced mentors ranked by trust score and availability across your selected domains,
                            or connect with peers studying similar topics.
                        </p>
                    </div>

                    <div className="sd-action-list">
                        <Link to="/mentor-match" className="quick-link">
                            <span>Explore Mentor &amp; Peer Matches</span>
                            <span style={{ color: 'var(--cyan)' }}>→</span>
                        </Link>
                        <Link to="/query" className="quick-link">
                            <span>Submit a New Query</span>
                            <span style={{ color: 'var(--accent-hover)' }}>→</span>
                        </Link>
                        <Link to="/messages" className="quick-link">
                            <span>Direct Conversations</span>
                            <span style={{ color: 'var(--text-secondary)' }}>→</span>
                        </Link>
                    </div>
                </div>
            </section>

            {/* Recent Activity */}
            <section>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12, gap: 12, flexWrap: 'wrap' }}>
                    <h3 className="fx-section-title" style={{ margin: 0 }}>Recent Query Activity</h3>
                    <Link to="/query" className="btn-ghost" style={{ fontSize: '0.82rem' }}>
                        View all queries →
                    </Link>
                </div>

                {loadingQueries ? (
                    <div className="fx-glass">
                        <p style={{ color: 'var(--text-muted)', margin: 0 }}>Loading recent queries...</p>
                    </div>
                ) : recentQueries.length === 0 ? (
                    <div className="fx-glass" style={{ textAlign: 'center', padding: 32 }}>
                        <p style={{ color: 'var(--text-secondary)', marginBottom: 14 }}>
                            You haven&apos;t submitted any questions yet.
                        </p>
                        <Link to="/query" className="btn-primary">Ask your first question</Link>
                    </div>
                ) : (
                    recentQueries.map((q) => <QueryCard key={q.query_id} query={q} />)
                )}
            </section>
        </EffectsLayout>
    );
}
