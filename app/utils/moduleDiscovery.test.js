import { describe, expect, test } from 'vitest';
import {
  buildDiscoveryTree,
  collectSelectableKeys,
  flattenSelectedDiscovery,
  normalizeSameOriginUrl,
} from './moduleDiscovery.js';

describe('module discovery utils', () => {
  test('keeps only same-origin HTML routes', () => {
    expect(normalizeSameOriginUrl('/reports?tab=monthly#chart', 'https://example.com'))
      .toBe('https://example.com/reports');
    expect(normalizeSameOriginUrl('https://other.com/reports', 'https://example.com'))
      .toBeNull();
    expect(normalizeSameOriginUrl('https://example.com/file.pdf', 'https://example.com'))
      .toBeNull();
  });

  test('builds a hierarchical discovery tree', () => {
    const modules = buildDiscoveryTree([
      {
        pathname: '/users',
        title: 'Users',
        headings: ['User management'],
        linkTexts: ['Roles', 'Invitations'],
        formsCount: 1,
        hasPasswordField: false,
        hasSearch: true,
        hasTable: true,
        hasFileUpload: false,
      },
      {
        pathname: '/users/roles',
        title: 'Roles',
        headings: ['Roles'],
        linkTexts: ['Add role'],
        formsCount: 1,
        hasPasswordField: false,
        hasSearch: false,
        hasTable: true,
        hasFileUpload: false,
      },
      {
        pathname: '/users/invitations',
        title: 'Invitations',
        headings: ['Pending invitations'],
        linkTexts: ['Invite user'],
        formsCount: 1,
        hasPasswordField: false,
        hasSearch: false,
        hasTable: true,
        hasFileUpload: false,
      },
      {
        pathname: '/billing/invoices',
        title: 'Invoices',
        headings: ['Invoices'],
        linkTexts: ['Download invoice'],
        formsCount: 0,
        hasPasswordField: false,
        hasSearch: false,
        hasTable: true,
        hasFileUpload: true,
      },
    ]);

    expect(modules).toHaveLength(2);
    expect(modules[0].label).toBe('Users');
    expect(modules[0].submodules.map(item => item.label)).toEqual(['Roles', 'Invitations']);
    expect(modules[1].label).toBe('Billing');
    expect(modules[1].submodules.map(item => item.label)).toEqual(['Invoices']);
  });

  test('collects selectable keys from submodules first', () => {
    const modules = buildDiscoveryTree([
      {
        pathname: '/users/roles',
        title: 'Roles',
        headings: ['Roles'],
        linkTexts: [],
        formsCount: 0,
        hasPasswordField: false,
        hasSearch: false,
        hasTable: true,
        hasFileUpload: false,
      },
      {
        pathname: '/reports',
        title: 'Reports',
        headings: ['Reports'],
        linkTexts: [],
        formsCount: 0,
        hasPasswordField: false,
        hasSearch: false,
        hasTable: true,
        hasFileUpload: false,
      },
    ]);

    expect(collectSelectableKeys(modules)).toEqual([
      modules[0].submodules[0].id,
      modules[1].id,
    ]);
  });

  test('flattens selected hierarchy into prompt-friendly items', () => {
    const modules = buildDiscoveryTree([
      {
        pathname: '/users/roles',
        title: 'Roles',
        headings: ['Roles'],
        linkTexts: [],
        formsCount: 1,
        hasPasswordField: false,
        hasSearch: false,
        hasTable: true,
        hasFileUpload: false,
      },
    ]);

    const selected = flattenSelectedDiscovery(modules, [modules[0].submodules[0].id]);

    expect(selected).toHaveLength(1);
    expect(selected[0].label).toBe('Users > Roles');
    expect(selected[0].capabilities).toContain('data table');
    expect(selected[0].routes).toEqual(['/users/roles']);
  });

  test('creates submodules from sidebar navigation groups even without nested route segments', () => {
    const modules = buildDiscoveryTree([
      {
        pathname: '/users',
        title: 'Users',
        headings: ['Users'],
        navGroups: [
          {
            parent: 'Users',
            items: [
              { label: 'Roles', href: 'https://example.com/users/roles' },
              { label: 'Permissions', href: 'https://example.com/users/permissions' },
              { label: 'Invitations', href: '' },
            ],
          },
        ],
        linkTexts: ['Roles', 'Permissions'],
        formsCount: 1,
        hasPasswordField: false,
        hasSearch: true,
        hasTable: true,
        hasFileUpload: false,
      },
    ]);

    expect(modules).toHaveLength(1);
    expect(modules[0].label).toBe('Users');
    expect(modules[0].submodules.map(item => item.label)).toEqual(['Roles', 'Permissions', 'Invitations']);
    expect(modules[0].submodules[0].routes).toEqual(['/users/roles']);
    expect(modules[0].capabilities).toContain('sidebar navigation');
  });

  test('creates submodules from content cards inside a module landing page', () => {
    const modules = buildDiscoveryTree([
      {
        pathname: '/users',
        title: 'Users',
        pageHeading: 'Users',
        headings: ['Users'],
        navGroups: [],
        contentCards: [
          { label: 'Roles', description: 'Manage your roles', href: 'https://example.com/users/roles' },
          { label: 'Members', description: 'Manage the system members', href: 'https://example.com/users/members' },
          { label: 'Admin Users', description: 'Manage your admin users', href: 'https://example.com/users/admin-users' },
          { label: 'Institutions', description: 'Manage your institutions', href: 'https://example.com/users/institutions' },
        ],
        linkTexts: ['Roles', 'Members', 'Admin Users', 'Institutions'],
        formsCount: 0,
        hasPasswordField: false,
        hasSearch: false,
        hasTable: false,
        hasFileUpload: false,
      },
    ]);

    expect(modules).toHaveLength(1);
    expect(modules[0].label).toBe('Users');
    expect(modules[0].submodules.map(item => item.label)).toEqual([
      'Roles',
      'Members',
      'Admin Users',
      'Institutions',
    ]);
    expect(modules[0].submodules[0].routes).toEqual(['/users/roles']);
    expect(modules[0].capabilities).toContain('content navigation');
  });
});
