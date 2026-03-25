/**
 * Color mappings for severity, priority, and execution mode values
 */
const COLOR_MAP = {
  Critical: '#fca5a5',
  High: '#fdba74',
  Medium: '#fcd34d',
  Low: '#86efac',
  P1: '#fca5a5',
  P2: '#fcd34d',
  Automation: '#a78bfa',
  Manual: '#fcd34d',
  Both: '#38bdf8',
};

export function sevColor(value) {
  return COLOR_MAP[value] || 'var(--text)';
}

/**
 * Default module list for simulated discovery
 */
export const DEFAULT_MODULES = [
  'Authentication (Login / Register / Forgot Password)',
  'Dashboard / Home',
  'User Profile & Settings',
  'Navigation & Menu',
  'Forms & Input Validation',
  'Search & Filters',
  'Data Tables & Listings',
  'CRUD Operations',
  'API Endpoints',
  'Error Handling & 404 Pages',
  'Notifications & Alerts',
  'File Upload / Download',
  'Responsive Layout (Mobile/Tablet)',
  'Permissions & Role Access',
  'Checkout / Payment Flow',
  'Reports & Analytics',
];

/**
 * Discovery log messages (simulated crawl)
 */
export function getDiscoveryLines(hostname) {
  return [
    `→ Connecting to ${hostname}...`,
    '→ Scanning page structure...',
    '→ Analyzing navigation elements...',
    '→ Detecting form patterns...',
    '→ Identifying API endpoints...',
    '→ Mapping CRUD operations...',
    '→ Checking authentication flows...',
    '→ Scanning for file handlers...',
    '→ Discovery complete ✓',
  ];
}
