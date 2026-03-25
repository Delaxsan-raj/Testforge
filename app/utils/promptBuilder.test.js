import { describe, test, expect } from 'vitest';
import { buildPrompt, parseAIResponse } from './promptBuilder.js';
import { callGemini } from './apiClient.js';

describe('Prompt Builder', () => {
  test('includes test_category field in instructions', () => {
    const mockInput = {
      url: '', env: '', user: '', pass: '', figmaUrl: '', desc: '', userStories: '', tech: '', framework: '', selectedModules: [], screenshots: [], figmaImages: [], types: []
    };
    const prompt = buildPrompt(mockInput);
    expect(prompt).toContain('test_category');
    expect(prompt).toMatch(/Automation Test Case/);
  });

  test('asks for full coverage instead of a fixed depth range', () => {
    const prompt = buildPrompt({
      url: '',
      env: '',
      user: '',
      pass: '',
      figmaUrl: '',
      desc: '',
      userStories: '',
      tech: '',
      framework: '',
      selectedModules: ['Auth'],
      screenshots: [],
      figmaImages: [],
      types: ['E2E/Functional'],
    });

    expect(prompt).toContain('Coverage Budget: cover all relevant test cases');
    expect(prompt).toContain('Respect the coverage budget');
  });

  test('includes discovered routes and submodule labels in the prompt', () => {
    const prompt = buildPrompt({
      url: '',
      env: '',
      user: '',
      pass: '',
      figmaUrl: '',
      desc: '',
      userStories: '',
      tech: '',
      framework: '',
      selectedModules: [
        {
          label: 'Users > Roles',
          routes: ['/users/roles'],
          capabilities: ['data table', 'form workflows'],
          pageTitles: ['Roles'],
        },
      ],
      screenshots: [],
      figmaImages: [],
      types: ['E2E/Functional'],
    });

    expect(prompt).toContain('Users > Roles');
    expect(prompt).toContain('/users/roles');
    expect(prompt).toContain('Observed UI: data table, form workflows');
  });

  test('supports context-only prompting when no modules are discovered', () => {
    const prompt = buildPrompt({
      url: '',
      env: '',
      user: '',
      pass: '',
      figmaUrl: '',
      desc: 'Focus on onboarding and approval flow',
      userStories: '',
      tech: '',
      framework: '',
      selectedModules: [],
      contextOnly: true,
      screenshots: [{ name: 'users-page.png' }],
      figmaImages: [],
      types: ['E2E/Functional'],
    });

    expect(prompt).toContain('No modules were discovered');
    expect(prompt).toContain('infer practical feature areas');
  });

  test('asks the model to assign priority and severity per case without defaults', () => {
    const prompt = buildPrompt({
      url: '',
      env: '',
      user: '',
      pass: '',
      figmaUrl: '',
      desc: '',
      userStories: '',
      tech: '',
      framework: '',
      selectedModules: ['Auth'],
      screenshots: [],
      figmaImages: [],
      types: ['E2E/Functional'],
    });

    expect(prompt).toContain('Assign priority per test case');
    expect(prompt).toContain('Do not reuse one default priority or severity');
    expect(prompt).not.toContain('Default Priority');
    expect(prompt).not.toContain('Default Severity');
  });

  test('includes user stories and screenshot grounding instructions', () => {
    const prompt = buildPrompt({
      url: '',
      env: '',
      user: '',
      pass: '',
      figmaUrl: '',
      desc: 'Admin can manage users',
      userStories: 'As an admin, I can invite members and assign roles.',
      tech: '',
      framework: '',
      selectedModules: [],
      contextOnly: true,
      screenshots: [{ name: 'users-overview.png' }],
      figmaImages: [],
      types: ['E2E/Functional'],
    });

    expect(prompt).toContain('[USER STORIES / ACCEPTANCE CRITERIA]');
    expect(prompt).toContain('As an admin, I can invite members and assign roles.');
    expect(prompt).toContain('Use the actual uploaded screenshots');
    expect(prompt).toContain('ground the test cases in those actual inputs');
  });

  test('supports cheapest mode prompt budgeting', () => {
    const prompt = buildPrompt({
      url: '',
      env: '',
      user: '',
      pass: '',
      figmaUrl: '',
      desc: '',
      userStories: '',
      tech: '',
      framework: '',
      coverageMode: 'cheapest',
      caseBudget: '3-5 total per selected area',
      selectedModules: ['Auth'],
      screenshots: [],
      figmaImages: [],
      types: ['E2E/Functional'],
    });

    expect(prompt).toContain('Cost Mode: cheapest');
    expect(prompt).toContain('Coverage Budget: 3-5 total per selected area');
    expect(prompt).toContain('Prioritize highest-risk, highest-value scenarios first');
  });
});

describe('API Client mock', () => {
  test('DEBUG key returns mock test cases with test_category', async () => {
    const result = await callGemini('DEBUG', 'dummy');
    const parsed = JSON.parse(result);
    expect(Array.isArray(parsed)).toBe(true);
    expect(parsed[0]).toHaveProperty('test_category');
    expect(parsed[0].test_category).toMatch(/Automation Test Case|Manual Test Case/);
  });
});

describe('AI response parsing', () => {
  test('extracts test cases from an object payload', () => {
    const parsed = parseAIResponse(JSON.stringify({
      test_cases: [
        {
          id: 'x',
          module: 'Auth',
          test_category: 'Automation Test Case',
          title: 'Login works',
          type: 'Positive',
          priority: 'P1',
          severity: 'Critical',
          execution_mode: 'Automation',
          preconditions: 'User is on login page',
          steps: '1. Enter credentials 2. Submit',
          expected_result: 'Dashboard is shown',
        },
      ],
    }));

    expect(parsed).toHaveLength(1);
    expect(parsed[0].id).toBe('TC-001');
  });

  test('extracts JSON when the model adds extra text around it', () => {
    const parsed = parseAIResponse(`Here is the data:\n${JSON.stringify({
      test_cases: [
        {
          id: 'x',
          module: 'Billing',
          test_category: 'Manual Test Case',
          title: 'Invoice layout looks correct',
          type: 'UI',
          priority: 'P2',
          severity: 'Medium',
          execution_mode: 'Manual',
          preconditions: 'Invoice page is open',
          steps: '1. Open invoice 2. Review layout',
          expected_result: 'Layout matches expectations',
        },
      ],
    })}\nThanks.`);

    expect(parsed).toHaveLength(1);
    expect(parsed[0].module).toBe('Billing');
  });

  test('surfaces a helpful truncation error for incomplete JSON', () => {
    expect(() => parseAIResponse('{"test_cases":[{"id":"TC-001"'))
      .toThrow(/cut off before the JSON finished/);
  });
});
