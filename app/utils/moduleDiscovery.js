const NOISY_SEGMENTS = new Set([
  '',
  'app',
  'apps',
  'en',
  'us',
  'v1',
  'v2',
  'new',
  'edit',
  'view',
  'create',
  'index',
]);

const TOP_LEVEL_OVERRIDES = {
  login: 'Authentication',
  signin: 'Authentication',
  'sign-in': 'Authentication',
  register: 'Authentication',
  signup: 'Authentication',
  'sign-up': 'Authentication',
  auth: 'Authentication',
  forgot: 'Authentication',
  password: 'Authentication',
  dashboard: 'Dashboard',
  home: 'Dashboard',
  overview: 'Dashboard',
  settings: 'Settings',
  profile: 'Profile',
};

function titleCase(value) {
  return value
    .split(/[-_]/g)
    .filter(Boolean)
    .map(part => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ');
}

function slugify(value) {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '');
}

function isDynamicSegment(segment) {
  return /^[0-9]+$/.test(segment) || /^[a-f0-9-]{8,}$/i.test(segment);
}

function cleanSegments(pathname = '/') {
  return pathname
    .split('/')
    .filter(Boolean)
    .map(segment => decodeURIComponent(segment).trim())
    .filter(segment => segment && !NOISY_SEGMENTS.has(segment.toLowerCase()) && !isDynamicSegment(segment));
}

function humanizeSegment(segment) {
  const normalized = segment.toLowerCase();
  return TOP_LEVEL_OVERRIDES[normalized] || titleCase(segment);
}

function deriveCapabilities(page) {
  const capabilities = [];

  if (page.hasTable) capabilities.push('data table');
  if (page.hasSearch) capabilities.push('search and filters');
  if (page.formsCount > 0) capabilities.push('form workflows');
  if (page.hasFileUpload) capabilities.push('file upload');
  if (page.hasPasswordField) capabilities.push('authentication');

  const text = [page.title, ...(page.headings || []), ...(page.linkTexts || [])].join(' ').toLowerCase();
  if (text.includes('role') || text.includes('permission')) capabilities.push('role-based access');
  if (text.includes('report') || text.includes('analytics')) capabilities.push('reporting');
  if (text.includes('billing') || text.includes('invoice') || text.includes('payment')) capabilities.push('billing');

  return [...new Set(capabilities)];
}

function deriveLabels(page) {
  const segments = cleanSegments(page.pathname);
  if (!segments.length) {
    return {
      moduleLabel: 'Dashboard',
      submoduleLabel: '',
    };
  }

  const [top, ...rest] = segments;
  const moduleLabel = humanizeSegment(top);
  const submoduleLabel = rest.length ? rest.map(humanizeSegment).join(' / ') : '';

  return { moduleLabel, submoduleLabel };
}

function summarizePage(page) {
  return {
    pathname: page.pathname,
    title: page.title || '',
    pageHeading: page.pageHeading || '',
    headings: (page.headings || []).slice(0, 3),
    capabilities: deriveCapabilities(page),
  };
}

