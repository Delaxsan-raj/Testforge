'use client';

import { useState, useMemo } from 'react';
import { useAppContext } from '../context/AppContext';
import { sevColor } from '../utils/constants';
import { downloadExcel, downloadCSV } from '../utils/exportUtils';

export default function StepResults() {
  const { step, testCases, updateTestCase } = useAppContext();

  const [filterModule, setFilterModule] = useState('');
  const [filterPriority, setFilterPriority] = useState('');
  const [filterSeverity, setFilterSeverity] = useState('');
  const [filterType, setFilterType] = useState('');
  const [filterExecution, setFilterExecution] = useState('');

  // Unique modules for filter dropdown
  const moduleOptions = useMemo(() => {
    return [...new Set(testCases.map(t => t.module).filter(Boolean))];
  }, [testCases]);

  // Filtered test cases
  const filtered = useMemo(() => {
    return testCases.filter(t =>
      (!filterModule || t.module === filterModule) &&
      (!filterPriority || t.priority === filterPriority) &&
      (!filterSeverity || t.severity === filterSeverity) &&
      (!filterType || t.type === filterType) &&
      (!filterExecution || t.execution_mode === filterExecution)
    );
  }, [testCases, filterModule, filterPriority, filterSeverity, filterType, filterExecution]);

  // Summary stats
  const summary = useMemo(() => ({
    total: testCases.length,
    p1: testCases.filter(t => t.priority === 'P1').length,
    p2: testCases.filter(t => t.priority === 'P2').length,
    critical: testCases.filter(t => t.severity === 'Critical').length,
    high: testCases.filter(t => t.severity === 'High').length,
    auto: testCases.filter(t => t.execution_mode === 'Automation').length,
    manual: testCases.filter(t => t.execution_mode === 'Manual').length,
  }), [testCases]);

  const resetFilters = () => {
    setFilterModule('');
    setFilterPriority('');
    setFilterSeverity('');
    setFilterType('');
    setFilterExecution('');
  };

  const handleExcel = () => {
    const appUrl = document.getElementById('appUrl')?.value || '';
    downloadExcel(testCases, appUrl);
  };

  return (
    <section className={`panel${step === 4 ? ' active' : ''}`}>
      {/* Summary Bar */}
      {testCases.length > 0 && (
        <div className="summary-bar">
          <div className="summary-chip"><span className="num">{summary.total}</span> Total</div>
          <div className="summary-chip" style={{ color: 'var(--red)' }}><span className="num">{summary.p1}</span> P1</div>
          <div className="summary-chip" style={{ color: 'var(--amber)' }}><span className="num">{summary.p2}</span> P2</div>
          <div className="summary-chip" style={{ color: '#fca5a5' }}><span className="num">{summary.critical}</span> Critical</div>
          <div className="summary-chip" style={{ color: '#fdba74' }}><span className="num">{summary.high}</span> High</div>
          <div className="summary-chip" style={{ color: '#a78bfa' }}><span className="num">{summary.auto}</span> Automate</div>
          <div className="summary-chip" style={{ color: '#fcd34d' }}><span className="num">{summary.manual}</span> Manual</div>
        </div>
      )}

      {/* Filter Bar */}
      <div className="filter-bar">
        <select value={filterModule} onChange={e => setFilterModule(e.target.value)}>
          <option value="">All Modules</option>
          {moduleOptions.map(m => <option key={m}>{m}</option>)}
        </select>
        <select value={filterPriority} onChange={e => setFilterPriority(e.target.value)}>
          <option value="">All Priorities</option>
          <option>P1</option>
          <option>P2</option>
        </select>
        <select value={filterSeverity} onChange={e => setFilterSeverity(e.target.value)}>
          <option value="">All Severities</option>
          <option>Critical</option>
          <option>High</option>
          <option>Medium</option>
          <option>Low</option>
        </select>
        <select value={filterType} onChange={e => setFilterType(e.target.value)}>
          <option value="">All Types</option>
          <option>Positive</option>
          <option>Negative</option>
          <option>Edge Case</option>
          <option>API</option>
          <option>UI</option>
        </select>
        <select value={filterExecution} onChange={e => setFilterExecution(e.target.value)}>
          <option value="">All Execution</option>
          <option>Automation</option>
          <option>Manual</option>
          <option>Both</option>
        </select>
        <button className="btn btn-secondary btn-sm" onClick={resetFilters}>↺ Reset</button>
      </div>

      {/* Results Table */}
      <div className="table-wrap">
        <table className="results-table">
          <thead>
            <tr>
              <th>ID</th><th>Test Category</th><th>Module</th><th>Title</th><th>Type</th>
              <th>Priority</th><th>Severity</th><th>Exec Mode</th>
              <th>Preconditions</th><th>Steps</th>
              <th>Expected Result</th>
            </tr>
          </thead>
          <tbody>
            {filtered.length === 0 ? (
              <tr>
                <td colSpan={11} style={{ textAlign: 'center', color: 'var(--text3)', padding: '40px' }}>
                  {testCases.length === 0
                    ? '🚀 Generate test cases in Step 3 to see results here'
                    : 'No test cases match the current filters'}
                </td>
              </tr>
            ) : (
              filtered.map(tc => {
                const realIdx = testCases.indexOf(tc);
                return (
                  <tr key={tc.id}>
                    <td style={{ fontFamily: 'var(--font-mono)', color: 'var(--text3)', whiteSpace: 'nowrap' }}>{tc.id}</td>
                    <td>
                      {(() => {
                        const category = tc.test_category || (
                          tc.execution_mode === 'Automation' ? 'Automation Test Case'
                          : tc.execution_mode === 'Both' ? 'Automation + Manual'
                          : 'Manual Test Case'
                        );
                        const badgeClass = category.includes('Automation') && category.includes('Manual')
                          ? 'both'
                          : category.includes('Automation') ? 'automation' : 'manual';
                        const icon = badgeClass === 'automation' ? '🤖' : badgeClass === 'both' ? '🔄' : '✋';
                        return (
                          <span className={`exec-badge exec-badge--${badgeClass}`}>
                            {icon} {category}
                          </span>
                        );
                      })()}
                    </td>
                    <td style={{ fontSize: '.78rem' }}>{tc.module || ''}</td>
                    <td
                      contentEditable
                      suppressContentEditableWarning
                      onBlur={e => updateTestCase(realIdx, 'title', e.currentTarget.innerText)}
                    >{tc.title || ''}</td>
                    <td style={{ fontSize: '.78rem' }}>{tc.type || ''}</td>
                    <td>
                      <select
                        value={tc.priority}
                        style={{ color: sevColor(tc.priority) }}
                        onChange={e => updateTestCase(realIdx, 'priority', e.target.value)}
                      >
                        <option value="P1">P1</option>
                        <option value="P2">P2</option>
                      </select>
                    </td>
                    <td>
                      <select
                        value={tc.severity}
                        style={{ color: sevColor(tc.severity) }}
                        onChange={e => updateTestCase(realIdx, 'severity', e.target.value)}
                      >
                        <option value="Critical">Critical</option>
                        <option value="High">High</option>
                        <option value="Medium">Medium</option>
                        <option value="Low">Low</option>
                      </select>
                    </td>
                    <td>
                      <select
                        value={tc.execution_mode}
                        style={{ color: sevColor(tc.execution_mode) }}
                        onChange={e => updateTestCase(realIdx, 'execution_mode', e.target.value)}
                      >
                        <option value="Automation">Automation</option>
                        <option value="Manual">Manual</option>
                        <option value="Both">Both</option>
                      </select>
                    </td>
                    <td
                      contentEditable
                      suppressContentEditableWarning
                      onBlur={e => updateTestCase(realIdx, 'preconditions', e.currentTarget.innerText)}
                      style={{ fontSize: '.78rem' }}
                    >{tc.preconditions || ''}</td>
                    <td
                      contentEditable
                      suppressContentEditableWarning
                      onBlur={e => updateTestCase(realIdx, 'steps', e.currentTarget.innerText)}
                      style={{ fontSize: '.78rem' }}
                    >{tc.steps || ''}</td>
                    <td
                      contentEditable
                      suppressContentEditableWarning
                      onBlur={e => updateTestCase(realIdx, 'expected_result', e.currentTarget.innerText)}
                      style={{ fontSize: '.78rem' }}
                    >{tc.expected_result || ''}</td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {/* Download Bar */}
      {testCases.length > 0 && (
        <div className="download-bar">
          <button className="btn btn-primary" onClick={handleExcel}>📥 Download Excel</button>
          <button className="btn btn-secondary" onClick={() => downloadCSV(testCases)}>📄 Download CSV</button>
        </div>
      )}
    </section>
  );
}
