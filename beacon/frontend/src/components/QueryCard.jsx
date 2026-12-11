import React, { useState, useEffect } from 'react';
import ReactMarkdown from 'react-markdown';
import ProvisionalAnswerBox from './ProvisionalAnswerBox';
import ConflictAlert from './ConflictAlert';
import { submitFollowUp, rateQuery, submitFollowThrough, finalizeQuery, getQueryStatus } from '../api/query';
import { useAuthStore } from '../store/authStore';

/**
 * QueryCard — Orbis query lifecycle card (provisional answer, response progress, synthesis, rating, follow-ups).
 */
export default function QueryCard({ query: initialQuery }) {
    const userId = useAuthStore((s) => s.userId);
    const [query, setQuery] = useState(initialQuery);
    const [followUpText, setFollowUpText] = useState('');
    const [followUpResult, setFollowUpResult] = useState(null);
    const [followUpLoading, setFollowUpLoading] = useState(false);

    const [hoverStar, setHoverStar] = useState(0);
    const [ratingLoading, setRatingLoading] = useState(false);
    const [ratingMsg, setRatingMsg] = useState('');

    const [ftLoading, setFtLoading] = useState(false);
    const [ftMsg, setFtMsg] = useState('');
    const [showProofInput, setShowProofInput] = useState(false);
    const [proofUrl, setProofUrl] = useState('');

    const [finalizeLoading, setFinalizeLoading] = useState(false);
    const [finalizeError, setFinalizeError] = useState('');
    const [timeRemaining, setTimeRemaining] = useState(null);

    if (!query) return null;

    const isResolved = query.is_resolved || query.status === 'RESOLVED';
    const canFinalize = query.can_finalize || (
        !isResolved && (query.responses_received > 0 || query.faq_completed_count > 0)
    );

    useEffect(() => {
        if (isResolved || !query.response_deadline) return;
        const deadline = new Date(query.response_deadline);
        const tick = () => {
            const now = new Date();
            const diff = Math.max(0, Math.floor((deadline - now) / 1000));
            setTimeRemaining(diff);
        };
        tick();
        const interval = setInterval(tick, 1000);
        return () => clearInterval(interval);
    }, [query.response_deadline, isResolved]);

    useEffect(() => {
        if (isResolved || !query.query_id || query._pending) return;
        const poll = async () => {
            try {
                const statusData = await getQueryStatus(query.query_id);
                setQuery((prev) => ({ ...prev, ...statusData }));
            } catch { /* ignore */ }
        };
        const interval = setInterval(poll, 15000);
        return () => clearInterval(interval);
    }, [query.query_id, isResolved, query._pending]);

    const formatTime = (seconds) => {
        if (seconds == null) return '';
        const h = Math.floor(seconds / 3600);
        const m = Math.floor((seconds % 3600) / 60);
        const s = seconds % 60;
        if (h > 0) return `${h}h ${m}m`;
        if (m > 0) return `${m}m ${s}s`;
        return `${s}s`;
    };

    const handleFinalize = async () => {
        setFinalizeLoading(true);
        setFinalizeError('');
        try {
            const result = await finalizeQuery(query.query_id, { student_id: userId });
            setQuery((prev) => ({
                ...prev,
                ...result,
                is_resolved: true,
                status: 'RESOLVED',
            }));
        } catch (err) {
            setFinalizeError(err?.response?.data?.error || err?.response?.data?.detail || 'Failed to finalize.');
        } finally {
            setFinalizeLoading(false);
        }
    };

    const handleRate = async (rating) => {
        setRatingLoading(true);
        setRatingMsg('');
        try {
            await rateQuery(query.query_id, { student_id: userId, rating });
            setQuery((prev) => ({ ...prev, student_rating: rating }));
            setRatingMsg('Thank you for your rating.');
        } catch {
            setRatingMsg('Failed to submit rating.');
        } finally {
            setRatingLoading(false);
        }
    };

    const handleFollowThrough = async (success) => {
        setFtLoading(true);
        setFtMsg('');
        try {
            await submitFollowThrough(query.query_id, {
                student_id: userId,
                success,
                proof_url: proofUrl.trim() || '',
            });
            setQuery((prev) => ({ ...prev, follow_through_success: success, follow_through_proof: proofUrl.trim() }));
            setFtMsg(success ? 'Outcome recorded — glad it helped.' : 'Outcome recorded — thanks for the feedback.');
            setShowProofInput(false);
        } catch {
            setFtMsg('Failed to submit outcome.');
        } finally {
            setFtLoading(false);
        }
    };

    const handleFollowUp = async (e) => {
        e.preventDefault();
        if (!followUpText.trim()) return;
        setFollowUpLoading(true);
        setFollowUpResult(null);
        try {
            const result = await submitFollowUp(query.query_id, {
                student_id: userId,
                content: followUpText.trim(),
            });
            setFollowUpResult(result);
        } catch {
            setFollowUpResult({ source: 'ERROR', message: 'Failed to submit follow-up. Please try again.' });
        } finally {
            setFollowUpLoading(false);
        }
    };

    return (
        <div className="glass-card-static" style={{ padding: 20, marginBottom: 16 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12, flexWrap: 'wrap', marginBottom: 10 }}>
                {query.content && (
                    <p style={{ margin: 0, fontWeight: 600, fontSize: '0.96rem', color: 'var(--text-heading)', flex: '1 1 280px' }}>
                        {query.content}
                    </p>
                )}
                <span className={`badge ${isResolved ? 'badge-resolved' : 'badge-pending'}`}>
                    {isResolved ? 'Resolved' : query.status || 'Pending'}
                </span>
            </div>

            {!isResolved && (
                <ProvisionalAnswerBox
                    answer={query.provisional_answer}
                    disclaimer={query.disclaimer}
                    followups={query.predicted_followups}
                />
            )}

            {!isResolved && (query.responses_received > 0 || query.faq_completed_count > 0) && (
                <div style={{
                    marginTop: 12,
                    padding: 14,
                    borderRadius: 'var(--radius-md)',
                    background: 'var(--bg-input)',
                    border: '1px solid var(--border-subtle)',
                }}>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 10 }}>
                        <div>
                            <p style={{ margin: '0 0 4px', fontSize: '0.84rem', fontWeight: 600, color: 'var(--text-heading)' }}>
                                Mentor Responses
                            </p>
                            <p style={{ margin: 0, fontSize: '0.82rem', color: 'var(--text-secondary)' }}>
                                {query.faq_completed_count || query.responses_received || 0} of {query.total_assigned || '?'} assigned mentors responded
                            </p>
                            {timeRemaining != null && timeRemaining > 0 && (
                                <p style={{ margin: '4px 0 0', fontSize: '0.76rem', color: 'var(--cyan)' }}>
                                    Window remaining: {formatTime(timeRemaining)}
                                </p>
                            )}
                            {timeRemaining === 0 && (
                                <p style={{ margin: '4px 0 0', fontSize: '0.76rem', color: 'var(--warning)' }}>
                                    Response window expired
                                </p>
                            )}
                        </div>
                        {canFinalize && (
                            <button
                                onClick={handleFinalize}
                                disabled={finalizeLoading}
                                className="btn-primary"
                                style={{ padding: '8px 16px', fontSize: '0.82rem' }}
                            >
                                {finalizeLoading ? 'Finalizing...' : 'Synthesize & Accept Now'}
                            </button>
                        )}
                    </div>
                    {finalizeError && <p className="msg-error" style={{ marginTop: 10, marginBottom: 0 }}>{finalizeError}</p>}
                </div>
            )}

            {!isResolved && query.total_assigned > 0 && (query.responses_received || 0) === 0 && (query.faq_completed_count || 0) === 0 && (
                <div style={{
                    marginTop: 12,
                    padding: 12,
                    borderRadius: 'var(--radius-md)',
                    background: 'var(--bg-input)',
                    border: '1px solid var(--border-subtle)',
                    textAlign: 'center',
                }}>
                    <p style={{ margin: 0, fontSize: '0.82rem', color: 'var(--text-secondary)' }}>
                        Waiting for senior responses ({query.total_assigned} assigned)
                        {timeRemaining != null && timeRemaining > 0 && (
                            <span> — {formatTime(timeRemaining)} remaining</span>
                        )}
                    </p>
                </div>
            )}

            {isResolved && (
                <>
                    <div
                        style={{
                            background: 'var(--success-dim)',
                            border: '1px solid rgba(16, 185, 129, 0.25)',
                            borderRadius: 'var(--radius-md)',
                            padding: 16,
                            marginTop: 8,
                        }}
                    >
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8, marginBottom: 8 }}>
                            <h4 style={{ margin: 0, color: '#34d399', fontSize: '0.88rem', fontWeight: 600 }}>
                                Synthesized Mentor Answer
                            </h4>
                            {query.finalized_by && (
                                <span style={{ fontSize: '0.74rem', color: 'var(--text-secondary)' }}>
                                    {query.finalized_by === 'STUDENT' ? 'Finalized by you' :
                                        query.finalized_by === 'DEADLINE' ? 'Finalized at deadline' :
                                            query.finalized_by === 'ALL_RESPONDED' ? 'All mentors responded' : ''}
                                </span>
                            )}
                        </div>
                        {query.majority_count != null && query.total_responses_considered != null && (
                            <p style={{ margin: '0 0 8px', fontSize: '0.78rem', color: 'var(--text-secondary)' }}>
                                Consensus from {query.majority_count}/{query.total_responses_considered} mentor responses
                                {query.majority_label ? ` — "${query.majority_label}"` : ''}
                            </p>
                        )}
                        <div style={{ margin: 0, color: 'var(--text-primary)', lineHeight: 1.65, fontSize: '0.9rem' }}>
                            <ReactMarkdown>{query.final_answer}</ReactMarkdown>
                        </div>
                    </div>

                    <ConflictAlert detected={query.conflict_detected} details={query.conflict_details} />

                    {/* Rating & Follow-through */}
                    <div className="orbis-grid-2" style={{ marginTop: 14, gap: 12 }}>
                        <div style={{
                            padding: 14,
                            borderRadius: 'var(--radius-md)',
                            background: 'var(--bg-input)',
                            border: '1px solid var(--border-subtle)',
                        }}>
                            <p style={{ margin: '0 0 8px', fontSize: '0.8rem', fontWeight: 600, color: 'var(--text-secondary)' }}>
                                Rate this guidance
                            </p>
                            {query.student_rating ? (
                                <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                                    {[1, 2, 3, 4, 5].map((star) => (
                                        <span key={star} style={{ fontSize: 20, color: star <= query.student_rating ? '#f59e0b' : 'var(--text-muted)' }}>
                                            ★
                                        </span>
                                    ))}
                                    <span style={{ fontSize: '0.76rem', color: 'var(--text-muted)', marginLeft: 8 }}>Rated</span>
                                </div>
                            ) : (
                                <>
                                    <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                                        {[1, 2, 3, 4, 5].map((star) => (
                                            <span
                                                key={star}
                                                onClick={() => !ratingLoading && handleRate(star)}
                                                onMouseEnter={() => setHoverStar(star)}
                                                onMouseLeave={() => setHoverStar(0)}
                                                style={{
                                                    fontSize: 22,
                                                    cursor: ratingLoading ? 'default' : 'pointer',
                                                    color: star <= hoverStar ? '#f59e0b' : 'var(--text-muted)',
                                                }}
                                            >
                                                ★
                                            </span>
                                        ))}
                                        {ratingLoading && <span style={{ fontSize: '0.76rem', color: 'var(--text-muted)', marginLeft: 8 }}>Saving...</span>}
                                    </div>
                                    {ratingMsg && <p style={{ margin: '6px 0 0', fontSize: '0.78rem', color: 'var(--success)' }}>{ratingMsg}</p>}
                                </>
                            )}
                        </div>

                        <div style={{
                            padding: 14,
                            borderRadius: 'var(--radius-md)',
                            background: 'var(--bg-input)',
                            border: '1px solid var(--border-subtle)',
                        }}>
                            <p style={{ margin: '0 0 8px', fontSize: '0.8rem', fontWeight: 600, color: 'var(--text-secondary)' }}>
                                Did this advice help?
                            </p>
                            {query.follow_through_success !== null && query.follow_through_success !== undefined ? (
                                <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                                    <span className={`badge ${query.follow_through_success ? 'badge-resolved' : 'badge-pending'}`}>
                                        {query.follow_through_success ? 'Helpful' : 'Not helpful'}
                                    </span>
                                    {query.follow_through_proof && (
                                        <a href={query.follow_through_proof} target="_blank" rel="noopener noreferrer" style={{ fontSize: '0.78rem' }}>
                                            View proof
                                        </a>
                                    )}
                                </div>
                            ) : (
                                <>
                                    <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
                                        <button
                                            onClick={() => handleFollowThrough(true)}
                                            disabled={ftLoading}
                                            className="btn-success"
                                            style={{ padding: '6px 12px', fontSize: '0.78rem' }}
                                        >
                                            Yes, helped
                                        </button>
                                        <button
                                            onClick={() => handleFollowThrough(false)}
                                            disabled={ftLoading}
                                            className="btn-secondary"
                                            style={{ padding: '6px 12px', fontSize: '0.78rem' }}
                                        >
                                            Not really
                                        </button>
                                        <button
                                            onClick={() => setShowProofInput(!showProofInput)}
                                            type="button"
                                            className="btn-ghost"
                                            style={{ padding: '4px 8px', fontSize: '0.75rem' }}
                                        >
                                            {showProofInput ? 'Hide proof' : 'Attach proof'}
                                        </button>
                                    </div>
                                    {showProofInput && (
                                        <input
                                            type="url"
                                            placeholder="Proof URL (optional)..."
                                            value={proofUrl}
                                            onChange={(e) => setProofUrl(e.target.value)}
                                            className="dark-input"
                                            style={{ marginTop: 8, padding: '6px 10px', fontSize: '0.8rem' }}
                                        />
                                    )}
                                    {ftMsg && <p style={{ margin: '6px 0 0', fontSize: '0.78rem', color: 'var(--success)' }}>{ftMsg}</p>}
                                </>
                            )}
                        </div>
                    </div>

                    {query.contributing_seniors && query.contributing_seniors.length > 0 && (
                        <div style={{ marginTop: 12, display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                            <span style={{ fontSize: '0.78rem', fontWeight: 600, color: 'var(--text-secondary)' }}>
                                Contributors:
                            </span>
                            {query.contributing_seniors.map((s, i) => (
                                <span key={i} className="badge badge-role">
                                    {s.senior_id?.slice(0, 8)}… ({(s.weight * 100).toFixed(0)}%)
                                </span>
                            ))}
                        </div>
                    )}

                    {/* Follow-up question input */}
                    <div style={{ marginTop: 16, borderTop: '1px solid var(--border-subtle)', paddingTop: 14 }}>
                        <h4 style={{ margin: '0 0 8px', fontSize: '0.86rem', color: 'var(--text-heading)', fontWeight: 600 }}>
                            Ask a Follow-up
                        </h4>

                        {query.follow_up_questions && query.follow_up_questions.length > 0 && (
                            <div style={{ marginBottom: 10, display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                                {query.follow_up_questions.map((q, i) => (
                                    <button
                                        key={i}
                                        type="button"
                                        onClick={() => setFollowUpText(q)}
                                        className="btn-ghost"
                                        style={{ fontSize: '0.76rem', padding: '5px 10px', color: 'var(--cyan)', borderColor: 'var(--cyan-border)' }}
                                    >
                                        {q}
                                    </button>
                                ))}
                            </div>
                        )}

                        <form onSubmit={handleFollowUp} style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                            <input
                                type="text"
                                placeholder="Type a follow-up question..."
                                value={followUpText}
                                onChange={(e) => setFollowUpText(e.target.value)}
                                className="dark-input"
                                style={{ flex: '1 1 220px' }}
                            />
                            <button
                                type="submit"
                                disabled={followUpLoading || !followUpText.trim()}
                                className="btn-primary"
                            >
                                {followUpLoading ? 'Checking...' : 'Ask'}
                            </button>
                        </form>

                        {followUpResult && (
                            <div style={{
                                marginTop: 10,
                                padding: 12,
                                borderRadius: 'var(--radius-md)',
                                background: followUpResult.source === 'INSTANT_SENIOR_MATCH'
                                    ? 'var(--success-dim)'
                                    : followUpResult.source === 'PROVISIONAL_RAG_MATCH'
                                        ? 'var(--accent-dim)'
                                        : followUpResult.source === 'ERROR'
                                            ? 'var(--error-dim)'
                                            : 'var(--bg-input)',
                                border: '1px solid var(--border-subtle)',
                            }}>
                                {followUpResult.source === 'INSTANT_SENIOR_MATCH' && (
                                    <>
                                        <p style={{ margin: '0 0 4px', fontSize: '0.78rem', fontWeight: 600, color: '#34d399' }}>
                                            Instant Answer (matched from mentor FAQ)
                                        </p>
                                        <div style={{ margin: 0, fontSize: '0.86rem', color: 'var(--text-primary)', lineHeight: 1.6 }}>
                                            <ReactMarkdown>{followUpResult.answer}</ReactMarkdown>
                                        </div>
                                        {followUpResult.confidence && (
                                            <p style={{ margin: '6px 0 0', fontSize: '0.74rem', color: 'var(--text-muted)' }}>
                                                Confidence: {(followUpResult.confidence * 100).toFixed(0)}%
                                            </p>
                                        )}
                                    </>
                                )}
                                {followUpResult.source === 'PROVISIONAL_RAG_MATCH' && (
                                    <>
                                        <p style={{ margin: '0 0 4px', fontSize: '0.78rem', fontWeight: 600, color: '#c7d2fe' }}>
                                            Provisional Answer (from similar past questions)
                                        </p>
                                        <div style={{ margin: 0, fontSize: '0.86rem', color: 'var(--text-primary)', lineHeight: 1.6 }}>
                                            <ReactMarkdown>{followUpResult.answer}</ReactMarkdown>
                                        </div>
                                        {followUpResult.disclaimer && (
                                            <p style={{ margin: '6px 0 0', fontSize: '0.74rem', color: 'var(--text-muted)', fontStyle: 'italic' }}>
                                                {followUpResult.disclaimer}
                                            </p>
                                        )}
                                    </>
                                )}
                                {followUpResult.source === 'PENDING_SENIOR' && (
                                    <p style={{ margin: 0, fontSize: '0.84rem', color: 'var(--text-secondary)' }}>
                                        {followUpResult.message}
                                    </p>
                                )}
                                {followUpResult.source === 'ERROR' && (
                                    <p style={{ margin: 0, fontSize: '0.84rem', color: '#fda4af' }}>
                                        {followUpResult.message}
                                    </p>
                                )}
                            </div>
                        )}
                    </div>
                </>
            )}
        </div>
    );
}
