/**
 * API integration for Gemini and ChatGPT
 */

const GEMINI_MODEL = 'gemini-2.5-flash-lite';
const TEST_CASE_KEYS = [
  'id',
  'module',
  'test_category',
  'title',
  'type',
  'priority',
  'severity',
  'execution_mode',
  'preconditions',
  'steps',
  'expected_result',
];
const GEMINI_RESPONSE_SCHEMA = {
  type: 'object',
  properties: {
    test_cases: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          id: { type: 'string' },
          module: { type: 'string' },
          test_category: { type: 'string' },
          title: { type: 'string' },
          type: { type: 'string' },
          priority: { type: 'string' },
          severity: { type: 'string' },
          execution_mode: { type: 'string' },
          preconditions: { type: 'string' },
          steps: { type: 'string' },
          expected_result: { type: 'string' },
        },
        required: TEST_CASE_KEYS,
      },
    },
  },
  required: ['test_cases'],
};

async function parseErrorMessage(resp, provider) {
  const fallback = `${provider} API error: ${resp.status} ${resp.statusText}`;

  try {
    const data = await resp.json();
    const message = data?.error?.message;
    if (message) {
      return `${fallback} - ${message}`;
    }
  } catch {
    // Ignore non-JSON error bodies and fall back to status text.
  }

  return fallback;
}

function extractImagePart(image) {
  const match = image?.data?.match(/^data:([^;]+);base64,(.+)$/);
  if (!match) return null;

  const [, mimeType, data] = match;
  return { mimeType, data };
}

export async function callGemini(apiKey, prompt, images = []) {
  if (apiKey === 'DEBUG') {
    // Return a mock response suitable for testing without real API calls
    const mockData = {
      candidates: [{
        content: {
          parts: [{
            text: JSON.stringify([
              {
                id: 'TC-001',
                module: 'Authentication',
                test_category: 'Automation Test Case',
                title: 'Login with valid credentials',
                type: 'Positive',
                priority: 'P1',
                severity: 'Critical',
                execution_mode: 'Automation',
                preconditions: 'User is on login page',
                steps: '1. Enter email 2. Enter password 3. Click login',
                expected_result: 'User is redirected to dashboard'
              },
              {
                id: 'TC-002',
                module: 'Authentication',
                test_category: 'Manual Test Case',
                title: 'Verify password reset email content',
                type: 'Positive',
                priority: 'P2',
                severity: 'High',
                execution_mode: 'Manual',
                preconditions: 'User is on forgot password page',
                steps: '1. Enter email 2. Submit request',
                expected_result: 'Reset email is sent with correct template'
              }
            ])
          }]
        }
      }]
    };
    return mockData.candidates[0].content.parts[0].text;
  }

  const imageParts = images
    .map(extractImagePart)
    .filter(Boolean)
    .slice(0, 6)
    .map(image => ({
      inline_data: {
        mime_type: image.mimeType,
        data: image.data,
      },
    }));

  const resp = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL}:generateContent?key=${apiKey}`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [{ parts: [{ text: prompt }, ...imageParts] }],
        generationConfig: {
          responseMimeType: 'application/json',
          responseJsonSchema: GEMINI_RESPONSE_SCHEMA,
          temperature: 0.2,
          maxOutputTokens: 4096,
        },
      }),
    }
  );
  if (!resp.ok) throw new Error(await parseErrorMessage(resp, 'Gemini'));
  const data = await resp.json();
  return data.candidates[0].content.parts[0].text;
}

export async function callChatGPT(apiKey, prompt, images = []) {
  const content = [{ type: 'text', text: prompt }];

  images.slice(0, 6).forEach(image => {
    if (!image?.data) return;

    content.push({
      type: 'image_url',
      image_url: { url: image.data },
    });
  });

  const resp = await fetch('https://api.openai.com/v1/chat/completions', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model: 'gpt-4o-mini',
      response_format: { type: 'json_object' },
      temperature: 0.2,
      max_tokens: 4096,
      messages: [
        {
          role: 'system',
          content:
            'You are a senior QA automation engineer. Return ONLY valid JSON — a single object with key "test_cases" containing the array.',
        },
        { role: 'user', content },
      ],
    }),
  });
  if (!resp.ok) throw new Error(await parseErrorMessage(resp, 'OpenAI'));
  const data = await resp.json();
  return data.choices[0].message.content;
}
