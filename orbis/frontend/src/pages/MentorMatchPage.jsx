import React, { useEffect, useState } from 'react';
import { useAuthStore } from '../store/authStore';
import { getUserDomains, addDomain } from '../api/domains';
import { findMentors, findPeers } from '../api/mentorMatching';
import DomainBadge from '../components/DomainBadge';
import MentorCard from '../components/MentorCard';
import PeerCard from '../components/PeerCard';
import EffectsLayout from '../components/EffectsLayout';

export default function MentorMatchPage() {
    const userId = useAuthStore((s) => s.userId);
    const [mode, setMode] = useState('MENTOR');
    const [userDomains, setUserDomains] = useState([]);
    const [selectedDomain, setSelectedDomain] = useState(null);
    const [mentors, setMentors] = useState([]);
    const [peers, setPeers] = useState([]);
    const [loading, setLoading] = useState(false);
    const [domainsLoading, setDomainsLoading] = useState(true);
    const [newDomain, setNewDomain] = useState('');
    const [addingDomain, setAddingDomain] = useState(false);
    const [addError, setAddError] = useState('');

    useEffect(() => {
        if (!userId) return;
        setDomainsLoading(true);
        getUserDomains(userId)
            .then((data) => setUserDomains(Array.isArray(data) ? data : []))
            .catch(() => { })
            .finally(() => setDomainsLoading(false));
    }, [userId]);

    const handleSelectDomain = async (domain) => {
        setSelectedDomain(domain);
        setLoading(true);
        setMentors([]);
        setPeers([]);
        try {
            if (mode === 'MENTOR') {
                const result = await findMentors({ student_id: userId, domain_id: domain.domain_id, priority: 1 });
                setMentors(Array.isArray(result) ? result : (result?.matched_seniors || []));
            } else {
                const result = await findPeers({ student_id: userId, domain_id: domain.domain_id, top_k: 12 });
                setPeers(Array.isArray(result) ? result : []);
            }
        } catch {
            setMentors([]);
            setPeers([]);
        } finally {
            setLoading(false);
        }
    };

    const handleFindSimilarPeers = async () => {
        if (!userId) return;
        setLoading(true);
        setPeers([]);
        try {
            const payload = selectedDomain
                ? { student_id: userId, domain_id: selectedDomain.domain_id, top_k: 12 }
                : { student_id: userId, top_k: 12 };
            const result = await findPeers(payload);
            setPeers(Array.isArray(result) ? result : []);
        } catch {
            setPeers([]);
        } finally {
            setLoading(false);
        }
    };

    const handleAddDomain = async (e) => {
        e.preventDefault();
        if (!newDomain.trim() || !userId) return;
        setAddingDomain(true);
        setAddError('');
        try {
            const result = await addDomain({ user_id: userId, raw_interest_text: newDomain.trim() });
            setUserDomains((prev) =>
                prev.some((d) => d.domain_id === result.domain_id) ? prev : [...prev, result]
            );
            setNewDomain('');
        } catch (err) {
            const msg =
                err?.response?.data?.detail ||
                err?.response?.data?.error ||
                err?.message ||
                'Failed to add domain';
            setAddError(msg);
        } finally {
            setAddingDomain(false);
        }
    };

    return (
        <EffectsLayout
            eyebrow="Graph + Semantic Discovery"
            title={mode === 'MENTOR' ? 'Discover Senior Mentors' : 'Discover Similar Peers'}
            tagline={
                mode === 'MENTOR'
                    ? 'Select one of your domains to match with trust-scored senior mentors.'
                    : 'Find students sharing your domains and comparable academic paths.'
            }
        >
            {/* Controls Card */}
            <div className="fx-glass">
                <div style={{ display: 'flex', gap: 8, marginBottom: 18, flexWrap: 'wrap' }}>
                    <button
                        type="button"
                        onClick={() => {
                            setMode('MENTOR');
                            setPeers([]);
                        }}
                        className={mode === 'MENTOR' ? 'btn-primary' : 'btn-secondary'}
                    >
                        Senior Mentors
                    </button>
                    <button
                        type="button"
                        onClick={() => {
                            setMode('PEER');
                            setMentors([]);
                        }}
                        className={mode === 'PEER' ? 'btn-primary' : 'btn-secondary'}
                    >
                        Similar Peers
                    </button>
                </div>

                <h3 className="fx-section-title">Filter by Your Domains</h3>
                {domainsLoading ? (
                    <p style={{ color: 'var(--text-muted)', fontSize: '0.88rem' }}>Loading your domains...</p>
                ) : userDomains.length === 0 ? (
                    <p style={{ color: 'var(--text-secondary)', fontSize: '0.88rem' }}>
                        No domains added yet. Add one below to start matching.
                    </p>
                ) : (
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                        {userDomains.map((d) => (
                            <DomainBadge
                                key={d.domain_id}
                                domain={d}
                                selected={selectedDomain?.domain_id === d.domain_id}
                                onClick={() => handleSelectDomain(d)}
                            />
                        ))}
                    </div>
                )}

                {mode === 'PEER' && (
                    <div style={{ marginTop: 14 }}>
                        <button
                            type="button"
                            className="btn-primary"
                            disabled={loading}
                            onClick={handleFindSimilarPeers}
                        >
                            {loading ? 'Searching...' : 'Search Similar Peers'}
                        </button>
                        <p style={{ color: 'var(--text-muted)', fontSize: '0.78rem', marginTop: 8, marginBottom: 0 }}>
                            Select a domain above to filter by topic, or search across all your domains.
                        </p>
                    </div>
                )}

                <hr className="dark-divider" />

                <form onSubmit={handleAddDomain} style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                    <input
                        type="text"
                        placeholder="Add a domain (e.g. Machine Learning)"
                        value={newDomain}
                        onChange={(e) => setNewDomain(e.target.value)}
                        className="dark-input"
                        style={{ flex: '1 1 220px' }}
                    />
                    <button
                        type="submit"
                        disabled={addingDomain || !newDomain.trim()}
                        className="btn-primary"
                    >
                        {addingDomain ? 'Adding...' : '+ Add Domain'}
                    </button>
                </form>
                {addError && <p className="msg-error" style={{ marginTop: 10, marginBottom: 0 }}>{addError}</p>}
            </div>

            {/* Results */}
            {mode === 'MENTOR' && selectedDomain && (
                <section>
                    <h3 className="fx-section-title">
                        Mentors for &ldquo;{selectedDomain.name || selectedDomain.domain_name}&rdquo;
                    </h3>
                    {loading ? (
                        <div className="fx-glass">
                            <p style={{ color: 'var(--text-muted)', margin: 0 }}>Searching for mentors...</p>
                        </div>
                    ) : mentors.length === 0 ? (
                        <div className="fx-glass" style={{ textAlign: 'center' }}>
                            <p style={{ margin: 0, color: 'var(--text-secondary)' }}>
                                No mentors matched for this domain yet. Available seniors will be notified.
                            </p>
                        </div>
                    ) : (
                        <div className="orbis-grid-2">
                            {mentors.map((m) => (
                                <MentorCard
                                    key={m.senior_id}
                                    mentor={m}
                                    domainId={selectedDomain.domain_id}
                                    domainName={selectedDomain.name || selectedDomain.domain_name}
                                />
                            ))}
                        </div>
                    )}
                </section>
            )}

            {mode === 'PEER' && (
                <section>
                    <h3 className="fx-section-title">
                        Similar peers{selectedDomain ? ` for "${selectedDomain.name || selectedDomain.domain_name}"` : ''}
                    </h3>
                    {loading ? (
                        <div className="fx-glass">
                            <p style={{ color: 'var(--text-muted)', margin: 0 }}>Searching for peers...</p>
                        </div>
                    ) : peers.length === 0 ? (
                        <div className="fx-glass" style={{ textAlign: 'center' }}>
                            <p style={{ margin: 0, color: 'var(--text-secondary)' }}>
                                No matching peers found yet. Add more domains and search again.
                            </p>
                        </div>
                    ) : (
                        <div className="orbis-grid-2">
                            {peers.map((p) => (
                                <PeerCard key={p.student_id} peer={p} />
                            ))}
                        </div>
                    )}
                </section>
            )}
        </EffectsLayout>
    );
}
