/**
 * Builds the AI prompt from all user inputs
 */
export function buildPrompt({
  url, env, user, pass, figmaUrl, desc, tech, framework,
  coverageMode = 'balanced', caseBudget = 'cover all relevant test cases',
  userStories, selectedModules, contextOnly = false, screenshots, figmaImages,
  types
}) {
  let prompt = `You are a senior QA automation engineer with 10+ years of experience in testing web applications.\n\n`;
  prompt += `[APPLICATION DETAILS]\n- URL: ${url || 'Not provided'}\n- Environment: ${env}\n`;
  if (user) prompt += `- Username context: ${user}\n`;
  if (pass) prompt += `- Password context: (provided)\n`;
  if (tech) prompt += `- Tech Stack: ${tech}\n`;
  if (framework) prompt += `- Target Framework: ${framework}\n`;
  if (figmaUrl) prompt += `- Figma Design: ${figmaUrl}\n`;
  if (desc) prompt += `- Additional Context: ${desc}\n`;
  if (userStories) prompt += `- User Stories / Acceptance Criteria: provided\n`;

  prompt += `\n[DISCOVERED MODULES TO TEST]\n`;
  if (contextOnly || !selectedModules.length) {
    prompt += `No modules were discovered. Infer the testable areas from screenshots, Figma, URL, manual context, and user stories.\n`;
  } else {
    selectedModules.forEach((item, i) => {
      if (typeof item === 'string') {
        prompt += `${i + 1}. ${item}\n`;
        return;
      }

      prompt += `${i + 1}. ${item.label}\n`;
      if (item.routes?.length) {
        prompt += `   Routes: ${item.routes.join(', ')}\n`;
      }
      if (item.capabilities?.length) {
        prompt += `   Observed UI: ${item.capabilities.join(', ')}\n`;
      }
      if (item.pageTitles?.length) {
        prompt += `   Page cues: ${item.pageTitles.join(' | ')}\n`;
      }
    });
  }

  prompt += `\n[TEST CONFIGURATION]\n- Types: ${types.join(', ')}\n- Cost Mode: ${coverageMode}\n- Coverage Budget: ${caseBudget}\n`;

  if (screenshots.length) {
    prompt += `\n[SCREENSHOTS PROVIDED]\n`;
    screenshots.forEach(s => (prompt += `- ${s.name}\n`));
    prompt += `Use the actual uploaded screenshots to infer UI elements, visible actions, flows, validations, and edge cases.\n`;
  }
  if (figmaImages.length) {
    prompt += `\n[FIGMA FRAMES PROVIDED]\n`;
    figmaImages.forEach(s => (prompt += `- ${s.name}\n`));
    prompt += `Use the actual uploaded Figma frames to identify UI components and expected visual behavior.\n`;
  }
  if (userStories) {
    prompt += `\n[USER STORIES / ACCEPTANCE CRITERIA]\n${userStories}\n`;
  }

 prompt += `\n[INSTRUCTIONS]
1. Generate comprehensive test cases covering ALL selected modules.
1a. Respect the coverage budget and do not exceed it.
1b. Use the discovered module hierarchy and page cues. If an item is "Users > Roles", generate test cases specifically for that submodule instead of generic "Users" scenarios.
1c. If no modules were discovered, infer practical feature areas from the provided screenshots, Figma, URL, manual context, and user stories before writing test cases.
2. For each module include: positive flows, negative flows, edge cases, boundary values where applicable.
2a. When screenshots, user stories, or manual descriptions are provided, ground the test cases in those actual inputs instead of generic placeholder scenarios.
2b. Prioritize highest-risk, highest-value scenarios first when the budget is limited.
3. For API test types: include endpoint validation, status codes, payload validation, auth token handling.
4. For UI test types: include layout consistency, responsive behavior, visual regressions, accessibility basics.
5. Assign priority per test case based on business impact and release risk. Use P1 for must-pass critical user journeys and P2 for broader regression coverage.
6. Assign severity per test case based on consequence of failure. Use Critical = crash/data loss/security blocker, High = major feature blocked, Medium = workaround exists, Low = minor/cosmetic impact.
7. Do not reuse one default priority or severity for every case. Distribute priority and severity realistically across the generated suite.
8. CRITICAL — TEST CASE CLASSIFICATION: Every single test case MUST be classified as either an "Automation" test case or a "Manual" test case (or "Both" if applicable).
   Set the "test_category" field to clearly label the test case:
   - "Automation Test Case" — for test cases that should be automated. These include: repetitive regression tests, data-driven tests, API endpoint tests, login/authentication flows, CRUD operations, high-frequency smoke tests, and any test that runs in CI/CD pipelines.
   - "Manual Test Case" — for test cases that require human judgment. These include: exploratory testing, UX/usability evaluation, visual design review, one-time setup verification, complex business logic requiring human decision, accessibility audits needing human verification.
   - "Automation + Manual" — for test cases that benefit from both automated execution AND manual verification/sign-off.
9. The "execution_mode" field must match the test_category: "Automation" for automation test cases, "Manual" for manual test cases, "Both" for combined.
10. Keep the "module" field aligned with the discovered selection. For submodule-specific cases, use the full label like "Users > Roles".

[OUTPUT FORMAT]
RETURN ONLY valid JSON. No markdown, no backticks, no explanation.
Return a single object with this shape:
{
  "test_cases": [
    {
      "id": "TC-001",
      "module": "Module Name",
      "test_category": "Automation Test Case|Manual Test Case|Automation + Manual",
      "title": "Short descriptive test case title",
      "type": "Positive|Negative|Edge Case|API|UI",
      "priority": "P1|P2",
      "severity": "Critical|High|Medium|Low",
      "execution_mode": "Automation|Manual|Both",
      "preconditions": "What must be true before test runs",
      "steps": "1. Step one 2. Step two 3. Step three",
      "expected_result": "What should happen"
    }
  ]
}`;

  return prompt;
}

