'use client';

import { useRef } from 'react';
import { useAppContext } from '../context/AppContext';

export default function StepContext() {
  const { step, goStep, screenshots, setScreenshots, figmaImages, setFigmaImages } = useAppContext();
  const screenshotRef = useRef(null);
  const figmaRef = useRef(null);

  const handleFiles = (files, target, setter) => {
    Array.from(files).forEach(file => {
      const reader = new FileReader();
      reader.onload = e => {
        setter(prev => [...prev, { name: file.name, data: e.target.result }]);
      };
      reader.readAsDataURL(file);
    });
  };

  const handleDrop = (e, target, setter) => {
    e.preventDefault();
    e.currentTarget.classList.remove('dragover');
    handleFiles(e.dataTransfer.files, target, setter);
  };

  const handleDragOver = (e) => {
    e.preventDefault();
    e.currentTarget.classList.add('dragover');
  };

  const handleDragLeave = (e) => {
    e.currentTarget.classList.remove('dragover');
  };

  return (
    <section className={`panel${step === 2 ? ' active' : ''}`}>
      {/* Screenshots Card */}
      <div className="card">
        <div className="card-title"><span className="icon">📸</span> Screenshots</div>
        <div
          className="upload-zone"
          onClick={() => screenshotRef.current?.click()}
          onDragOver={handleDragOver}
          onDragLeave={handleDragLeave}
          onDrop={(e) => handleDrop(e, 'screenshots', setScreenshots)}
        >
          <div className="zone-icon">⬆</div>
          <div>Drop screenshots here or click to upload</div>
        </div>
        <input
          type="file"
          ref={screenshotRef}
          hidden
          multiple
          accept="image/*"
          onChange={(e) => handleFiles(e.target.files, 'screenshots', setScreenshots)}
        />
        <div className="previews">
          {screenshots.map((s, i) => (
            <img key={i} src={s.data} alt={s.name} className="preview-thumb" />
          ))}
        </div>
      </div>

      {/* Figma Card */}
      <div className="card">
        <div className="card-title"><span className="icon">🎨</span> Figma Designs</div>
        <div className="form-row">
          <div className="form-group">
            <label>Figma URL (optional)</label>
            <input type="url" id="figmaUrl" placeholder="https://figma.com/file/..." />
          </div>
          <div className="form-group">
            <label>Figma Token (optional)</label>
            <input type="password" id="figmaToken" placeholder="figd_..." />
          </div>
        </div>
        <div
          className="upload-zone"
          onClick={() => figmaRef.current?.click()}
          onDragOver={handleDragOver}
          onDragLeave={handleDragLeave}
          onDrop={(e) => handleDrop(e, 'figmaImages', setFigmaImages)}
        >
          <div className="zone-icon">⬆</div>
          <div>Drop exported Figma frames here</div>
        </div>
        <input
          type="file"
          ref={figmaRef}
          hidden
          multiple
          accept="image/*"
          onChange={(e) => handleFiles(e.target.files, 'figmaImages', setFigmaImages)}
        />
        <div className="previews">
          {figmaImages.map((s, i) => (
            <img key={i} src={s.data} alt={s.name} className="preview-thumb" />
          ))}
        </div>
      </div>

      {/* Additional Context Card */}
      <div className="card">
        <div className="card-title"><span className="icon">📝</span> Additional Context</div>
        <div className="form-group">
          <label>Manual Description</label>
          <textarea id="manualDesc" placeholder="Describe any specific flows, edge cases, or business rules to test..." />
        </div>
        <div className="form-group">
          <label>User Stories / Acceptance Criteria</label>
          <textarea id="userStories" placeholder="Paste user stories, acceptance criteria, expected behaviors, or business rules here..." />
        </div>
        <div className="form-group">
          <label>Tech Stack</label>
          <input type="text" id="techStack" placeholder="e.g. React, Node.js, PostgreSQL" />
        </div>
      </div>

      <div className="nav-buttons">
        <button className="btn btn-secondary" onClick={() => goStep(1)}>← Configure</button>
        <button className="btn btn-primary" onClick={() => goStep(3)}>Next → Generate</button>
      </div>
    </section>
  );
}
