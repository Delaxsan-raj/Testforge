/**
 * Export utilities for Excel and CSV download
 */
import * as XLSX from 'xlsx';

export function downloadExcel(testCases, appUrl) {
  if (!testCases.length) { alert('No test cases to export.'); return; }

  const headers = ['ID', 'Module', 'Title', 'Type', 'Priority', 'Severity',
    'Execution Mode', 'Preconditions', 'Steps',
    'Expected Result', 'Status', 'Notes'];

  const rows = testCases.map(tc => [
    tc.id, tc.module, tc.title, tc.type, tc.priority, tc.severity,
    tc.execution_mode, tc.preconditions,
    tc.steps, tc.expected_result, '', ''
  ]);

  const ws = XLSX.utils.aoa_to_sheet([headers, ...rows]);
  ws['!cols'] = headers.map((_, i) => ({ wch: i < 3 ? 20 : i < 8 ? 16 : 35 }));

  const tc = testCases;
  const summaryData = [
    ['QA TestForge — Test Case Summary'], [''],
    ['Total Test Cases', tc.length],
    ['P1 (Must Pass)', tc.filter(t => t.priority === 'P1').length],
    ['P2 (Regression)', tc.filter(t => t.priority === 'P2').length], [''],
    ['Critical', tc.filter(t => t.severity === 'Critical').length],
    ['High', tc.filter(t => t.severity === 'High').length],
    ['Medium', tc.filter(t => t.severity === 'Medium').length],
    ['Low', tc.filter(t => t.severity === 'Low').length], [''],
    ['Automation', tc.filter(t => t.execution_mode === 'Automation').length],
    ['Manual', tc.filter(t => t.execution_mode === 'Manual').length],
    ['Both', tc.filter(t => t.execution_mode === 'Both').length], [''],
    ['Application URL', appUrl || ''],
    ['Generated', new Date().toISOString()],
  ];
  const ws2 = XLSX.utils.aoa_to_sheet(summaryData);
  ws2['!cols'] = [{ wch: 25 }, { wch: 20 }];

  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Test Cases');
  XLSX.utils.book_append_sheet(wb, ws2, 'Summary');

  const today = new Date().toISOString().slice(0, 10);
  XLSX.writeFile(wb, `QA_TestCases_${today}.xlsx`);
}

export function downloadCSV(testCases) {
  if (!testCases.length) { alert('No test cases to export.'); return; }

  const headers = ['ID', 'Module', 'Title', 'Type', 'Priority', 'Severity',
    'Execution Mode', 'Preconditions', 'Steps',
    'Expected Result'];

  const esc = v => `"${String(v || '').replace(/"/g, '""')}"`;

  const rows = testCases.map(tc =>
    [tc.id, tc.module, tc.title, tc.type, tc.priority, tc.severity,
      tc.execution_mode, tc.preconditions,
      tc.steps, tc.expected_result].map(esc).join(',')
  );

  const csv = [headers.map(esc).join(','), ...rows].join('\n');
  const blob = new Blob([csv], { type: 'text/csv' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  const today = new Date().toISOString().slice(0, 10);
  a.download = `QA_TestCases_${today}.csv`;
  a.click();
}
