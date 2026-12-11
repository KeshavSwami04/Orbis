import React, { useEffect, useState, useRef } from 'react';
import { Link } from 'react-router-dom';
import { useAuthStore } from '../store/authStore';
import { getUserDomains } from '../api/domains';
import { submitQuery, getQueryStatus, getStudentQueries } from '../api/query';
import DomainBadge from '../components/DomainBadge';
import QueryCard from '../components/QueryCard';
import EffectsLayout from '../components/EffectsLayout';

function normalizeList(data) {
    if (Array.isArray(data)) return data;
    if (Array.isArray(data?.results)) return data.results;
    return [];
}

export default function QueryPage() {
    const userId = useAuthStore((s) => s.userId);

    const [content, setContent] = useState('');
    const [selectedDomains, setSelectedDomains] = useState([]);
    const [userDomains, setUserDomains] = useState([]);
    const [loading, setLoading] = useState(false);
    const [polling, setPolling] = useState(false);
    const [timeoutMsg, setTimeoutMsg] = useState('');
    const [queries, setQueries] = useState([]);
    const intervalRef = useRef(null);
    const startTimeRef = useRef(null);

    useEffect(() => {
        if (!userId) return;
        getUserDomains(userId)
            .then((data) => setUserDomains(normalizeList(data)))
            .catch(() => { });
    }, [userId]);

    useEffect(() => {
        if (!userId) return;
        getStudentQueries(userId)
            .then((data) => setQueries(normalizeList(data)))
            .catch(() => { });
    }, [userId]);

    useEffect(() => {
        return () => { if (intervalRef.current) clearInterval(intervalRef.current); };
    }, []);

    const startPolling = (queryId) => {
        if (intervalRef.current) clearInterval(intervalRef.current);
        setPolling(true);
        setTimeoutMsg('');
        startTimeRef.current = Date.now();
        intervalRef.current = setInterval(async () => {
            try {
                const statusData = await getQueryStatus(queryId);
                setQueries((prev) =>
                    prev.map((q) =>
                        q.query_id === queryId
                            ? { ...q, ...statusData, is_resolved: statusData.status === 'RESOLVED' || statusData.is_resolved }
                            : q
                    )
                );
                if (statusData.status === 'RESOLVED' || statusData.final_answer) {
                    clearInterval(intervalRef.current);
                    intervalRef.current = null;
                    setPolling(false);
                }
            } catch { /* keep polling */ }
            if (Date.now() - startTimeRef.current > 5 * 60 * 1000) {
                clearInterval(intervalRef.current);
                intervalRef.current = null;
                setPolling(false);
                setTimeoutMsg('Still awaiting senior mentor responses. Your query remains active.');
            }
        }, 10000);
    };

    const toggleDomain = (domain) => {
        setSelectedDomains((prev) => {
            const isSelected = prev.some((d) => d.domain_id === domain.domain_id);
            if (isSelected) {
                return prev.filter((d) => d.domain_id !== domain.domain_id);
            }
            return [...prev, domain];
        });
    };

    const handleSubmit = async (e) => {
        e.preventDefault();
        if (!content.trim() || selectedDomains.length === 0 || !userId) return;

        const questionText = content.trim();
        const tempId = `temp-${Date.now()}`;

        const optimisticQuery = {
            query_id: tempId,
            content: questionText,
            status: 'SUBMITTING',
            provisional_answer: null,
            _pending: true,
        };
        setQueries((prev) => [optimisticQuery, ...prev]);
        setContent('');
        setSelectedDomains([]);
        setLoading(true);

        try {
            const response = await submitQuery({
                student_id: userId,
                domain_ids: selectedDomains.map((d) => d.domain_id),
                content: questionText,
            });
            const newQuery = { ...response, content: questionText };
            setQueries((prev) =>
                prev.map((q) => (q.query_id === tempId ? newQuery : q))
            );
            startPolling(response.query_id);
        } catch {
            setQueries((prev) =>
                prev.map((q) =>
                    q.query_id === tempId
                        ? { ...q, status: 'FAILED', _pending: false, _failed: true }
                        : q
                )
            );
        } finally {
            setLoading(false);
        }
    };

    return (
        <EffectsLayout
            eyebrow="AI + Senior Pipeline"
            title="Ask a Mentorship Question"
            tagline="Select relevant domains and describe your question. Orbis generates a provisional answer while routing to matched seniors."
        >
            {/* Composer Card */}
            <div className="fx-glass">
                <h3 className="fx-section-title">1. Select Relevant Domains</h3>
                {userDomains.length === 0 ? (
                    <p style={{ color: 'var(--text-secondary)', fontSize: '0.88rem', marginBottom: 12 }}>
                        No domains configured yet.{' '}
                        <Link to="/dashboard/student">Add domains from your dashboard</Link> to submit a query.
                    </p>
                ) : (
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginBottom: 10 }}>
                        {userDomains.map((d) => (
                            <DomainBadge
                                key={d.domain_id}
                                domain={d}
                                selected={selectedDomains.some((s) => s.domain_id === d.domain_id)}
                                onClick={() => toggleDomain(d)}
                            />
                        ))}
                    </div>
                )}

                {selectedDomains.length > 0 && (
                    <p style={{ fontSize: '0.82rem', color: 'var(--text-secondary)', marginBottom: 16 }}>
                        Selected ({selectedDomains.length}):{' '}
                        <strong style={{ color: 'var(--cyan)' }}>
                            {selectedDomains.map((d) => d.name || d.domain_name).join(', ')}
                        </strong>
                    </p>
                )}

                <hr className="dark-divider" />

                <form onSubmit={handleSubmit}>
                    <label className="orbis-field-label" htmlFor="query-textarea">
                        2. Describe your question
                    </label>
                    <textarea
                        id="query-textarea"
                        placeholder="Include your goal, current background, and what options you are comparing..."
                        value={content}
                        onChange={(e) => setContent(e.target.value)}
                        rows={5}
                        className="dark-input"
                        style={{ marginBottom: 14 }}
                    />
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap' }}>
                        <span style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                            {selectedDomains.length === 0
                                ? 'Select at least one domain above to submit.'
                                : 'Matched seniors will be notified automatically.'}
                        </span>
                        <button
                            type="submit"
                            disabled={loading || !content.trim() || selectedDomains.length === 0}
                            className="btn-primary"
                        >
                            {loading ? 'Submitting...' : 'Submit Question'}
                        </button>
                    </div>
                </form>
            </div>

            {polling && (
                <div className="fx-glass" style={{ padding: 14, textAlign: 'center', borderColor: 'var(--cyan-border)' }}>
                    <p style={{ color: 'var(--cyan)', fontSize: '0.85rem', margin: 0 }}>
                        Live status check active — updating automatically as AI and mentor responses arrive.
                    </p>
                </div>
            )}
            {timeoutMsg && <p className="msg-error" style={{ marginBottom: 16 }}>{timeoutMsg}</p>}

            {/* Query Feed */}
            <section>
                <h3 className="fx-section-title">Your Queries ({queries.length})</h3>
                {queries.length === 0 ? (
                    <div className="fx-glass" style={{ textAlign: 'center', padding: 28 }}>
                        <p style={{ color: 'var(--text-secondary)', margin: 0 }}>
                            No queries yet. Submit your first question above.
                        </p>
                    </div>
                ) : (
                    queries.map((q) => (
                        <div key={q.query_id}>
                            {q._failed ? (
                                <div className="glass-card-static" style={{ padding: 20, marginBottom: 16 }}>
                                    <p style={{ margin: '0 0 10px', fontWeight: 500, color: 'var(--text-primary)' }}>{q.content}</p>
                                    <p className="msg-error" style={{ margin: 0 }}>
                                        Failed to submit query. Please verify your connection and try again.
                                    </p>
                                </div>
                            ) : (
                                <QueryCard query={q} />
                            )}
                        </div>
                    ))
                )}
            </section>
        </EffectsLayout>
    );
}
