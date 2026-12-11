import React from 'react';

/**
 * MessageRequestCard — Orbis pending connection request card.
 */
export default function MessageRequestCard({ request, onAccept, onReject }) {
    if (!request) return null;

    const timeSince = (dateStr) => {
        const diff = Date.now() - new Date(dateStr).getTime();
        const mins = Math.max(0, Math.floor(diff / 60000));
        if (mins < 60) return `${mins}m ago`;
        const hours = Math.floor(mins / 60);
        if (hours < 24) return `${hours}h ago`;
        return `${Math.floor(hours / 24)}d ago`;
    };

    const isPending = request.status === 'PENDING';

    return (
        <div className="glass-card-static" style={{ padding: 18, marginBottom: 12 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                <div>
                    <h4 style={{ margin: 0, fontSize: '0.95rem', color: 'var(--text-heading)' }}>{request.student_name}</h4>
                    <p style={{ margin: '3px 0 0', color: 'var(--text-muted)', fontSize: '0.8rem' }}>
                        {timeSince(request.created_at)}
                        {request.domain_name ? ` • ${request.domain_name}` : ''}
                    </p>
                </div>
                {!isPending && (
                    <span className={`badge ${request.status === 'ACCEPTED' ? 'badge-resolved' : 'badge-pending'}`}>
                        {request.status}
                    </span>
                )}
            </div>

            {request.preview_text && (
                <p style={{ margin: '10px 0 12px', fontSize: '0.86rem', color: 'var(--text-secondary)', lineHeight: 1.55 }}>
                    {request.preview_text}
                </p>
            )}

            {isPending && (
                <div style={{ display: 'flex', gap: 8, marginTop: 8 }}>
                    <button onClick={() => onAccept(request.id)} className="btn-success" style={{ padding: '7px 16px', fontSize: '0.82rem' }}>
                        Accept
                    </button>
                    <button onClick={() => onReject(request.id)} className="btn-danger" style={{ padding: '7px 16px', fontSize: '0.82rem' }}>
                        Decline
                    </button>
                </div>
            )}
        </div>
    );
}
