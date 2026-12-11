import React from 'react';
import { useNavigate } from 'react-router-dom';
import { connectMentor } from '../api/mentorMatching';
import { sendMessageRequest } from '../api/messaging';
import { useAuthStore } from '../store/authStore';
import TrustScoreBadge from './TrustScoreBadge';

/**
 * MentorCard — Orbis mentor discovery card with trust score & connect flow.
 */
export default function MentorCard({ mentor, domainId, domainName }) {
    const navigate = useNavigate();
    const userId = useAuthStore((s) => s.userId);
    const [status, setStatus] = React.useState(null);

    const handleConnect = async () => {
        try {
            await connectMentor({
                student_id: userId,
                senior_id: mentor.senior_id,
                domain_id: domainId,
            });
            await sendMessageRequest({
                student_id: userId,
                senior_id: mentor.senior_id,
                domain_name: domainName || mentor.domain || '',
            });
            setStatus('Request Sent');
        } catch (err) {
            if (err?.response?.status === 409) {
                setStatus('Already Connected');
            } else {
                setStatus('Failed to connect');
            }
        }
    };

    return (
        <div className="glass-card" style={{ padding: 20, display: 'flex', flexDirection: 'column', justifyContent: 'space-between', gap: 14 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12 }}>
                <div>
                    <h3 style={{ margin: 0, fontSize: '1.05rem', color: 'var(--text-heading)' }}>{mentor.name}</h3>
                    <p style={{ margin: '5px 0', color: 'var(--text-secondary)', fontSize: '0.84rem' }}>
                        {mentor.experience_level} • {mentor.years_of_involvement} yr{mentor.years_of_involvement !== 1 ? 's' : ''} experience
                    </p>
                    <p style={{ margin: '6px 0 0', fontSize: '0.82rem', display: 'flex', alignItems: 'center', gap: 6 }}>
                        <span className={`status-dot ${mentor.availability ? 'online' : 'offline'}`} />
                        <span style={{ color: 'var(--text-secondary)' }}>
                            {mentor.availability ? 'Available' : 'Unavailable'}
                        </span>
                    </p>
                </div>
                <TrustScoreBadge score={mentor.trust_score} />
            </div>

            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                <button
                    onClick={() => navigate(`/profile/${mentor.senior_id}`)}
                    className="btn-ghost"
                    style={{ flex: 1 }}
                >
                    View Profile
                </button>
                <button
                    onClick={handleConnect}
                    disabled={!!status}
                    className={status ? 'btn-secondary' : 'btn-primary'}
                    style={{ flex: 1 }}
                >
                    {status || 'Connect'}
                </button>
            </div>
        </div>
    );
}
