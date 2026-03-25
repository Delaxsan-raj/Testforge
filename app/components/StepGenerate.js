'use client';

import { useState } from 'react';
import { useAppContext } from '../context/AppContext';
import { buildPrompt, parseAIResponse } from '../utils/promptBuilder';
import { callGemini, callChatGPT } from '../utils/apiClient';
import { flattenSelectedDiscovery } from '../utils/moduleDiscovery';

function chunkModules(modules, size) {
  const chunks = [];

  for (let i = 0; i < modules.length; i += size) {
    chunks.push(modules.slice(i, i + size));
  }

  return chunks;
}

function getBatchSize(model) {
  if (model === 'gemini') return 1;
  return 3;
}

function getCoverageMode() {
  return document.getElementById('coverageMode')?.value || 'balanced';
}

function getCaseBudget(coverageMode, hasModules) {
  if (coverageMode === 'cheapest') return hasModules ? '3-5 total per selected area' : '8-12 total across all inferred areas';
  if (coverageMode === 'lean') return hasModules ? '5-8 total per selected area' : '12-18 total across all inferred areas';
  return hasModules ? 'cover all important test cases for each selected area' : 'cover all important inferred areas from the provided context';
}

function normalizeIds(testCases) {
  return testCases.map((tc, i) => ({
    ...tc,
    id: `TC-${String(i + 1).padStart(3, '0')}`,
  }));
}

function buildContextOnlyTargets({ url, desc, tech, figmaUrl, screenshots, figmaImages }) {
  const capabilities = [];
  const pageTitles = [];

  if (screenshots.length) {
    capabilities.push('screenshots provided');
    pageTitles.push(...screenshots.slice(0, 6).map(item => item.name));
  }

  if (figmaImages.length) {
    capabilities.push('figma frames provided');
    pageTitles.push(...figmaImages.slice(0, 6).map(item => item.name));
  }

  if (desc) capabilities.push('manual business context provided');
  if (tech) capabilities.push(`tech stack: ${tech}`);
  if (figmaUrl) capabilities.push('figma url provided');

  return [{
    key: 'context-driven',
    label: 'Context-Driven Coverage',
    routes: url ? [url] : [],
    capabilities,
    pageTitles,
  }];
}

