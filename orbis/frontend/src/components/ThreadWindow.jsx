import React, { useState, useRef, useEffect } from 'react';

/**
 * ThreadWindow — Orbis 1-on-1 chat window.
 */
export default function ThreadWindow({ thread, userId, onSend }) {
    const [input, setInput] = useState('');
    const bottomRef = useRef(null);

    useEffect(() => {
        bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
    }, [thread?.messages]);

    if (!thread) return null;

    const handleSend = () => {
        if (!input.trim()) return;
        onSend(input.trim());
        setInput('');
    };

    const handleKeyDown = (e) => {
        if (e.key === 'Enter' && !e.shiftKey) {
            e.preventDefault();
            handleSend();
        }
    };

    const formatTime = (ts) => {
        if (!ts) return '';
        const d = new Date(ts);
        return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    };

    const req = thread.request;
    const otherName = req
        ? (String(req.student_id) === String(userId) ? req.senior_name : req.student_name)
        : null;

    return (
        <div
            style={{
                display: 'flex',
                flexDirection: 'column',
                height: '100%',
                minHeight: 440,
                maxHeight: 620,
                border: '1px solid var(--border-subtle)',
                borderRadius: 'var(--radius-lg)',
                overflow: 'hidden',
                background: 'var(--bg-card)',
                boxShadow: 'var(--shadow-card)',
            }}
        >
            {/* Header */}
            <div style={{
                padding: '12px 18px',
                borderBottom: '1px solid var(--border-subtle)',
                background: 'var(--bg-secondary)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 10,
            }}>
                <div>
                    <h4 style={{ margin: 0, fontSize: '0.94rem', color: 'var(--text-heading)' }}>
                        {otherName || 'Direct Conversation'}
                    </h4>
                    {req?.domain_name && (
                        <span style={{ fontSize: '0.75rem', color: 'var(--cyan)' }}>
                            {req.domain_name}
                        </span>
                    )}
                </div>
                <span className="badge badge-resolved">Active</span>
            </div>

            {/* Messages area */}
            <div
                style={{
                    flex: 1,
                    overflowY: 'auto',
                    padding: 18,
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 10,
                }}
            >
                {(thread.messages || []).length === 0 ? (
                    <p style={{ color: 'var(--text-muted)', fontSize: '0.86rem', textAlign: 'center', margin: 'auto 0' }}>
                        No messages yet. Say hello to start the conversation.
                    </p>
                ) : (
                    (thread.messages || []).map((msg) => {
                        const isMine = String(msg.sender_id) === String(userId);
                        return (
                            <div
                                key={msg.id}
                                style={{
                                    alignSelf: isMine ? 'flex-end' : 'flex-start',
                                    maxWidth: '75%',
                                    opacity: msg._pending ? 0.65 : 1,
                                }}
                            >
                                <div
                                    style={{
                                        padding: '9px 14px',
                                        borderRadius: isMine ? '14px 14px 4px 14px' : '14px 14px 14px 4px',
                                        background: msg._failed
                                            ? 'var(--error-dim)'
                                            : isMine
                                                ? 'linear-gradient(135deg, #6366f1, #7c3aed)'
                                                : 'var(--bg-input)',
                                        color: isMine ? '#fff' : 'var(--text-primary)',
                                        fontSize: '0.88rem',
                                        lineHeight: 1.5,
                                        wordBreak: 'break-word',
                                        border: msg._failed
                                            ? '1px solid rgba(244, 63, 94, 0.35)'
                                            : isMine
                                                ? 'none'
                                                : '1px solid var(--border-subtle)',
                                    }}
                                >
                                    {msg.content}
                                </div>
                                <p
                                    style={{
                                        margin: '3px 4px 0',
                                        fontSize: '0.7rem',
                                        color: msg._failed ? 'var(--error)' : 'var(--text-muted)',
                                        textAlign: isMine ? 'right' : 'left',
                                    }}
                                >
                                    {msg._failed ? 'Failed to send' : msg._pending ? 'Sending...' : formatTime(msg.timestamp)}
                                </p>
                            </div>
                        );
                    })
                )}
                <div ref={bottomRef} />
            </div>

            {/* Input area */}
            <div
                style={{
                    display: 'flex',
                    gap: 8,
                    padding: 12,
                    borderTop: '1px solid var(--border-subtle)',
                    background: 'var(--bg-secondary)',
                }}
            >
                <input
                    type="text"
                    placeholder="Type a message..."
                    value={input}
                    onChange={(e) => setInput(e.target.value)}
                    onKeyDown={handleKeyDown}
                    className="dark-input"
                    style={{ flex: 1 }}
                />
                <button
                    type="button"
                    onClick={handleSend}
                    disabled={!input.trim()}
                    className="btn-primary"
                >
                    Send
                </button>
            </div>
        </div>
    );
}
