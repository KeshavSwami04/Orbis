import React from 'react';
import { useNavigate } from 'react-router-dom';

/**
 * PeerCard — Orbis similar-peer match card.
 */
export default function PeerCard({ peer }) {
    const navigate = useNavigate();
    const rawSimilarity = Number(peer?.similarity_score || 0);
    const score = rawSimilarity > 0 ? Math.max(1, Math.round(rawSimilarity * 100)) : 0;

    return (
        <div className="glass-card" style={{ padding: 20, display: 'flex', flexDirection: 'column', justifyContent: 'space-between', gap: 12 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12 }}>
                <div>
                    <h3 style={{ margin: 0, fontSize: '1.05rem', color: 'var(--text-heading)' }}>{peer?.name || 'Student'}</h3>
                    <p style={{ margin: '5px 0', color: 'var(--text-secondary)', fontSize: '0.84rem' }}>
                        Level: {peer?.current_level || 'Beginner'}
                    </p>
                    <p style={{ margin: '4px 0 0', color: 'var(--text-muted)', fontSize: '0.8rem' }}>
                        Shared domains: {peer?.shared_domain_count || 0}
                    </p>
                </div>
                <span className="badge badge-cyan">{score}% match</span>
            </div>

            {Array.isArray(peer?.shared_domains) && peer.shared_domains.length > 0 && (
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                    {peer.shared_domains.map((dom) => (
                        <span
                            key={dom}
                            style={{
                                fontSize: '0.74rem',
                                padding: '3px 9px',
                                borderRadius: 9999,
                                background: 'var(--bg-input)',
                                border: '1px solid var(--border-subtle)',
                                color: 'var(--text-secondary)',
                            }}
                        >
                            {dom}
                        </span>
                    ))}
                </div>
            )}

            <div>
                <button
                    onClick={() => navigate(`/profile/${peer.student_id}`)}
                    className="btn-ghost"
                    style={{ width: '100%' }}
                >
                    View Profile
                </button>
            </div>
        </div>
    );
}
