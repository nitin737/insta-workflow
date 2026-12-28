import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { ArrowDown, ArrowUp, CheckCircle2, Plus, Trash2 } from 'lucide-react';
import {
  approveAiReelStoryboard,
  createAiReelProject,
  fetchAiReelCatalog,
  resolveAiReelStoryboard,
  type AiReelCatalog,
} from '../services/aiReelApi';
import {
  approvalMatchesProject,
  normalizeStoryboard,
  storyboardFingerprint,
  type AiReelStoryboard,
} from '../utils/aiReelStoryboard';

const baseConfiguration = {
  generationMode: 'IMAGE_MOTION_MVP',
  durationSeconds: 15,
  aspectRatio: '9:16',
  resolution: '1080x1920',
  fps: 30,
  visualStyle: 'educational',
  sceneCount: 3,
  transition: 'cut',
  cameraMotion: 'none',
  narration: 'disabled',
  subtitles: 'disabled',
};

export default function AiReelStudioPage() {
  const [mode, setMode] = useState<'TOPIC_TO_REEL' | 'SCRIPT_TO_REEL'>('TOPIC_TO_REEL');
  const [source, setSource] = useState('');
  const [catalog, setCatalog] = useState<AiReelCatalog | null>(null);
  const [configuration, setConfiguration] = useState(baseConfiguration);
  const [storyboard, setStoryboard] = useState<AiReelStoryboard | null>(null);
  const [approvedFingerprint, setApprovedFingerprint] = useState<string | null>(null);
  const [approvedProjectId, setApprovedProjectId] = useState<string | null>(null);
  const [projectId, setProjectId] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const storyboardFingerprintRef = useRef<string | null>(null);

  useEffect(() => {
    fetchAiReelCatalog().then(setCatalog).catch((reason) => setError(reason instanceof Error ? reason.message : 'Catalog unavailable.'));
  }, []);

  const fingerprint = useMemo(() => storyboard ? storyboardFingerprint(storyboard) : null, [storyboard]);
  const approved = approvalMatchesProject(projectId, approvedProjectId, fingerprint, approvedFingerprint);

  const resetProjectApproval = () => {
    setProjectId(null);
    setApprovedFingerprint(null);
    setApprovedProjectId(null);
  };

  const revokeIfChanged = (next: AiReelStoryboard) => {
    setStoryboard(next);
    storyboardFingerprintRef.current = storyboardFingerprint(next);
    resetProjectApproval();
    setApprovedFingerprint((current) => {
      if (current && storyboardFingerprint(next) !== current) return null;
      return current;
    });
  };

  const createStoryboard = async (event: FormEvent) => {
    event.preventDefault();
    if (!source.trim()) {
      setError('Enter a topic or script before creating a storyboard.');
      return;
    }
    setLoading(true);
    setError('');
    try {
      const response = await resolveAiReelStoryboard({ ...configuration, creationMode: mode });
      const next = normalizeStoryboard(response.storyboard);
      resetProjectApproval();
      storyboardFingerprintRef.current = storyboardFingerprint(next);
      setConfiguration((current) => ({ ...current, sceneCount: next.scenes.length }));
      setStoryboard(next);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Could not create storyboard.');
    } finally {
      setLoading(false);
    }
  };

  const editScene = (index: number, field: 'narration' | 'visualPrompt' | 'durationSeconds', value: string) => {
    if (!storyboard) return;
    const scenes = storyboard.scenes.map((scene, sceneIndex) => sceneIndex === index
      ? { ...scene, [field]: field === 'durationSeconds' ? Math.max(1, Number(value || 1)) : value }
      : scene);
    const estimatedDurationSeconds = scenes.reduce((total, scene) => total + (scene.durationSeconds ?? 0), 0) ||
      storyboard.estimatedDurationSeconds;
    revokeIfChanged({ ...storyboard, scenes, estimatedDurationSeconds });
  };

  const moveScene = (index: number, delta: number) => {
    if (!storyboard) return;
    const target = index + delta;
    if (target < 0 || target >= storyboard.scenes.length) return;
    const scenes = [...storyboard.scenes];
    [scenes[index], scenes[target]] = [scenes[target], scenes[index]];
    revokeIfChanged({ ...storyboard, scenes });
  };

  const removeScene = (index: number) => {
    if (!storyboard || storyboard.scenes.length <= 3) return;
    revokeIfChanged({ ...storyboard, scenes: storyboard.scenes.filter((_, sceneIndex) => sceneIndex !== index) });
  };

  const addScene = () => {
    if (!storyboard || storyboard.scenes.length >= 5) return;
    revokeIfChanged({
      ...storyboard,
      scenes: [...storyboard.scenes, {
        id: `scene-${storyboard.scenes.length + 1}`,
        narration: 'Add narration.',
        visualPrompt: 'Add a visual prompt.',
        durationSeconds: 5,
      }],
    });
  };

  const approve = async () => {
    if (!storyboard) return;
    const storyboardAtApproval = storyboard;
    const fingerprintAtApproval = storyboardFingerprint(storyboardAtApproval);
    setLoading(true);
    setError('');
    try {
      let id = projectId;
      if (!id) {
        const project = await createAiReelProject(`AI Reel - ${source.trim().slice(0, 48)}`, {
          creationMode: mode,
          source,
          storyboard: storyboardAtApproval,
          configuration,
        });
        if (storyboardFingerprintRef.current !== fingerprintAtApproval) {
          throw new Error('The storyboard changed while approval was in progress.');
        }
        id = project.id;
        setProjectId(id);
      }
      if (storyboardFingerprint(storyboardAtApproval) !== fingerprintAtApproval
        || storyboardFingerprintRef.current !== fingerprintAtApproval) {
        throw new Error('The storyboard changed before approval was completed.');
      }
      await approveAiReelStoryboard(id, {
        approved: true,
        storyboardVersion: 1,
        storyboard: storyboardAtApproval,
        storyboardFingerprint: fingerprintAtApproval,
      });
      setApprovedFingerprint(fingerprintAtApproval);
      setApprovedProjectId(id);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Could not approve storyboard.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <main className="ai-reel-studio">
      <header className="ai-reel-studio__header">
        <div>
          <p className="ai-reel-studio__eyebrow">AI Reel Studio</p>
          <h1>Plan an Educational Reel</h1>
        </div>
        <span className={`ai-reel-studio__approval ${approved ? 'approved' : ''}`}>
          {approved ? 'Storyboard approved' : 'Approval required'}
        </span>
      </header>

      {error && <div className="ai-reel-studio__error" role="alert">{error}</div>}

      <div className="ai-reel-studio__layout">
        <form className="ai-reel-studio__panel ai-reel-studio__create" onSubmit={createStoryboard}>
          <h2>Create</h2>
          <div className="ai-reel-studio__modes" role="radiogroup" aria-label="Creation mode">
            <button type="button" role="radio" aria-checked={mode === 'TOPIC_TO_REEL'} className={mode === 'TOPIC_TO_REEL' ? 'active' : ''} onClick={() => { setMode('TOPIC_TO_REEL'); resetProjectApproval(); }}>Topic</button>
            <button type="button" role="radio" aria-checked={mode === 'SCRIPT_TO_REEL'} className={mode === 'SCRIPT_TO_REEL' ? 'active' : ''} onClick={() => { setMode('SCRIPT_TO_REEL'); resetProjectApproval(); }}>Script</button>
          </div>
          <label htmlFor="ai-reel-source">{mode === 'TOPIC_TO_REEL' ? 'Topic' : 'Script'}</label>
          <textarea id="ai-reel-source" value={source} onChange={(event) => { setSource(event.target.value); resetProjectApproval(); }} rows={7} />
          <div className="ai-reel-studio__brief-fields">
            <label>Duration
              <select value={configuration.durationSeconds} onChange={(event) => { setConfiguration({ ...configuration, durationSeconds: Number(event.target.value) }); resetProjectApproval(); }}>
                {(catalog?.durationSeconds ?? [15, 20, 30]).map((value) => <option key={value} value={value}>{value}s</option>)}
              </select>
            </label>
            <label>Aspect
              <select value={configuration.aspectRatio} disabled={(catalog?.aspectRatios ?? ['9:16']).length !== 1}>
                {(catalog?.aspectRatios ?? ['9:16']).map((value) => <option key={value}>{value}</option>)}
              </select>
            </label>
          </div>
          <button className="ai-reel-studio__primary" type="submit" disabled={loading}>Create storyboard</button>
        </form>

        <section className="ai-reel-studio__panel ai-reel-studio__storyboard" aria-labelledby="storyboard-heading">
          <h2 id="storyboard-heading">Educational storyboard</h2>
          {!storyboard ? (
            <div className="ai-reel-studio__empty">Create a storyboard to review scenes and approve the plan.</div>
          ) : (
            <>
              <label>Hook
                <input value={storyboard.hook} onChange={(event) => revokeIfChanged({ ...storyboard, hook: event.target.value })} />
              </label>
              <div className="ai-reel-studio__summary">
                <strong>{storyboard.estimatedDurationSeconds}s</strong>
                <span>{storyboard.scriptSummary ?? 'Educational scene outline'}</span>
              </div>
              <div className="ai-reel-studio__scenes">
                {storyboard.scenes.map((scene, index) => (
                  <article className="ai-reel-studio__scene" key={scene.id}>
                    <div className="ai-reel-studio__scene-heading">
                      <strong>Scene {index + 1}</strong>
                      <div>
                        <button type="button" aria-label={`Move scene ${index + 1} up`} onClick={() => moveScene(index, -1)} disabled={index === 0}><ArrowUp size={16} /></button>
                        <button type="button" aria-label={`Move scene ${index + 1} down`} onClick={() => moveScene(index, 1)} disabled={index === storyboard.scenes.length - 1}><ArrowDown size={16} /></button>
                        <button type="button" aria-label={`Remove scene ${index + 1}`} onClick={() => removeScene(index)} disabled={storyboard.scenes.length <= 3}><Trash2 size={16} /></button>
                      </div>
                    </div>
                    <label>Narration<textarea rows={2} value={scene.narration} onChange={(event) => editScene(index, 'narration', event.target.value)} /></label>
                    <label>Visual prompt<textarea rows={2} value={scene.visualPrompt} onChange={(event) => editScene(index, 'visualPrompt', event.target.value)} /></label>
                    <label>Duration (s)<input type="number" min={1} value={scene.durationSeconds ?? 5} onChange={(event) => editScene(index, 'durationSeconds', event.target.value)} /></label>
                  </article>
                ))}
              </div>
              <button type="button" className="ai-reel-studio__add" onClick={addScene} disabled={storyboard.scenes.length >= 5}><Plus size={16} /> Add scene</button>
              <div className="ai-reel-studio__approval-row">
                <p>{approved ? 'Approved snapshot is current.' : 'Storyboard changes require explicit reapproval.'}</p>
                <button type="button" className="ai-reel-studio__approve" onClick={approve} disabled={loading || approved}>
                  <CheckCircle2 size={18} /> {approved ? 'Approved' : 'Approve storyboard'}
                </button>
              </div>
            </>
          )}
        </section>
      </div>
    </main>
  );
}
