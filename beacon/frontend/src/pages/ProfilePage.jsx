import React, { useEffect, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { getProfile, addAchievement, updateProfile } from '../api/profile';
import { sendMessageRequest } from '../api/messaging';
import { getUserDomains, addDomain } from '../api/domains';
import { useAuthStore } from '../store/authStore';
import EffectsLayout from '../components/EffectsLayout';
import TrustScoreBadge from '../components/TrustScoreBadge';
import DomainBadge from '../components/DomainBadge';

export default function ProfilePage() {
    const { userId: paramUserId } = useParams();
    const navigate = useNavigate();
    const loggedInUserId = useAuthStore((state) => state.userId);
    const loggedInUser = useAuthStore((state) => state.user);
    const hydrateProfile = useAuthStore((state) => state.hydrateProfile);
    const [connectStatus, setConnectStatus] = useState(null);

    const targetUserId = paramUserId || loggedInUserId;
    const isOwnProfile = !paramUserId || paramUserId === loggedInUserId;

    const [viewedUser, setViewedUser] = useState(null);
    const [loadingProfile, setLoadingProfile] = useState(false);

    const [profileForm, setProfileForm] = useState({ name: '', current_level: '', availability: true });
    const [achievementForm, setAchievementForm] = useState({ title: '', proof_url: '' });
    const [message, setMessage] = useState('');
    const [errorMsg, setErrorMsg] = useState('');

    const [seniorDomains, setSeniorDomains] = useState([]);
    const [domainsLoading, setDomainsLoading] = useState(false);
    const [newDomain, setNewDomain] = useState('');
    const [addingDomain, setAddingDomain] = useState(false);
    const [domainError, setDomainError] = useState('');

    useEffect(() => {
        if (!targetUserId) return;

        if (isOwnProfile) {
            if (!loggedInUser) hydrateProfile();
            else setViewedUser(loggedInUser);
        } else {
            setLoadingProfile(true);
            getProfile(targetUserId)
                .then((data) => setViewedUser(data))
                .catch(() => setViewedUser(null))
                .finally(() => setLoadingProfile(false));
        }
    }, [targetUserId, isOwnProfile, loggedInUser, hydrateProfile]);

    useEffect(() => {
        if (isOwnProfile && loggedInUser) setViewedUser(loggedInUser);
    }, [isOwnProfile, loggedInUser]);

    useEffect(() => {
        if (isOwnProfile && viewedUser) {
            setProfileForm({
                name: viewedUser.name || '',
                current_level: viewedUser.current_level || '',
                availability: !!viewedUser.availability,
            });
        }
    }, [isOwnProfile, viewedUser]);

    useEffect(() => {
        if (isOwnProfile && loggedInUser?.role === 'SENIOR' && loggedInUserId) {
            setDomainsLoading(true);
            getUserDomains(loggedInUserId)
                .then((data) => setSeniorDomains(Array.isArray(data) ? data : []))
                .catch(() => setSeniorDomains([]))
                .finally(() => setDomainsLoading(false));
        }
    }, [isOwnProfile, loggedInUser?.role, loggedInUserId]);

    const handleAddSeniorDomain = async (e) => {
        e.preventDefault();
        if (!newDomain.trim() || !loggedInUserId) return;
        setAddingDomain(true);
        setDomainError('');
        try {
            const result = await addDomain({ user_id: loggedInUserId, raw_interest_text: newDomain.trim() });
            setSeniorDomains((prev) =>
                prev.some((d) => d.domain_id === result.domain_id) ? prev : [...prev, result]
            );
            setNewDomain('');
        } catch (err) {
            const msg =
                err?.response?.data?.detail ||
                err?.response?.data?.error ||
                err?.message ||
                'Failed to add domain';
            setDomainError(msg);
        } finally {
            setAddingDomain(false);
        }
    };

    const handleProfileUpdate = async (event) => {
        event.preventDefault();
        if (!loggedInUserId) return;
        setMessage('');
        setErrorMsg('');
        try {
            await updateProfile(loggedInUserId, profileForm);
            await hydrateProfile();
            setMessage('Profile updated successfully.');
        } catch {
            setErrorMsg('Failed to update profile.');
        }
    };

    const handleAddAchievement = async (event) => {
        event.preventDefault();
        if (!loggedInUserId) return;
        setMessage('');
        setErrorMsg('');
        try {
            await addAchievement(loggedInUserId, achievementForm);
            await hydrateProfile();
            setAchievementForm({ title: '', proof_url: '' });
            setMessage('Achievement added.');
        } catch {
            setErrorMsg('Failed to add achievement.');
        }
    };

    if (!targetUserId) {
        return (
            <EffectsLayout title="Profile" tagline="Sign in to view account details." eyebrow="Account">
                <div className="fx-glass">
                    <p style={{ color: 'var(--text-secondary)' }}>Please sign in to view your profile.</p>
                </div>
            </EffectsLayout>
        );
    }

    const displayUser = viewedUser;
    const pageTitle = isOwnProfile ? 'Your Profile' : `${displayUser?.name || 'Member'} Profile`;
    const pageTagline = isOwnProfile
        ? 'Manage your Orbis identity, availability, expertise domains, and achievements.'
        : 'Review mentor credentials, trust score, and verified achievements.';

    return (
        <EffectsLayout title={pageTitle} tagline={pageTagline} eyebrow={isOwnProfile ? 'Account Settings' : 'Member Directory'}>
            {message && <p className="msg-success" style={{ marginBottom: 16 }}>{message}</p>}
            {errorMsg && <p className="msg-error" style={{ marginBottom: 16 }}>{errorMsg}</p>}

            {/* Overview Card */}
            {loadingProfile ? (
                <div className="fx-glass">
                    <p style={{ color: 'var(--text-secondary)' }}>Loading profile...</p>
                </div>
            ) : displayUser ? (
                <div className="fx-glass">
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 16, flexWrap: 'wrap', marginBottom: 18 }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
                            <div className="orbis-avatar" style={{ width: 48, height: 48, fontSize: '1rem' }}>
                                {(displayUser.name || 'O').slice(0, 2).toUpperCase()}
                            </div>
                            <div>
                                <h2 style={{ margin: 0, fontSize: '1.2rem', color: 'var(--text-heading)' }}>
                                    {displayUser.name}
                                </h2>
                                <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 4, flexWrap: 'wrap' }}>
                                    <span className="badge badge-role">{displayUser.role}</span>
                                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: '0.8rem', color: 'var(--text-secondary)' }}>
                                        <span className={`status-dot ${displayUser.availability ? 'online' : 'offline'}`} />
                                        {displayUser.availability ? 'Available' : 'Unavailable'}
                                    </span>
                                </div>
                            </div>
                        </div>

                        {!isOwnProfile && displayUser.role === 'SENIOR' && (
                            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                                <span style={{ fontSize: '0.78rem', color: 'var(--text-secondary)' }}>Trust Score</span>
                                <TrustScoreBadge score={displayUser.trust_score} />
                            </div>
                        )}
                    </div>

                    <div className="orbis-stats-grid" style={{ marginBottom: 0 }}>
                        {isOwnProfile && (
                            <div className="stat-card">
                                <p className="stat-label" style={{ marginTop: 0 }}>Email</p>
                                <p style={{ color: 'var(--text-heading)', fontWeight: 600, fontSize: '0.92rem', marginTop: 4, wordBreak: 'break-word' }}>
                                    {displayUser.email}
                                </p>
                            </div>
                        )}
                        <div className="stat-card">
                            <p className="stat-label" style={{ marginTop: 0 }}>Academic / Career Level</p>
                            <p style={{ color: 'var(--text-heading)', fontWeight: 600, fontSize: '0.92rem', marginTop: 4 }}>
                                {displayUser.current_level || 'Not specified'}
                            </p>
                        </div>
                        {isOwnProfile && (
                            <div className="stat-card">
                                <p className="stat-label" style={{ marginTop: 0 }}>Active Mentorship Load</p>
                                <p className="stat-value" style={{ fontSize: '1.35rem', marginTop: 4 }}>
                                    {displayUser.active_load ?? 0}
                                </p>
                            </div>
                        )}
                    </div>

                    {!isOwnProfile && displayUser.role === 'SENIOR' && loggedInUser?.role === 'STUDENT' && (
                        <div style={{ marginTop: 18, display: 'flex', gap: 10, flexWrap: 'wrap' }}>
                            <button
                                className="btn-primary"
                                disabled={connectStatus === 'sent' || connectStatus === 'sending'}
                                onClick={async () => {
                                    setConnectStatus('sending');
                                    try {
                                        await sendMessageRequest({
                                            student_id: loggedInUserId,
                                            senior_id: targetUserId,
                                        });
                                        setConnectStatus('sent');
                                    } catch (err) {
                                        if (err?.response?.status === 409) {
                                            setConnectStatus('exists');
                                        } else {
                                            setConnectStatus('error');
                                        }
                                    }
                                }}
                            >
                                {connectStatus === 'sending' ? 'Sending request...' :
                                    connectStatus === 'sent' ? 'Request Sent' :
                                        connectStatus === 'exists' ? 'Already Connected' :
                                            connectStatus === 'error' ? 'Failed — Retry' :
                                                'Send Message Request'}
                            </button>
                            {(connectStatus === 'sent' || connectStatus === 'exists') && (
                                <button
                                    className="btn-secondary"
                                    onClick={() => navigate('/messages')}
                                >
                                    Open Messages
                                </button>
                            )}
                        </div>
                    )}
                </div>
            ) : (
                <div className="fx-glass">
                    <p style={{ color: 'var(--text-secondary)' }}>Profile not found.</p>
                </div>
            )}

            {/* Editable forms */}
            {isOwnProfile && (
                <div className="orbis-grid-2">
                    <div className="fx-glass">
                        <form onSubmit={handleProfileUpdate}>
                            <h3 className="fx-section-title">Profile Details</h3>
                            <div style={{ marginBottom: 12 }}>
                                <label className="orbis-field-label" htmlFor="prof-name">Display name</label>
                                <input
                                    id="prof-name"
                                    type="text"
                                    placeholder="Name"
                                    value={profileForm.name}
                                    onChange={(e) => setProfileForm({ ...profileForm, name: e.target.value })}
                                    className="dark-input"
                                />
                            </div>
                            <div style={{ marginBottom: 14 }}>
                                <label className="orbis-field-label" htmlFor="prof-level">Current level</label>
                                <input
                                    id="prof-level"
                                    type="text"
                                    placeholder="e.g. 3rd Year B.Tech"
                                    value={profileForm.current_level}
                                    onChange={(e) => setProfileForm({ ...profileForm, current_level: e.target.value })}
                                    className="dark-input"
                                />
                            </div>
                            <label style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 18, color: 'var(--text-primary)', fontSize: '0.88rem', cursor: 'pointer' }}>
                                <input
                                    type="checkbox"
                                    checked={profileForm.availability}
                                    onChange={(e) => setProfileForm({ ...profileForm, availability: e.target.checked })}
                                    className="dark-checkbox"
                                />
                                Available for mentoring and new queries
                            </label>
                            <button type="submit" className="btn-primary">Save changes</button>
                        </form>
                    </div>

                    {displayUser?.role === 'SENIOR' && (
                        <div className="fx-glass">
                            <form onSubmit={handleAddAchievement}>
                                <h3 className="fx-section-title">Add Verified Achievement</h3>
                                <div style={{ marginBottom: 12 }}>
                                    <label className="orbis-field-label" htmlFor="ach-title">Achievement title</label>
                                    <input
                                        id="ach-title"
                                        type="text"
                                        placeholder="e.g. Published IEEE paper"
                                        value={achievementForm.title}
                                        onChange={(e) => setAchievementForm({ ...achievementForm, title: e.target.value })}
                                        className="dark-input"
                                        required
                                    />
                                </div>
                                <div style={{ marginBottom: 16 }}>
                                    <label className="orbis-field-label" htmlFor="ach-proof">Proof URL</label>
                                    <input
                                        id="ach-proof"
                                        type="url"
                                        placeholder="https://..."
                                        value={achievementForm.proof_url}
                                        onChange={(e) => setAchievementForm({ ...achievementForm, proof_url: e.target.value })}
                                        className="dark-input"
                                    />
                                </div>
                                <button type="submit" className="btn-primary">Add Achievement</button>
                            </form>
                        </div>
                    )}
                </div>
            )}

            {/* Senior Expertise Domains */}
            {isOwnProfile && displayUser?.role === 'SENIOR' && (
                <div className="fx-glass">
                    <h3 className="fx-section-title">Your Expertise Domains</h3>
                    <p style={{ color: 'var(--text-secondary)', fontSize: '0.85rem', marginBottom: 14 }}>
                        Students are matched to your inbox based on these domains.
                    </p>
                    {domainsLoading ? (
                        <p style={{ color: 'var(--text-muted)', fontSize: '0.86rem' }}>Loading domains...</p>
                    ) : seniorDomains.length === 0 ? (
                        <p style={{ color: 'var(--text-secondary)', fontSize: '0.86rem', marginBottom: 12 }}>
                            No domains added yet. Add your expertise below.
                        </p>
                    ) : (
                        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginBottom: 14 }}>
                            {seniorDomains.map((d) => (
                                <DomainBadge key={d.domain_id} domain={d} />
                            ))}
                        </div>
                    )}
                    <form onSubmit={handleAddSeniorDomain} style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                        <input
                            type="text"
                            placeholder="Add a domain (e.g. Distributed Systems)"
                            value={newDomain}
                            onChange={(e) => setNewDomain(e.target.value)}
                            className="dark-input"
                            style={{ flex: '1 1 240px' }}
                        />
                        <button
                            type="submit"
                            disabled={addingDomain || !newDomain.trim()}
                            className="btn-primary"
                        >
                            {addingDomain ? 'Adding...' : '+ Add Domain'}
                        </button>
                    </form>
                    {domainError && <p className="msg-error" style={{ marginTop: 10 }}>{domainError}</p>}
                </div>
            )}

            {/* Achievements List */}
            <div className="fx-glass">
                <h3 className="fx-section-title">Achievements</h3>
                {(displayUser?.achievements || []).length === 0 ? (
                    <p style={{ color: 'var(--text-muted)', fontSize: '0.88rem' }}>No achievements listed yet.</p>
                ) : (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                        {(displayUser?.achievements || []).map((a) => (
                            <div
                                key={a.id}
                                style={{
                                    display: 'flex',
                                    alignItems: 'center',
                                    justifyContent: 'space-between',
                                    gap: 12,
                                    flexWrap: 'wrap',
                                    padding: '12px 16px',
                                    background: 'var(--bg-input)',
                                    borderRadius: 'var(--radius-sm)',
                                    border: '1px solid var(--border-subtle)',
                                }}
                            >
                                <div>
                                    <span style={{ color: 'var(--text-heading)', fontSize: '0.9rem', fontWeight: 500 }}>
                                        {a.title}
                                    </span>
                                    {a.proof_url && (
                                        <div>
                                            <a href={a.proof_url} target="_blank" rel="noopener noreferrer" style={{ fontSize: '0.78rem' }}>
                                                View verification link
                                            </a>
                                        </div>
                                    )}
                                </div>
                                <span className={`badge ${a.verified ? 'badge-resolved' : 'badge-pending'}`}>
                                    {a.verified ? 'Verified' : 'Pending'}
                                </span>
                            </div>
                        ))}
                    </div>
                )}
            </div>
        </EffectsLayout>
    );
}