/**
 * Resilient JSON parser for AI responses
 */
export function parseAIResponse(raw) {
  let parsed;
  const clean = raw.replace(/```json|```/g, '').trim();

  const extractJsonBlock = (text) => {
    const start = text.search(/[\[{]/);
    if (start === -1) return null;

    let depth = 0;
    let inString = false;
    let escaping = false;
    let opener = null;
    let closer = null;

    for (let i = start; i < text.length; i += 1) {
      const char = text[i];

      if (inString) {
        if (escaping) {
          escaping = false;
          continue;
        }
        if (char === '\\') {
          escaping = true;
          continue;
        }
        if (char === '"') {
          inString = false;
        }
        continue;
      }

      if (char === '"') {
        inString = true;
        continue;
      }

      if (depth === 0 && (char === '{' || char === '[')) {
        opener = char;
        closer = char === '{' ? '}' : ']';
      }

      if (char === opener) {
        depth += 1;
      } else if (char === closer) {
        depth -= 1;
        if (depth === 0) {
          return text.slice(start, i + 1);
        }
      }
    }

    return null;
  };

  try {
    parsed = JSON.parse(clean);
  } catch {
    const extracted = extractJsonBlock(clean);
    if (!extracted) {
      const prefix = clean.slice(0, 160);
      const looksTruncated = clean.startsWith('{') || clean.startsWith('[');
      if (looksTruncated) {
        throw new Error(`AI response was cut off before the JSON finished. Try fewer modules. Response started with: ${prefix}`);
      }
      throw new Error(`Could not parse AI response as JSON. Response started with: ${prefix}`);
    }
    parsed = JSON.parse(extracted);
  }

  if (!Array.isArray(parsed)) {
    parsed = parsed.test_cases || Object.values(parsed)[0] || [];
  }

  if (!Array.isArray(parsed)) {
    throw new Error('AI response JSON did not contain a test case array.');
  }

  // Normalize IDs
  parsed.forEach((tc, i) => {
    tc.id = `TC-${String(i + 1).padStart(3, '0')}`;
  });
  return parsed;
}
