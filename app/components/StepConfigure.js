'use client';

import { useState, useRef } from 'react';
import { useAppContext } from '../context/AppContext';

export default function StepConfigure() {
  const {
    step, goStep, model, setModel, modules, setModules,
    selectedModules, setSelectedModules, toggleModule, toggleSubmodule, selectAllDiscovered
  } = useAppContext();

  const [showKey, setShowKey] = useState(false);
  const [logLines, setLogLines] = useState([]);
  const [discovering, setDiscovering] = useState(false);
  const logRef = useRef(null);

  const handleSelectModel = (m) => {
    setModel(m);
  };

  const handleDiscoverModules = async () => {
    const url = document.getElementById('appUrl')?.value?.trim();
    const username = document.getElementById('appUser')?.value?.trim() || '';
    const password = document.getElementById('appPass')?.value?.trim() || '';
    if (!url) { alert('Please enter an Application URL first.'); return; }
    setDiscovering(true);
    setLogLines(['-> Starting module discovery...']);

    try {
      const resp = await fetch('/api/discover-modules', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url, username, password }),
      });

      const data = await resp.json();
      if (!resp.ok) {
        throw new Error(data.error || 'Module discovery failed.');
      }

      setLogLines(data.logs || []);
      setModules(data.modules || []);
      selectAllDiscovered(data.modules || []);
    } catch (err) {
      setLogLines(prev => [...prev, `-> Discovery failed: ${err.message}`]);
      setModules([]);
      setSelectedModules([]);
    } finally {
      setDiscovering(false);
    }
  };

  return (
    <section className={`panel${step === 1 ? ' active' : ''}`}>
      {/* AI Model Card */}
      <div className="card">
        <div className="card-title"><span className="icon">🤖</span> AI Model</div>
        <div className="model-toggle">
          <div
            className={`model-tab${model === 'gemini' ? ' active' : ''}`}
            onClick={() => handleSelectModel('gemini')}
          >
            <div className="name">◇ Gemini</div>
            <div className="sub">gemini-2.5-flash-lite · lowest cost</div>
          </div>
          <div
            className={`model-tab${model === 'gpt' ? ' active' : ''}`}
            onClick={() => handleSelectModel('gpt')}
          >
            <div className="name">◆ ChatGPT</div>
            <div className="sub">gpt-4o-mini · reliable</div>
          </div>
        </div>
        <div className="form-group">
          <label>API Key</label>
          <div className="input-with-btn">
            <input
              type={showKey ? 'text' : 'password'}
              id="apiKey"
              placeholder={model === 'gemini'
                ? 'Enter your Gemini API key (AIza...)'
                : 'Enter your OpenAI API key (sk-...)'}
            />
            <button className="btn btn-secondary btn-sm" onClick={() => setShowKey(!showKey)}>
              {showKey ? '🙈' : '👁'}
            </button>
          </div>
        </div>
      </div>

      {/* Application Details Card */}
      <div className="card">
        <div className="card-title"><span className="icon">🌐</span> Application Details</div>
        <div className="form-group">
          <label>Application URL</label>
          <input type="url" id="appUrl" placeholder="https://your-app.com" />
        </div>
        <div className="form-row">
          <div className="form-group">
            <label>Environment</label>
            <select id="envType">
              <option>Staging</option>
              <option>Production</option>
              <option>Development</option>
              <option>Local</option>
            </select>
          </div>
          <div className="form-group">
            <label>Username</label>
            <input type="text" id="appUser" placeholder="test@example.com" />
          </div>
        </div>
        <div className="form-group">
          <label>Password</label>
          <input type="password" id="appPass" placeholder="••••••••" />
        </div>
      </div>

      {/* Module Discovery Card */}
      <div className="card">
        <div className="card-title"><span className="icon">📦</span> Module Discovery</div>
        <div style={{ fontSize: '.88rem', color: 'var(--text2)', lineHeight: '1.8', marginBottom: '14px' }}>
          This version attempts a real same-origin crawl. If a username and password are provided,
          it will try a standard login flow first, then inspect the authenticated pages it can reach.
          Apps with SSO, MFA, CAPTCHAs, or highly custom login forms may still need manual selection.
        </div>
        <button
          className="btn btn-primary"
          onClick={handleDiscoverModules}
          disabled={discovering}
        >
          {discovering ? '⏳ Discovering Modules...' : '🔍 Discover Modules'}
        </button>

        <div className="discovery-log" ref={logRef}>
          {logLines.map((line, i) => (
            <div key={i} className="log-line">{line}</div>
          ))}
        </div>

        {modules.length > 0 && (
          <>
            <div style={{ fontSize: '.82rem', color: 'var(--text3)', marginTop: '14px' }}>
              Top-level modules group related pages. Toggle a whole module to include all of its submodules,
              or pick only the specific submodules you want the AI to test.
            </div>
            <div className="module-groups">
              {modules.map(moduleEntry => {
                const selectableKeys = moduleEntry.submodules?.length
                  ? moduleEntry.submodules.map(submodule => submodule.id)
                  : [moduleEntry.id];
                const selectedCount = selectableKeys.filter(key => selectedModules.includes(key)).length;
                const allSelected = selectedCount === selectableKeys.length;

                return (
                  <div key={moduleEntry.id} className="module-group-card">
                    <button
                      type="button"
                      className={`module-group-toggle${allSelected ? ' selected' : ''}`}
                      onClick={() => toggleModule(moduleEntry)}
                    >
                      <span>{moduleEntry.label}</span>
                      <span className="module-group-count">{selectedCount}/{selectableKeys.length}</span>
                    </button>

                    <div className="module-group-meta">
                      <span>{moduleEntry.routes.length} route{moduleEntry.routes.length === 1 ? '' : 's'}</span>
                      {moduleEntry.capabilities.length > 0 && (
                        <span>{moduleEntry.capabilities.join(' • ')}</span>
                      )}
                    </div>

                    {moduleEntry.submodules?.length > 0 ? (
                      <div className="module-subgrid">
                        {moduleEntry.submodules.map(submodule => (
                          <button
                            type="button"
                            key={submodule.id}
                            className={`module-subcard${selectedModules.includes(submodule.id) ? ' selected' : ''}`}
                            onClick={() => toggleSubmodule(submodule.id)}
                          >
                            <span className="module-subcard-label">{submodule.label}</span>
                            <span className="module-subcard-route">{submodule.routes[0] || 'No route captured'}</span>
                            {submodule.capabilities.length > 0 && (
                              <span className="module-subcard-meta">{submodule.capabilities.join(' • ')}</span>
                            )}
                          </button>
                        ))}
                      </div>
                    ) : (
                      <div className="module-subgrid">
                        <button
                          type="button"
                          className={`module-subcard${selectedModules.includes(moduleEntry.id) ? ' selected' : ''}`}
                          onClick={() => toggleSubmodule(moduleEntry.id)}
                        >
                          <span className="module-subcard-label">Overview</span>
                          <span className="module-subcard-route">{moduleEntry.routes[0] || 'No route captured'}</span>
                          {moduleEntry.capabilities.length > 0 && (
                            <span className="module-subcard-meta">{moduleEntry.capabilities.join(' • ')}</span>
                          )}
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </>
        )}
      </div>

      <div className="nav-buttons end">
        <button className="btn btn-primary" onClick={() => goStep(2)}>
          Next → Context
        </button>
      </div>
    </section>
  );
}
