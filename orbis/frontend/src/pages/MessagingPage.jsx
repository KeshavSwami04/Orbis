import React, { useEffect, useState, useCallback } from 'react';
import { useAuthStore } from '../store/authStore';
import {
    getThreadsAndPending,
    getThread,
    sendMessage,
    acceptRequest,
    rejectRequest,
} from '../api/messaging';
import MessageRequestCard from '../components/MessageRequestCard';
import ThreadWindow from '../components/ThreadWindow';
import EffectsLayout from '../components/EffectsLayout';

export default function MessagingPage() {
    const user = useAuthStore((s) => s.user);
    const userId = useAuthStore((s) => s.userId);

    const [threads, setThreads] = useState([]);
    const [selectedThread, setSelectedThread] = useState(null);
    const [pendingRequests, setPendingRequests] = useState([]);
    const [sentRequests, setSentRequests] = useState([]);
    const [loading, setLoading] = useState(true);
    const [loadingThread, setLoadingThread] = useState(false);

    useEffect(() => {
        if (!userId) return;
        setLoading(true);

        getThreadsAndPending(userId, user?.role)
            .then(({ threads: t, pendingRequests: p, sentRequests: s }) => {
                setThreads(t);
                setPendingRequests(p);
                setSentRequests(s || []);
            })
            .catch(() => {
                setThreads([]);
                setPendingRequests([]);
                setSentRequests([]);
            })
            .finally(() => setLoading(false));
    }, [userId, user?.role]);

    const handleSelectThread = useCallback(async (threadSummary) => {
        if (selectedThread?.thread_id === threadSummary.thread_id) return;

        setLoadingThread(true);
        try {
            const fullThread = await getThread(threadSummary.thread_id);
            setSelectedThread(fullThread);
        } catch { /* silently fail */ }
        finally { setLoadingThread(false); }
    }, [selectedThread?.thread_id]);

    const handleSend = useCallback(async (content) => {
        if (!selectedThread || !userId) return;

        const optimisticMsg = {
            id: `temp-${Date.now()}`,
            sender_id: userId,
            content,
            timestamp: new Date().toISOString(),
            _pending: true,
        };

        setSelectedThread((prev) => ({
            ...prev,
            messages: [...(prev.messages || []), optimisticMsg],
        }));

        try {
            const confirmedMsg = await sendMessage(selectedThread.thread_id, {
                sender_id: userId,
                content,
            });
            setSelectedThread((prev) => ({
                ...prev,
                messages: (prev.messages || []).map((m) =>
                    m.id === optimisticMsg.id ? { ...confirmedMsg, _pending: false } : m
                ),
            }));
        } catch {
            setSelectedThread((prev) => ({
                ...prev,
                messages: (prev.messages || []).map((m) =>
                    m.id === optimisticMsg.id ? { ...m, _failed: true, _pending: false } : m
                ),
            }));
        }
    }, [selectedThread, userId]);

    const handleAccept = async (requestId) => {
        try {
            const newThread = await acceptRequest(requestId);
            setPendingRequests((prev) => prev.filter((r) => r.id !== requestId));
            setThreads((prev) => [{
                thread_id: newThread.thread_id,
                other_user_name: newThread.student_name || 'New conversation',
                last_message: newThread.intro_message || '',
                last_timestamp: new Date().toISOString(),
                unread_count: 0,
            }, ...prev]);
        } catch { /* silently fail */ }
    };

    const handleReject = async (requestId) => {
        try {
            await rejectRequest(requestId);
            setPendingRequests((prev) => prev.filter((r) => r.id !== requestId));
        } catch { /* silently fail */ }
    };

    const formatTime = (ts) => {
        if (!ts) return '';
        const d = new Date(ts);
        const now = new Date();
        if (d.toDateString() === now.toDateString()) {
            return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
        }
        return d.toLocaleDateString();
    };

    if (loading) {
        return (
            <EffectsLayout eyebrow="Direct Messaging" title="Messages" tagline="Loading your conversations...">
                <div className="fx-glass">
                    <p style={{ color: 'var(--text-muted)', margin: 0 }}>Loading conversations...</p>
                </div>
            </EffectsLayout>
        );
    }

    return (
        <EffectsLayout
            eyebrow="Direct Messaging"
            title="Messages"
            tagline="Manage connection requests and 1-on-1 mentorship threads."
        >
            {/* Pending requests (senior only) */}
            {user?.role === 'SENIOR' && pendingRequests.length > 0 && (
                <section style={{ marginBottom: 24 }}>
                    <h3 className="fx-section-title">Pending Connection Requests ({pendingRequests.length})</h3>
                    {pendingRequests.map((req) => (
                        <MessageRequestCard key={req.id} request={req} onAccept={handleAccept} onReject={handleReject} />
                    ))}
                </section>
            )}

            {/* Sent requests (student only) */}
            {user?.role === 'STUDENT' && sentRequests.length > 0 && (
                <section style={{ marginBottom: 24 }}>
                    <h3 className="fx-section-title">Sent Connection Requests ({sentRequests.length})</h3>
                    <div className="orbis-grid-2">
                        {sentRequests.map((req) => (
                            <div key={req.id} className="glass-card-static" style={{ padding: 16 }}>
                                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                                    <div>
                                        <h4 style={{ margin: 0, fontSize: '0.94rem', color: 'var(--text-heading)' }}>{req.other_user_name}</h4>
                                        <p style={{ margin: '4px 0 0', color: 'var(--text-muted)', fontSize: '0.8rem' }}>
                                            {req.domain_name ? `${req.domain_name} • ` : ''}Awaiting mentor approval
                                        </p>
                                    </div>
                                    <span className="badge badge-pending">Pending</span>
                                </div>
                                {req.preview_text && (
                                    <p style={{ margin: '10px 0 0', fontSize: '0.83rem', color: 'var(--text-secondary)' }}>
                                        {req.preview_text.slice(0, 120)}{req.preview_text.length > 120 ? '…' : ''}
                                    </p>
                                )}
                            </div>
                        ))}
                    </div>
                </section>
            )}

            <div className="orbis-split-layout">
                {/* Thread list */}
                <div className="fx-glass" style={{ marginBottom: 0 }}>
                    <h3 className="fx-section-title">Conversations ({threads.length})</h3>
                    {threads.length === 0 ? (
                        <p style={{ color: 'var(--text-secondary)', fontSize: '0.86rem', margin: 0 }}>
                            No active conversations yet.
                        </p>
                    ) : (
                        threads.map((t) => (
                            <div
                                key={t.thread_id}
                                onClick={() => handleSelectThread(t)}
                                className={`list-item ${selectedThread?.thread_id === t.thread_id ? 'active' : ''}`}
                            >
                                <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}>
                                    <span style={{ fontWeight: 600, fontSize: '0.88rem', color: 'var(--text-heading)' }}>
                                        {t.other_user_name || 'Member'}
                                    </span>
                                    <span style={{ fontSize: '0.72rem', color: 'var(--text-muted)', flexShrink: 0 }}>
                                        {formatTime(t.last_timestamp)}
                                    </span>
                                </div>
                                <p style={{ margin: '4px 0 0', fontSize: '0.8rem', color: 'var(--text-secondary)' }}>
                                    {(t.last_message || '').slice(0, 46)}{t.last_message?.length > 46 ? '…' : ''}
                                </p>
                                {t.unread_count > 0 && (
                                    <span className="badge badge-role" style={{ marginTop: 6 }}>
                                        {t.unread_count} new
                                    </span>
                                )}
                            </div>
                        ))
                    )}
                </div>

                {/* Thread window */}
                <div>
                    {loadingThread ? (
                        <div className="fx-glass" style={{ textAlign: 'center', padding: '64px 24px', marginBottom: 0 }}>
                            <p style={{ fontSize: '0.9rem', color: 'var(--text-secondary)', margin: 0 }}>
                                Loading messages...
                            </p>
                        </div>
                    ) : selectedThread ? (
                        <ThreadWindow thread={selectedThread} userId={userId} onSend={handleSend} />
                    ) : (
                        <div className="fx-glass" style={{ textAlign: 'center', padding: '64px 24px', marginBottom: 0 }}>
                            <p style={{ fontSize: '0.95rem', color: 'var(--text-secondary)', margin: 0 }}>
                                Select a conversation from the list to start messaging.
                            </p>
                        </div>
                    )}
                </div>
            </div>
        </EffectsLayout>
    );
}