export function buildDiscoveryTree(pages = []) {
  const modules = [];
  const moduleMap = new Map();

  const ensureModule = (label) => {
    const key = slugify(label);
    if (moduleMap.has(key)) return moduleMap.get(key);

    const entry = {
      id: `module:${key}`,
      label,
      routes: [],
      capabilities: [],
      pages: [],
      submodules: [],
      _submoduleMap: new Map(),
    };

    moduleMap.set(key, entry);
    modules.push(entry);
    return entry;
  };

  const ensureSubmodule = (moduleEntry, label) => {
    const subKey = slugify(label);
    let submoduleEntry = moduleEntry._submoduleMap.get(subKey);

    if (!submoduleEntry) {
      submoduleEntry = {
        id: `${moduleEntry.id}:sub:${subKey}`,
        label,
        routes: [],
        capabilities: [],
        pages: [],
      };
      moduleEntry._submoduleMap.set(subKey, submoduleEntry);
      moduleEntry.submodules.push(submoduleEntry);
    }

    return submoduleEntry;
  };

  for (const page of pages) {
    const { moduleLabel, submoduleLabel } = deriveLabels(page);
    const moduleEntry = ensureModule(moduleLabel);
    const pageSummary = summarizePage(page);

    if (!moduleEntry.routes.includes(page.pathname)) {
      moduleEntry.routes.push(page.pathname);
    }

    for (const capability of pageSummary.capabilities) {
      if (!moduleEntry.capabilities.includes(capability)) {
        moduleEntry.capabilities.push(capability);
      }
    }

    moduleEntry.pages.push(pageSummary);

    if (submoduleLabel) {
      const submoduleEntry = ensureSubmodule(moduleEntry, submoduleLabel);

      if (!submoduleEntry.routes.includes(page.pathname)) {
        submoduleEntry.routes.push(page.pathname);
      }

      for (const capability of pageSummary.capabilities) {
        if (!submoduleEntry.capabilities.includes(capability)) {
          submoduleEntry.capabilities.push(capability);
        }
      }

      submoduleEntry.pages.push(pageSummary);
    }

    const inferredParentLabel = page.pageHeading && page.pageHeading.length <= 50
      ? titleCase(page.pageHeading)
      : moduleLabel;
    const contentParent = ensureModule(inferredParentLabel);

    for (const card of page.contentCards || []) {
      const cardLabel = titleCase(card.label);
      if (!cardLabel || cardLabel === inferredParentLabel) continue;

      const submoduleEntry = ensureSubmodule(contentParent, cardLabel);
      const cardRoute = card.href
        ? (() => {
            try {
              return new URL(card.href).pathname || page.pathname;
            } catch {
              return page.pathname;
            }
          })()
        : page.pathname;

      if (cardRoute && !submoduleEntry.routes.includes(cardRoute)) {
        submoduleEntry.routes.push(cardRoute);
      }

      for (const capability of pageSummary.capabilities) {
        if (!submoduleEntry.capabilities.includes(capability)) {
          submoduleEntry.capabilities.push(capability);
        }
      }

      if (card.description) {
        if (!submoduleEntry.capabilities.includes(card.description.toLowerCase())) {
          submoduleEntry.capabilities.push(card.description.toLowerCase());
        }
      }

      if (!contentParent.capabilities.includes('content navigation')) {
        contentParent.capabilities.push('content navigation');
      }

      submoduleEntry.pages.push({
        ...pageSummary,
        title: card.label,
        headings: card.description ? [card.description] : pageSummary.headings,
      });
    }

    for (const group of page.navGroups || []) {
      const parentLabel = group.parent ? titleCase(group.parent) : '';
      if (!parentLabel) continue;

      const parentModule = ensureModule(parentLabel);

      for (const item of group.items || []) {
        const childLabel = item.label ? titleCase(item.label) : '';
        if (!childLabel || childLabel === parentLabel) continue;

        const submoduleEntry = ensureSubmodule(parentModule, childLabel);

        if (item.href) {
          try {
            const childPathname = new URL(item.href).pathname || '';
            if (childPathname && !submoduleEntry.routes.includes(childPathname)) {
              submoduleEntry.routes.push(childPathname);
            }
          } catch {
            // Ignore invalid links and keep the page evidence only.
          }
        }

        for (const capability of pageSummary.capabilities) {
          if (!submoduleEntry.capabilities.includes(capability)) {
            submoduleEntry.capabilities.push(capability);
          }
        }

        if (!parentModule.capabilities.includes('sidebar navigation')) {
          parentModule.capabilities.push('sidebar navigation');
        }

        submoduleEntry.pages.push(pageSummary);
      }
    }
  }

  return modules.map(({ _submoduleMap, ...moduleEntry }) => moduleEntry);
}

export function collectSelectableKeys(modules = []) {
  const keys = [];

  for (const moduleEntry of modules) {
    if (moduleEntry.submodules?.length) {
      moduleEntry.submodules.forEach(submodule => keys.push(submodule.id));
    } else {
      keys.push(moduleEntry.id);
    }
  }

  return keys;
}

export function flattenSelectedDiscovery(modules = [], selectedKeys = []) {
  const selectedSet = new Set(selectedKeys);
  const items = [];

  for (const moduleEntry of modules) {
    if (moduleEntry.submodules?.length) {
      for (const submodule of moduleEntry.submodules) {
        if (!selectedSet.has(submodule.id)) continue;

        items.push({
          key: submodule.id,
          moduleLabel: moduleEntry.label,
          submoduleLabel: submodule.label,
          label: `${moduleEntry.label} > ${submodule.label}`,
          routes: submodule.routes,
          capabilities: submodule.capabilities,
          pageTitles: submodule.pages.flatMap(page => [page.title, ...(page.headings || [])]).filter(Boolean).slice(0, 6),
        });
      }
      continue;
    }

    if (!selectedSet.has(moduleEntry.id)) continue;

    items.push({
      key: moduleEntry.id,
      moduleLabel: moduleEntry.label,
      submoduleLabel: '',
      label: moduleEntry.label,
      routes: moduleEntry.routes,
      capabilities: moduleEntry.capabilities,
      pageTitles: moduleEntry.pages.flatMap(page => [page.title, ...(page.headings || [])]).filter(Boolean).slice(0, 6),
    });
  }

  return items;
}

export function normalizeSameOriginUrl(href, origin) {
  if (!href) return null;

  try {
    const url = new URL(href, origin);

    if (url.origin !== origin) return null;
    if (!['http:', 'https:'].includes(url.protocol)) return null;
    if (/\.(pdf|png|jpe?g|gif|svg|webp|zip|csv|xlsx?)$/i.test(url.pathname)) return null;

    url.hash = '';
    url.search = '';

    const pathname = url.pathname.replace(/\/+$/, '') || '/';
    return `${url.origin}${pathname}`;
  } catch {
    return null;
  }
}
