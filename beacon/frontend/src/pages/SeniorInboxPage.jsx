import React, { useEffect, useState } from 'react';
import ReactMarkdown from 'react-markdown';
import { useAuthStore } from '../store/authStore';
import { getSeniorPendingQueries, submitSeniorAdvice, submitSeniorFAQ } from '../api/query';
import ProvisionalAnswerBox from '../components/ProvisionalAnswerBox';
import EffectsLayout from '../components/EffectsLayout';

function normalizeList(data) {
    if (Array.isArray(data)) return data;
    if (Array.isArray(data?.results)) return data.results;
    return [];
}

export default function SeniorInboxPage() {
    const userId = useAuthStore((s) => s.userId);

    const [pendingQueries, setPendingQueries] = useState([]);
    const [selectedQuery, setSelectedQuery] = useState(null);
    const [loading, setLoading] = useState(true);
    const [step, setStep] = useState('advice');

    const [adviceContent, setAdviceContent] = useState('');
    const [submittingAdvice, setSubmittingAdvice] = useState(false);

    const [predictedFAQs, setPredictedFAQs] = useState([]);
    const [faqAnswers, setFaqAnswers] = useState([]);
    const [submittingFAQ, setSubmittingFAQ] = useState(false);

    const [successMsg, setSuccessMsg] = useState('');
    const [errorMsg, setErrorMsg] = useState('');

    useEffect(() => {
        if (!userId) return;
        setLoading(true);
        getSeniorPendingQueries(userId)
            .then((data) => setPendingQueries(normalizeList(data)))
            .catch(() => setPendingQueries([]))
            .finally(() => setLoading(false));
    }, [userId]);

    const handleSelectQuery = (query) => {
        setSelectedQuery(query);
        setStep('advice');
        setAdviceContent('');
        setPredictedFAQs([]);
        setFaqAnswers([]);
        setSuccessMsg('');
        setErrorMsg('');
    };

    const handleSubmitAdvice = async (e) => {
        e.preventDefault();
        if (!selectedQuery || !adviceContent.trim()) return;
        setSubmittingAdvice(true);
        setErrorMsg('');
        try {
            const result = await submitSeniorAdvice(selectedQuery.query_id, {
                senior_id: userId,
                advice_content: adviceContent.trim(),
            });
            const faqs = result.predicted_faqs || [];
            setPredictedFAQs(faqs);
            setFaqAnswers(faqs.map((q) => ({ question: q, answer: '' })));
            setStep('faq');
        } catch {
            setErrorMsg('Failed to submit advice. Please try again.');
        } finally {
            setSubmittingAdvice(false);
        }
    };

    const handleSubmitFAQ = async (e) => {
        e.preventDefault();
        setSubmittingFAQ(true);
        setErrorMsg('');
        try {
            await submitSeniorFAQ(selectedQuery.query_id, {
                senior_id: userId,
                faq_answers: faqAnswers.filter((f) => f.answer.trim()),
            });
            setPendingQueries((prev) => prev.filter((q) => q.query_id !== selectedQuery.query_id));
            setSelectedQuery(null);
            setStep('advice');
            setAdviceContent('');
            setPredictedFAQs([]);
            setFaqAnswers([]);
            setSuccessMsg('Response submitted and recorded.');
        } catch (err) {
            const detail = err?.response?.data?.detail;
            setErrorMsg(detail || 'Failed to submit FAQ answers. Please try again.');
        } finally {
            setSubmittingFAQ(false);
        }
    };

    const handleFaqAnswer = (index, answer) => {
        setFaqAnswers((prev) => prev.map((item, i) => (i === index ? { ...item, answer } : item)));
    };

    return (
        <EffectsLayout
            eyebrow="Mentor Queue"
            title="Senior Inbox"
            tagline="Review student questions assigned to your domains and submit structured advice plus follow-up answers."
        >
            {successMsg && <p className="msg-success" style={{ marginBottom: 14 }}>{successMsg}</p>}
            {errorMsg && <p className="msg-error" style={{ marginBottom: 14 }}>{errorMsg}</p>}

            <div className="orbis-split-layout">
                {/* Left panel — query list */}
                <div className="fx-glass" style={{ marginBottom: 0 }}>
                    <h3 className="fx-section-title">Pending Queries ({pendingQueries.length})</h3>
                    {loading ? (
                        <p style={{ color: 'var(--text-muted)', fontSize: '0.88rem' }}>Loading inbox...</p>
                    ) : pendingQueries.length === 0 ? (
                        <p style={{ color: 'var(--text-secondary)', fontSize: '0.88rem', margin: 0 }}>
                            No pending queries right now. Check back later.
                        </p>
                    ) : (
                        pendingQueries.map((q) => (
                            <div
                                key={q.query_id}
                                onClick={() => handleSelectQuery(q)}
                                className={`list-item ${selectedQuery?.query_id === q.query_id ? 'active' : ''}`}
                            >
                                <p style={{ margin: 0, fontWeight: 500, fontSize: '0.88rem', color: 'var(--text-heading)' }}>
                                    {(q.content || '').slice(0, 88)}{q.content?.length > 88 ? '…' : ''}
                                </p>
                                <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 6, fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                                    <span>{q.cluster_student_count > 1 ? `${q.cluster_student_count} students` : '1 student'}</span>
                                    <span>{q.timestamp ? new Date(q.timestamp).toLocaleDateString() : 'Recent'}</span>
                                </div>
                            </div>
                        ))
                    )}
                </div>

                {/* Right panel — detail & response form */}
                <div>
                    {selectedQuery ? (
                        <div className="fx-glass" style={{ marginBottom: 0 }}>
                            <div style={{ display: 'flex', gap: 16, marginBottom: 20, flexWrap: 'wrap' }}>
                                <StepBadge num={1} label="Write Advice" active={step === 'advice'} done={step === 'faq'} />
                                <StepBadge num={2} label="Answer Predicted FAQs" active={step === 'faq'} done={false} />
                            </div>

                            <h3 className="fx-section-title">Student Question</h3>
                            <div style={{
                                padding: 16,
                                borderRadius: 'var(--radius-md)',
                                background: 'var(--bg-input)',
                                border: '1px solid var(--border-subtle)',
                                marginBottom: 16,
                            }}>
                                <p style={{ margin: 0, lineHeight: 1.65, color: 'var(--text-primary)', fontSize: '0.93rem' }}>
                                    {selectedQuery.content}
                                </p>
                            </div>

                            {selectedQuery.provisional_answer && (
                                <ProvisionalAnswerBox
                                    answer={selectedQuery.provisional_answer}
                                    disclaimer="AI provisional draft shown to the student. Provide your verified guidance below."
                                />
                            )}

                            {step === 'advice' && (
                                <form onSubmit={handleSubmitAdvice} style={{ marginTop: 20 }}>
                                    <label className="orbis-field-label" htmlFor="senior-advice-input">
                                        Your Expert Advice
                                    </label>
                                    <textarea
                                        id="senior-advice-input"
                                        placeholder="Share actionable guidance, trade-offs, and recommended next steps..."
                                        value={adviceContent}
                                        onChange={(e) => setAdviceContent(e.target.value)}
                                        rows={6}
                                        className="dark-input"
                                        style={{ marginBottom: 14 }}
                                    />
                                    <button
                                        type="submit"
                                        disabled={submittingAdvice || !adviceContent.trim()}
                                        className="btn-primary"
                                    >
                                        {submittingAdvice ? 'Submitting...' : 'Submit Advice & Continue →'}
                                    </button>
                                </form>
                            )}

                            {step === 'faq' && (
                                <div style={{ marginTop: 20 }}>
                                    <div style={{
                                        padding: 16,
                                        borderRadius: 'var(--radius-md)',
                                        background: 'var(--success-dim)',
                                        border: '1px solid rgba(16, 185, 129, 0.25)',
                                        marginBottom: 18,
                                    }}>
                                        <h4 style={{ margin: '0 0 8px', color: 'var(--success)', fontSize: '0.86rem' }}>
                                            Advice Recorded
                                        </h4>
                                        <div style={{ color: 'var(--text-primary)', lineHeight: 1.6, fontSize: '0.88rem' }}>
                                            <ReactMarkdown>{adviceContent}</ReactMarkdown>
                                        </div>
                                    </div>

                                    <h4 style={{ color: 'var(--text-heading)', marginBottom: 4, fontSize: '0.95rem' }}>
                                        Predicted Follow-up Questions
                                    </h4>
                                    <p style={{ color: 'var(--text-secondary)', fontSize: '0.82rem', marginBottom: 14 }}>
                                        Answer likely follow-ups so students get instant replies later.
                                    </p>

                                    <form onSubmit={handleSubmitFAQ}>
                                        {faqAnswers.length > 0 ? (
                                            faqAnswers.map((f, i) => (
                                                <div
                                                    key={i}
                                                    style={{
                                                        padding: 14,
                                                        borderRadius: 'var(--radius-md)',
                                                        background: 'var(--bg-input)',
                                                        border: '1px solid var(--border-subtle)',
                                                        marginBottom: 10,
                                                    }}
                                                >
                                                    <p style={{ margin: '0 0 8px', fontWeight: 600, fontSize: '0.86rem', color: 'var(--text-heading)' }}>
                                                        Q{i + 1}: {f.question}
                                                    </p>
                                                    <textarea
                                                        placeholder="Your answer (optional)..."
                                                        value={f.answer}
                                                        onChange={(e) => handleFaqAnswer(i, e.target.value)}
                                                        rows={3}
                                                        className="dark-input"
                                                    />
                                                </div>
                                            ))
                                        ) : (
                                            <p style={{ color: 'var(--text-secondary)', fontSize: '0.86rem' }}>
                                                No follow-up questions predicted. Submit to finalize your response.
                                            </p>
                                        )}

                                        <div style={{ display: 'flex', gap: 10, marginTop: 14, flexWrap: 'wrap' }}>
                                            <button type="button" onClick={() => setStep('advice')} className="btn-secondary">
                                                ← Edit Advice
                                            </button>
                                            <button type="submit" disabled={submittingFAQ} className="btn-success">
                                                {submittingFAQ ? 'Submitting...' : 'Submit FAQ Answers & Finish'}
                                            </button>
                                        </div>
                                    </form>
                                </div>
                            )}
                        </div>
                    ) : (
                        <div className="fx-glass" style={{ textAlign: 'center', padding: '56px 24px', marginBottom: 0 }}>
                            <p style={{ fontSize: '0.96rem', color: 'var(--text-secondary)', margin: 0 }}>
                                Select a pending query from the list to begin your response.
                            </p>
                        </div>
                    )}
                </div>
            </div>
        </EffectsLayout>
    );
}

function StepBadge({ num, label, active, done }) {
    const bg = done ? 'var(--success)' : active ? 'var(--accent)' : 'rgba(148, 163, 184, 0.14)';
    const color = done ? '#042f2e' : active ? '#fff' : 'var(--text-muted)';
    return (
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <span style={{
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                width: 26,
                height: 26,
                borderRadius: '50%',
                background: bg,
                color,
                fontSize: '0.78rem',
                fontWeight: 700,
            }}>
                {done ? '✓' : num}
            </span>
            <span style={{
                fontWeight: active || done ? 600 : 500,
                color: active ? 'var(--text-heading)' : 'var(--text-secondary)',
                fontSize: '0.86rem',
            }}>
                {label}
            </span>
        </div>
    );
}
