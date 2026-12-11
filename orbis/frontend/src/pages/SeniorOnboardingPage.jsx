import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuthStore } from '../store/authStore';
import { completeSeniorOnboarding } from '../api/profile';
import OrbisLogo from '../components/OrbisLogo';

/**
 * SeniorOnboardingPage — mandatory profile completion for new mentors in Orbis.
 */
export default function SeniorOnboardingPage() {
    const navigate = useNavigate();
    const userId = useAuthStore((s) => s.userId);
    const hydrateProfile = useAuthStore((s) => s.hydrateProfile);

    const [currentLevel, setCurrentLevel] = useState('');
    const [domains, setDomains] = useState(['']);
    const [achievements, setAchievements] = useState([{ title: '', proof_url: '' }]);
    const [error, setError] = useState('');
    const [loading, setLoading] = useState(false);

    const addDomainField = () => setDomains((prev) => [...prev, '']);
    const updateDomain = (i, value) => setDomains((prev) => prev.map((d, idx) => (idx === i ? value : d)));
    const removeDomain = (i) => {
        if (domains.length <= 1) return;
        setDomains((prev) => prev.filter((_, idx) => idx !== i));
    };

    const addAchievementField = () => setAchievements((prev) => [...prev, { title: '', proof_url: '' }]);
    const updateAchievement = (i, field, value) =>
        setAchievements((prev) => prev.map((a, idx) => (idx === i ? { ...a, [field]: value } : a)));
    const removeAchievement = (i) => {
        if (achievements.length <= 1) return;
        setAchievements((prev) => prev.filter((_, idx) => idx !== i));
    };

    const handleSubmit = async (e) => {
        e.preventDefault();
        setError('');

        const validDomains = domains.map((d) => d.trim()).filter(Boolean);
        const validAchievements = achievements.filter((a) => a.title.trim() && a.proof_url.trim());

        if (!currentLevel.trim()) {
            setError('Please enter your current level (e.g. 3rd Year B.Tech).');
            return;
        }
        if (validDomains.length === 0) {
            setError('Please add at least one domain of expertise.');
            return;
        }
        if (validAchievements.length === 0) {
            setError('Please add at least one achievement with a proof URL.');
            return;
        }
        if (achievements.some((a) => a.title.trim() && !a.proof_url.trim())) {
            setError('Proof URL is required for every achievement.');
            return;
        }

        setLoading(true);
        try {
            await completeSeniorOnboarding(userId, {
                current_level: currentLevel.trim(),
                domains: validDomains,
                achievements: validAchievements.map((a) => ({
                    title: a.title.trim(),
                    proof_url: a.proof_url.trim(),
                })),
            });
            await hydrateProfile();
            navigate('/dashboard/senior');
        } catch (err) {
            const d = err?.response?.data;
            if (d && typeof d === 'object') {
                const msgs = Object.values(d).flat();
                setError(msgs.join(' '));
            } else {
                setError('Onboarding failed. Please try again.');
            }
        } finally {
            setLoading(false);
        }
    };

    return (
        <div style={{ minHeight: '100vh', background: 'var(--bg-canvas)' }}>
            <header style={{
                height: 60,
                padding: '0 28px',
                borderBottom: '1px solid var(--border-subtle)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                background: 'var(--bg-primary)',
            }}>
                <OrbisLogo size={28} subtitle="Mentor Setup" />
                <span className="badge badge-cyan">Required Onboarding</span>
            </header>

            <main className="page-container" style={{ maxWidth: 760 }}>
                <div style={{ marginBottom: 24 }}>
                    <h1 className="page-title">Complete your mentor profile</h1>
                    <p className="page-subtitle" style={{ marginBottom: 0 }}>
                        Add your academic level, expertise domains, and verified achievements so Orbis can match you accurately.
                    </p>
                </div>

                <form onSubmit={handleSubmit}>
                    <div className="glass-card-static" style={{ padding: 22, marginBottom: 16 }}>
                        <h3 className="section-title">1. Academic or Career Level</h3>
                        <label className="orbis-field-label" htmlFor="senior-level">
                            Current level *
                        </label>
                        <input
                            id="senior-level"
                            type="text"
                            placeholder="e.g. 3rd Year B.Tech, M.Tech 1st Year"
                            value={currentLevel}
                            onChange={(e) => setCurrentLevel(e.target.value)}
                            className="dark-input"
                            required
                        />
                    </div>

                    <div className="glass-card-static" style={{ padding: 22, marginBottom: 16 }}>
                        <h3 className="section-title">2. Domains of Expertise *</h3>
                        <p style={{ color: 'var(--text-secondary)', fontSize: '0.85rem', marginBottom: 14 }}>
                            Add at least one subject or career domain you can mentor students in.
                        </p>
                        {domains.map((domain, i) => (
                            <div key={i} style={{ display: 'flex', gap: 8, marginBottom: 10 }}>
                                <input
                                    type="text"
                                    placeholder={`Domain ${i + 1} (e.g. Machine Learning)`}
                                    value={domain}
                                    onChange={(e) => updateDomain(i, e.target.value)}
                                    className="dark-input"
                                    style={{ flex: 1 }}
                                />
                                {domains.length > 1 && (
                                    <button
                                        type="button"
                                        onClick={() => removeDomain(i)}
                                        className="btn-danger"
                                        style={{ padding: '8px 12px' }}
                                    >
                                        Remove
                                    </button>
                                )}
                            </div>
                        ))}
                        <button
                            type="button"
                            onClick={addDomainField}
                            className="btn-secondary"
                            style={{ fontSize: '0.82rem', padding: '7px 14px', marginTop: 4 }}
                        >
                            + Add another domain
                        </button>
                    </div>

                    <div className="glass-card-static" style={{ padding: 22, marginBottom: 16 }}>
                        <h3 className="section-title">3. Verified Achievements *</h3>
                        <p style={{ color: 'var(--text-secondary)', fontSize: '0.85rem', marginBottom: 14 }}>
                            Provide at least one project, publication, internship, or award with a verifiable proof URL.
                        </p>
                        {achievements.map((ach, i) => (
                            <div
                                key={i}
                                style={{
                                    padding: 16,
                                    background: 'var(--bg-input)',
                                    border: '1px solid var(--border-subtle)',
                                    borderRadius: 'var(--radius-md)',
                                    marginBottom: 12,
                                }}
                            >
                                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
                                    <span style={{ color: 'var(--text-muted)', fontSize: '0.75rem', fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.06em' }}>
                                        Achievement {i + 1}
                                    </span>
                                    {achievements.length > 1 && (
                                        <button
                                            type="button"
                                            onClick={() => removeAchievement(i)}
                                            className="btn-ghost"
                                            style={{ padding: '4px 10px', color: 'var(--error)' }}
                                        >
                                            Remove
                                        </button>
                                    )}
                                </div>
                                <div style={{ marginBottom: 10 }}>
                                    <label className="orbis-field-label">Title *</label>
                                    <input
                                        type="text"
                                        placeholder="e.g. Built a RAG chatbot or Summer SWE Intern"
                                        value={ach.title}
                                        onChange={(e) => updateAchievement(i, 'title', e.target.value)}
                                        className="dark-input"
                                    />
                                </div>
                                <div>
                                    <label className="orbis-field-label">Proof URL *</label>
                                    <input
                                        type="url"
                                        placeholder="https://github.com/..."
                                        value={ach.proof_url}
                                        onChange={(e) => updateAchievement(i, 'proof_url', e.target.value)}
                                        className="dark-input"
                                        required
                                    />
                                </div>
                            </div>
                        ))}
                        <button
                            type="button"
                            onClick={addAchievementField}
                            className="btn-secondary"
                            style={{ fontSize: '0.82rem', padding: '7px 14px', marginTop: 4 }}
                        >
                            + Add another achievement
                        </button>
                    </div>

                    {error && <p className="msg-error" style={{ marginBottom: 14 }}>{error}</p>}

                    <button
                        type="submit"
                        className="btn-primary"
                        disabled={loading}
                        style={{ width: '100%', padding: '13px', fontSize: '0.95rem' }}
                    >
                        {loading ? 'Saving profile...' : 'Complete Onboarding & Enter Orbis'}
                    </button>
                </form>
            </main>
        </div>
    );
}