export default function StepGenerate() {
  const {
    step, goStep, model, modules, selectedModules, screenshots, figmaImages, setTestCases
  } = useAppContext();

  const [generating, setGenerating] = useState(false);
  const [progress, setProgress] = useState(0);
  const [status, setStatus] = useState('');
  const [showBar, setShowBar] = useState(false);
  const selectedAreas = flattenSelectedDiscovery(modules, selectedModules);

  const handleGenerate = async () => {
    const apiKey = document.getElementById('apiKey')?.value?.trim();
    const url = document.getElementById('appUrl')?.value?.trim() || '';
    const env = document.getElementById('envType')?.value || 'Staging';
    const user = document.getElementById('appUser')?.value?.trim() || '';
    const pass = document.getElementById('appPass')?.value?.trim() || '';
    const figmaUrl = document.getElementById('figmaUrl')?.value?.trim() || '';
    const desc = document.getElementById('manualDesc')?.value?.trim() || '';
    const userStories = document.getElementById('userStories')?.value?.trim() || '';
    const tech = document.getElementById('techStack')?.value?.trim() || '';
    if (!apiKey) {
      setStatus('❌ API key is missing. Redirecting to Step 1...');
      setTimeout(() => goStep(1), 1000);
      return;
    }

    const hasContextInputs = Boolean(
      selectedAreas.length ||
      screenshots.length ||
      figmaImages.length ||
      figmaUrl ||
      desc ||
      userStories ||
      tech ||
      url
    );

    if (!hasContextInputs) {
      setStatus('❌ Add discovered modules or provide screenshots/context before generating.');
      setTimeout(() => goStep(2), 1000);
      return;
    }

    setGenerating(true);
    setShowBar(true);
    setProgress(0);
    setStatus('⏳ Building prompt...');

    try {
      const framework = document.getElementById('framework')?.value || 'Playwright';
      const coverageMode = getCoverageMode();
      const includeImages = document.getElementById('includeVisualContext')?.checked ?? true;
      const types = [];
      if (document.getElementById('chk-e2e')?.checked) types.push('E2E/Functional');
      if (document.getElementById('chk-api')?.checked) types.push('API');
      if (document.getElementById('chk-ui')?.checked) types.push('UI/Visual');
      if (document.getElementById('chk-neg')?.checked) types.push('Negative/Edge Case');

      const provider = model === 'gemini' ? 'Gemini' : 'ChatGPT';
      const effectiveAreas = selectedAreas.length
        ? selectedAreas
        : buildContextOnlyTargets({
            url,
            desc: [desc, userStories].filter(Boolean).join('\n'),
            tech,
            figmaUrl,
            screenshots,
            figmaImages,
          });
      const moduleBatches = chunkModules(effectiveAreas, getBatchSize(model));
      const combined = [];
      const totalBatches = moduleBatches.length;
      const visualInputs = includeImages ? [...screenshots, ...figmaImages] : [];
      const caseBudget = getCaseBudget(coverageMode, selectedAreas.length > 0);

      const generateBatch = async (batchModules, batchIndex, attempt = 0) => {
        const prompt = buildPrompt({
          url,
          env,
          user,
          pass,
          figmaUrl,
          desc,
          userStories,
          tech,
          framework,
          coverageMode,
          caseBudget,
          selectedModules: batchModules,
          contextOnly: !selectedAreas.length,
          screenshots: includeImages ? screenshots : [],
          figmaImages: includeImages ? figmaImages : [],
          types,
        });

        const retryLabel = attempt > 0 ? ` (retry ${attempt})` : '';
        setStatus(`⏳ Sending batch ${batchIndex}/${totalBatches} to ${provider}${retryLabel}...`);

        let raw;
        if (model === 'gemini') {
          raw = await callGemini(apiKey, prompt, visualInputs);
        } else {
          raw = await callChatGPT(apiKey, prompt, visualInputs);
        }

        setStatus(`⏳ Parsing batch ${batchIndex}/${totalBatches}${retryLabel}...`);

        try {
          return parseAIResponse(raw);
        } catch (err) {
          const isTruncated = err.message.includes('cut off before the JSON finished');

          if (isTruncated && batchModules.length > 1) {
            const midpoint = Math.ceil(batchModules.length / 2);
            const left = await generateBatch(batchModules.slice(0, midpoint), batchIndex, attempt);
            const right = await generateBatch(batchModules.slice(midpoint), batchIndex, attempt);
            return [...left, ...right];
          }

          if (isTruncated && attempt < 2) {
            setStatus(`⏳ Retrying batch ${batchIndex}/${totalBatches} with a smaller module split...`);
            return generateBatch(batchModules, batchIndex, attempt + 1);
          }

          throw err;
        }
      };

      setProgress(15);

      for (let i = 0; i < moduleBatches.length; i += 1) {
        const batchModules = moduleBatches[i];
        setProgress(15 + Math.round((i / moduleBatches.length) * 55));
        const parsedBatch = await generateBatch(batchModules, i + 1);
        combined.push(...parsedBatch);
        setProgress(15 + Math.round(((i + 1) / moduleBatches.length) * 55));
      }

      const parsed = normalizeIds(combined);

      setProgress(85);
      setStatus('⏳ Building results...');

      setTestCases(parsed);

      setProgress(100);
      setStatus(`✅ Generated ${parsed.length} test cases!`);

      setTimeout(() => goStep(4), 800);
    } catch (err) {
      setStatus(`❌ Error: ${err.message}`);
      setProgress(0);
    } finally {
      setGenerating(false);
    }
  };

  return (
    <section className={`panel${step === 3 ? ' active' : ''}`}>
      {/* Readiness Check */}
      {(!selectedAreas.length && !screenshots.length && !figmaImages.length) && (
        <div className="card" style={{
          borderColor: 'var(--amber)',
          background: 'rgba(245, 158, 11, 0.06)',
        }}>
          <div className="card-title" style={{ color: 'var(--amber)' }}>
            <span className="icon">⚠️</span> Setup Required
          </div>
          <div style={{ fontSize: '.88rem', color: 'var(--text2)', lineHeight: '1.8' }}>
            <div>
              {!selectedAreas.length && (
                <span>📦 <strong>No modules or context yet</strong> — Go to{' '}
                  <span
                    style={{ color: 'var(--accent2)', cursor: 'pointer', textDecoration: 'underline' }}
                    onClick={() => goStep(2)}
                  >Step 2</span> to add screenshots/context, or use Step 1 discovery.
                </span>
              )}
            </div>
          </div>
        </div>
      )}

      {(!selectedAreas.length && (screenshots.length || figmaImages.length)) && (
        <div className="card" style={{
          borderColor: 'rgba(34, 197, 94, 0.3)',
          background: 'rgba(34, 197, 94, 0.04)',
        }}>
          <div className="card-title" style={{ color: 'var(--green)' }}>
            <span className="icon">🧠</span> Context-only generation enabled
          </div>
          <div style={{ fontSize: '.88rem', color: 'var(--text2)', lineHeight: '1.8' }}>
            Step 2 screenshots, descriptions, and user stories will be used to infer the test areas even without Step 1 module discovery.
          </div>
        </div>
      )}

      {/* Test Scope Card */}
      <div className="card">
        <div className="card-title"><span className="icon">🎯</span> Test Scope</div>
        <div className="check-group">
          <label className="check-item">
            <input type="checkbox" id="chk-e2e" defaultChecked /> E2E / Functional
          </label>
          <label className="check-item">
            <input type="checkbox" id="chk-api" defaultChecked /> API
          </label>
          <label className="check-item">
            <input type="checkbox" id="chk-ui" defaultChecked /> UI / Visual
          </label>
          <label className="check-item">
            <input type="checkbox" id="chk-neg" defaultChecked /> Negative / Edge
          </label>
        </div>
      </div>

      {/* Generation Settings Card */}
      <div className="card">
        <div className="card-title"><span className="icon">⚙️</span> Generation Settings</div>
        <div className="form-row">
          <div className="form-group">
            <label>Automation Framework</label>
            <select id="framework">
              <option>Playwright</option>
              <option>Cypress</option>
              <option>Selenium</option>
              <option>Postman</option>
              <option>RestAssured</option>
              <option>Manual</option>
            </select>
          </div>
        </div>
        <div className="form-row">
          <div className="form-group">
            <label>Cost Mode</label>
            <select id="coverageMode" defaultValue="lean">
              <option value="cheapest">Cheapest (smallest output)</option>
              <option value="lean">Lean</option>
              <option value="balanced">Balanced</option>
            </select>
          </div>
          <div className="form-group">
            <label>Visual Context</label>
            <label className="check-item" style={{ marginTop: '10px' }}>
              <input type="checkbox" id="includeVisualContext" defaultChecked />
              Send screenshots/Figma images to the AI
            </label>
          </div>
        </div>
        <div style={{ fontSize: '.82rem', color: 'var(--text3)' }}>
          Cheapest mode plus disabling visual context is the lowest-cost setup. Screenshots stay uploaded in the UI, but they will not be sent unless this checkbox is enabled.
        </div>
      </div>

      {/* Generate Button Card */}
      <div className="card" style={{ textAlign: 'center' }}>
        <button
          className="btn btn-primary"
          onClick={handleGenerate}
          disabled={generating}
          style={{ fontSize: '1rem', padding: '14px 40px' }}
        >
          {generating ? '⏳ Generating...' : '🚀 Generate Test Cases'}
        </button>

        <div className={`load-bar${showBar ? '' : ' hidden'}`}>
          <div className="load-fill" style={{ width: `${progress}%` }} />
        </div>
        <div className="gen-status">{status}</div>
      </div>

      <div className="nav-buttons">
        <button className="btn btn-secondary" onClick={() => goStep(2)}>← Context</button>
      </div>
    </section>
  );
}
