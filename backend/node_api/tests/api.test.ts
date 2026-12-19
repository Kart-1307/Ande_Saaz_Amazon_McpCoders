import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { once } from 'node:events';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import test from 'node:test';
import { env, resolveAiMode } from '../src/config/env.js';
import { createApp } from '../src/app.js';
import {
  auditStructuredRecipeDeterministically,
  parseStructuredRecipeCandidate,
} from '../src/services/ai/bedrockExtractionService.js';
import { SimulatedStrandsExtractionService } from '../src/services/ai/recipeExtractionInterface.js';
import { SimulatedTranscriptionService } from '../src/services/ai/transcriptionInterface.js';
import { DynamoRecipeRepository } from '../src/services/db/dynamoRecipeRepo.js';
import {
  GeminiExtractionService,
  GeminiTranscriptionService,
} from '../src/services/ai/geminiAiServices.js';
import { GroqExtractionService } from '../src/services/ai/groqAiServices.js';
import { SqliteRecipeRepository } from '../src/services/db/sqliteRecipeRepo.js';
import { EventBridgeService } from '../src/services/events/eventBridgeService.js';
import { RecipeImageService } from '../src/services/images/recipeImageService.js';
import { SimulatedProcessingPipeline } from '../src/services/processingPipeline.js';
import { LocalAudioStorageService } from '../src/services/storage/localStorage.js';

function signTestJwt(userId: number, secret: string): string {
  const header = Buffer.from(JSON.stringify({ alg: 'HS256', typ: 'JWT' })).toString('base64url');
  const payload = Buffer.from(
    JSON.stringify({
      sub: String(userId),
      iat: Math.floor(Date.now() / 1000),
      exp: Math.floor(Date.now() / 1000) + 3600,
    })
  ).toString('base64url');
  const sig = crypto
    .createHmac('sha256', secret)
    .update(`${header}.${payload}`)
    .digest('base64url');
  return `${header}.${payload}.${sig}`;
}

test('Node API end-to-end recipe CRUD, audio vault, and simulated demo processing', async () => {
  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'andaaz-se-test-'));
  const dbPath = path.join(tempDir, 'test.db');
  const audioDir = path.join(tempDir, 'audio');

  // Seed a test user in users table (matching auth_api schema)
  const db = new DatabaseSync(dbPath);
  db.exec(`
    CREATE TABLE users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      email TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL,
      family_name TEXT,
      created_at TEXT NOT NULL
    );
  `);
  db.prepare(
    'INSERT INTO users (id, name, email, password_hash, family_name, created_at) VALUES (?, ?, ?, ?, ?, ?)'
  ).run(1, 'Meera', 'meera@example.com', 'hash', 'Subramanian Family', new Date().toISOString());
  db.prepare(
    'INSERT INTO users (id, name, email, password_hash, family_name, created_at) VALUES (?, ?, ?, ?, ?, ?)'
  ).run(2, 'Rohan', 'rohan@example.com', 'hash', 'Rohan Family', new Date().toISOString());
  db.close();

  const prevDbPath = env.authDbPath;
  const prevSim = env.simulateAiPipeline;
  const prevBucket = env.s3Bucket;
  const prevTable = env.dynamoTable;
  const prevBus = env.eventBridgeBusName;
  env.authDbPath = dbPath;
  env.simulateAiPipeline = true;
  env.s3Bucket = '';
  env.dynamoTable = '';
  env.eventBridgeBusName = '';

  const repo = new SqliteRecipeRepository(dbPath);
  const storage = new LocalAudioStorageService(audioDir, 'http://127.0.0.1:0');
  const app = createApp({
    repo,
    storage,
    transcription: new SimulatedTranscriptionService(),
    extraction: new SimulatedStrandsExtractionService(),
    eventBridge: new EventBridgeService(''),
  });

  const server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const addr = server.address();
  assert(addr && typeof addr !== 'string');
  const baseUrl = `http://127.0.0.1:${addr.port}`;
  // Re-bind local storage publicBaseUrl to active test port
  (storage as unknown as { publicBaseUrl: string }).publicBaseUrl = baseUrl;

  const tokenUser1 = signTestJwt(1, env.authJwtSecret);
  const tokenUser2 = signTestJwt(2, env.authJwtSecret);

  try {
    // 1. Health check reports simulated mode
    const healthRes = await fetch(`${baseUrl}/health`);
    assert.equal(healthRes.status, 200);
    const health = (await healthRes.json()) as {
      ok: boolean;
      simulationMode: { transcription: string };
    };
    assert.equal(health.ok, true);
    assert.equal(health.simulationMode.transcription, 'Demo – Not Actually Transcribed');

    // 2. Rejects unauthenticated recipe access
    const unauthRes = await fetch(`${baseUrl}/recipes`);
    assert.equal(unauthRes.status, 401);

    // 3. Rejects non-audio upload
    const badMimeRes = await fetch(`${baseUrl}/recipes/upload-url`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${tokenUser1}`,
      },
      body: JSON.stringify({
        fileName: 'bad.txt',
        contentType: 'text/plain',
        fileSizeBytes: 120,
        speakerName: 'Paati',
      }),
    });
    assert.equal(badMimeRes.status, 400);

    // 4. Create upload URL
    const createRes = await fetch(`${baseUrl}/recipes/upload-url`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${tokenUser1}`,
      },
      body: JSON.stringify({
        fileName: 'filter-coffee.webm',
        contentType: 'audio/webm;codecs=opus',
        fileSizeBytes: 1024,
        speakerName: 'Paati',
        titleHint: "Paati's Filter Coffee",
        category: 'Beverages & Filter Coffee',
        languageMode: 'ta-IN',
      }),
    });
    assert.equal(createRes.status, 201);
    const created = (await createRes.json()) as {
      recipeId: string;
      uploadUrl: string;
      contentType: string;
    };

    // 5. PUT audio to signed upload URL
    const putRes = await fetch(created.uploadUrl, {
      method: 'PUT',
      headers: { 'Content-Type': created.contentType },
      body: Buffer.from('fake-webm-audio-bytes'),
    });
    assert.equal(putRes.status, 200);

    // 6. Start simulated processing (0ms delay for deterministic test)
    const procRes = await fetch(`${baseUrl}/recipes/${created.recipeId}/process`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${tokenUser1}`,
      },
      body: JSON.stringify({ simulateDelayMs: 0 }),
    });
    assert.equal(procRes.status, 202);

    // 7. Fetch full recipe and verify simulated labels & preserved vague measurements
    const getRes = await fetch(`${baseUrl}/recipes/${created.recipeId}`, {
      headers: { Authorization: `Bearer ${tokenUser1}` },
    });
    assert.equal(getRes.status, 200);
    const recipe = (await getRes.json()) as {
      status: string;
      isDemoTranscription: boolean;
      transcriptionNotice: string;
      audioPlaybackUrl: string;
      structuredRecipe: {
        ingredients: Array<{ spokenQuantity: string; isVague: boolean }>;
      };
    };
    assert.equal(recipe.status, 'READY');
    assert.equal(recipe.isDemoTranscription, true);
    assert.equal(recipe.transcriptionNotice, 'Demo – Not Actually Transcribed');
    assert.ok(recipe.audioPlaybackUrl);
    assert.ok(
      recipe.structuredRecipe.ingredients.some(
        (i) => i.spokenQuantity === 'konjam' && i.isVague
      )
    );

    // 8. Playback URL actually serves stored audio
    const playRes = await fetch(recipe.audioPlaybackUrl);
    assert.equal(playRes.status, 200);

    // 9. User isolation: User 2 cannot read User 1's recipe
    const otherUserRes = await fetch(`${baseUrl}/recipes/${created.recipeId}`, {
      headers: { Authorization: `Bearer ${tokenUser2}` },
    });
    assert.equal(otherUserRes.status, 404);

    // 10. Update recipe title
    const patchRes = await fetch(`${baseUrl}/recipes/${created.recipeId}`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${tokenUser1}`,
      },
      body: JSON.stringify({ title: 'Amma & Paati Brass Filter Kaapi' }),
    });
    assert.equal(patchRes.status, 200);
    const patched = (await patchRes.json()) as { title: string };
    assert.equal(patched.title, 'Amma & Paati Brass Filter Kaapi');

    // 11. Delete recipe
    const delRes = await fetch(`${baseUrl}/recipes/${created.recipeId}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${tokenUser1}` },
    });
    assert.equal(delRes.status, 200);

    const listAfterDel = await fetch(`${baseUrl}/recipes`, {
      headers: { Authorization: `Bearer ${tokenUser1}` },
    });
    const listBody = (await listAfterDel.json()) as { items: unknown[] };
    assert.equal(listBody.items.length, 0);
  } finally {
    env.authDbPath = prevDbPath;
    env.simulateAiPipeline = prevSim;
    env.s3Bucket = prevBucket;
    env.dynamoTable = prevTable;
    env.eventBridgeBusName = prevBus;
    server.close();
    server.closeAllConnections?.();
    fs.rmSync(tempDir, { recursive: true, force: true });
  }
});

test('Bedrock deterministic audit strips fabricated measurements and preserves vague phrases', () => {
  const raw = 'First add some ghee, then roast cashews until golden and add a little salt.';
  const audited = auditStructuredRecipeDeterministically(
    {
      dishName: 'Carrot Halwa',
      summary: 'Traditional halwa',
      ingredients: [
        { name: 'Ghee', spokenQuantity: '2 tbsp', isVague: false, provenance: 'explicit' },
        { name: 'Sugar', spokenQuantity: 'half cup', isVague: false, provenance: 'explicit' },
        { name: 'Salt', spokenQuantity: 'a little', isVague: false, provenance: 'explicit' },
      ],
      steps: [
        {
          stepNumber: 1,
          instruction: 'Add 2 tbsp ghee and roast cashews.',
          sensoryCues: ['Visual: golden'],
          explicitTiming: '10 minutes',
          provenance: 'explicit',
        },
      ],
      cookingTips: [],
      culturalExpressions: [],
      aiOrganizedNotes: [],
      missingInformation: [],
    },
    raw
  );

  assert.equal(audited.ingredients[0].spokenQuantity, 'not specified');
  assert.equal(audited.ingredients[0].isVague, true);
  assert.equal(audited.ingredients[1].spokenQuantity, 'not specified');
  assert.equal(audited.ingredients[1].isVague, true);
  assert.equal(audited.ingredients[2].spokenQuantity, 'a little');
  assert.equal(audited.ingredients[2].isVague, true);
  assert.equal(audited.steps[0].explicitTiming, null);
  assert.ok(audited.missingInformation.some((m) => m.includes('Ghee')));
  assert.ok(audited.missingInformation.some((m) => m.includes('Sugar')));
  assert.ok(audited.missingInformation.some((m) => m.includes('Step 1')));
});

test('DynamoRecipeRepository.updateRecipe skips undefined values in UpdateExpression', async () => {
  const repo = new DynamoRecipeRepository('TestTable', 'us-east-1');
  let capturedUpdate: {
    UpdateExpression?: string;
    ExpressionAttributeValues?: Record<string, unknown>;
  } | null = null;

  (repo as unknown as { docClient: { send: (cmd: { input?: unknown }) => Promise<unknown> } }).docClient = {
    send: async (cmd: { input?: unknown }) => {
      const input = (cmd.input || {}) as Record<string, unknown>;
      if ('UpdateExpression' in input) {
        capturedUpdate = input as {
          UpdateExpression?: string;
          ExpressionAttributeValues?: Record<string, unknown>;
        };
        return {};
      }
      return {
        Item: {
          PK: 'USER#1',
          SK: 'RECIPE#r1',
          recipeId: 'r1',
          userId: 1,
          familyId: 'user-1',
          status: 'AWAITING_UPLOAD',
          processingStages: [],
          title: null,
          speakerName: 'Paati',
          category: 'Sweets & Halwa',
          languageMode: 'en-IN',
          audioS3Key: 'raw-audio/user-1/r1.webm',
          audioMimeType: 'audio/webm',
          storageBackend: 'aws-s3',
          transcribeJobName: undefined,
          isDemoTranscription: true,
          transcriptionNotice: 'Demo',
          isDemoExtraction: true,
          extractionNotice: 'Demo',
          createdAt: '2026-12-18T00:00:00Z',
          updatedAt: '2026-12-18T00:00:00Z',
        },
      };
    },
  };

  await repo.updateRecipe(1, 'r1', {
    status: 'READY',
    transcribeJobName: undefined,
  });

  assert.ok(capturedUpdate);
  const expr = (capturedUpdate as { UpdateExpression: string }).UpdateExpression;
  const vals = (capturedUpdate as { ExpressionAttributeValues: Record<string, unknown> }).ExpressionAttributeValues;
  const placeholderMatches = expr.match(/:v\d+/g) || [];
  assert.ok(placeholderMatches.length > 0);
  for (const ph of placeholderMatches) {
    assert.ok(ph in vals, `Placeholder ${ph} missing in ExpressionAttributeValues`);
    assert.notEqual(vals[ph], undefined);
  }
});

test('GeminiTranscriptionService reads audio bytes from storage, calls Gemini inlineData, and errors without API key', async () => {
  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'andaaz-se-gemini-tr-'));
  const storage = new LocalAudioStorageService(tempDir);
  const key = 'raw-audio/user-1/sample.webm';
  await storage.writeObject(key, Buffer.from('FAKE_WEBM_AUDIO_BYTES'));

  const prevGeminiKey = env.geminiApiKey;
  const prevFetch = globalThis.fetch;
  const service = new GeminiTranscriptionService(storage);

  try {
    env.geminiApiKey = '';
    await assert.rejects(
      () =>
        service.transcribe({
          recipeId: 'r-gem-1',
          audioS3Key: key,
          audioMimeType: 'audio/webm;codecs=opus',
          languageMode: 'en-IN',
          speakerName: 'Paati',
        }),
      /GEMINI_API_KEY is not configured/
    );

    env.geminiApiKey = 'test-gemini-key';
    let seenUrl = '';
    let seenInlineMime = '';
    globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
      seenUrl = String(input);
      const parsedBody = JSON.parse(String(init?.body || '{}')) as {
        contents?: Array<{ parts?: Array<{ inlineData?: { mimeType?: string; data?: string } }> }>;
      };
      seenInlineMime = parsedBody.contents?.[0]?.parts?.[0]?.inlineData?.mimeType || '';
      return new Response(
        JSON.stringify({
          candidates: [
            {
              content: {
                parts: [{ text: 'First add konjam ghee and roast cashews until golden.' }],
              },
            },
          ],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    }) as typeof fetch;

    const result = await service.transcribe({
      recipeId: 'r-gem-1',
      audioS3Key: key,
      audioMimeType: 'audio/webm;codecs=opus',
      languageMode: 'ta-IN',
      titleHint: 'Carrot Halwa',
      speakerName: 'Paati',
    });

    assert.equal(result.isDemo, false);
    assert.equal(result.sampleKey, 'gemini-audio');
    assert.match(seenUrl, /generativelanguage\.googleapis\.com/);
    assert.equal(seenInlineMime, 'audio/webm');
    assert.equal(result.transcript, 'First add konjam ghee and roast cashews until golden.');
  } finally {
    env.geminiApiKey = prevGeminiKey;
    globalThis.fetch = prevFetch;
    fs.rmSync(tempDir, { recursive: true, force: true });
  }
});

test('GeminiExtractionService performs 2-pass extraction, deterministic audit, and clarification merge', async () => {
  const prevGeminiKey = env.geminiApiKey;
  const prevFastSinglePass = env.fastSinglePass;
  const prevFetch = globalThis.fetch;
  const extractor = new GeminiExtractionService();

  try {
    env.geminiApiKey = 'test-gemini-key';
    env.fastSinglePass = false;
    let callCount = 0;

    globalThis.fetch = (async () => {
      callCount += 1;
      if (callCount === 1 || callCount === 2) {
        return new Response(
          JSON.stringify({
            candidates: [
              {
                content: {
                  parts: [
                    {
                      text: JSON.stringify({
                        dishName: 'Carrot Halwa',
                        summary: 'Traditional halwa made with ghee and grated carrot.',
                        ingredients: [
                          {
                            name: 'Ghee',
                            spokenQuantity: '2 tbsp',
                            isVague: false,
                            provenance: 'explicit',
                          },
                          {
                            name: 'Carrot',
                            spokenQuantity: '2 cups',
                            isVague: false,
                            provenance: 'explicit',
                          },
                        ],
                        steps: [
                          {
                            stepNumber: 1,
                            instruction: 'Add ghee and roast 2 cups grated carrot until raw smell goes.',
                            sensoryCues: ['Aroma: raw smell disappears'],
                            explicitTiming: '12 minutes',
                            provenance: 'explicit',
                          },
                        ],
                        cookingTips: ['Roast slowly'],
                        culturalExpressions: [{ phrase: 'konjam', meaning: 'a little / some' }],
                        aiOrganizedNotes: [],
                        missingInformation: ['Exact quantity of ghee'],
                      }),
                    },
                  ],
                },
              },
            ],
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }

      return new Response(
        JSON.stringify({
          candidates: [
            {
              content: {
                parts: [
                  {
                    text: JSON.stringify({
                      dishName: 'Carrot Halwa',
                      summary: 'Traditional halwa made with 3 tbsp ghee and grated carrot.',
                      ingredients: [
                        {
                          name: 'Ghee',
                          spokenQuantity: '3 tbsp',
                          isVague: false,
                          provenance: 'explicit',
                        },
                        {
                          name: 'Carrot',
                          spokenQuantity: '2 cups',
                          isVague: false,
                          provenance: 'explicit',
                        },
                      ],
                      steps: [
                        {
                          stepNumber: 1,
                          instruction: 'Add 3 tbsp ghee and roast 2 cups grated carrot.',
                          sensoryCues: ['Aroma: raw smell disappears'],
                          explicitTiming: '10 minutes',
                          provenance: 'explicit',
                        },
                      ],
                      cookingTips: [],
                      culturalExpressions: [],
                      aiOrganizedNotes: [],
                      missingInformation: [],
                    }),
                  },
                ],
              },
            },
          ],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    }) as typeof fetch;

    const rawTranscript = 'Add konjam ghee and roast 2 cups grated carrot until raw smell goes.';
    const extracted = await extractor.extract({
      transcript: rawTranscript,
      speakerName: 'Paati',
      category: 'Sweets & Halwa',
      languageMode: 'en-IN',
      titleHint: 'Carrot Halwa',
    });

    assert.equal(callCount, 2);
    assert.equal(extracted.isDemo, false);
    assert.equal(extracted.structuredRecipe.ingredients[0].spokenQuantity, 'not specified');
    assert.equal(extracted.structuredRecipe.ingredients[0].isVague, true);
    assert.equal(extracted.structuredRecipe.ingredients[1].spokenQuantity, '2 cups');
    assert.equal(extracted.structuredRecipe.steps[0].explicitTiming, null);

    const merged = await extractor.mergeClarification(
      extracted.structuredRecipe,
      'Use 3 tbsp ghee and roast for 10 minutes.',
      { originalTranscript: rawTranscript, languageMode: 'en-IN' }
    );

    assert.equal(callCount, 4);
    assert.equal(merged.isDemo, false);
    assert.equal(merged.structuredRecipe.ingredients[0].spokenQuantity, '3 tbsp');
    assert.equal(merged.structuredRecipe.steps[0].explicitTiming, '10 minutes');
  } finally {
    env.geminiApiKey = prevGeminiKey;
    env.fastSinglePass = prevFastSinglePass;
    globalThis.fetch = prevFetch;
  }
});

test('Audit preserves beginnerEstimate, beginnerTimingHint, and Tamil spoken phrases while keeping spokenQuantity honest', () => {
  const raw = 'Vanjaram meen oru naalu slice eduthu, konjam milagai thoolu and uppu podunga.';
  const audited = auditStructuredRecipeDeterministically(
    {
      dishName: 'Vanjaram Meen Fry',
      summary: 'Crispy South Indian seer fish fry.',
      suggestedCategory: 'Curries & Gravies',
      ingredients: [
        {
          name: 'Vanjaram meen',
          spokenQuantity: 'oru naalu slice',
          beginnerEstimate: '~4 medium steaks (~400g)',
          isVague: true,
          provenance: 'explicit',
        },
        {
          name: 'Milagai thoolu',
          spokenQuantity: '2 tbsp',
          beginnerEstimate: '~1.5 tsp',
          isVague: false,
          provenance: 'explicit',
        },
      ],
      steps: [
        {
          stepNumber: 1,
          instruction: 'Marinate fish slices with spices and shallow fry on tawa.',
          sensoryCues: ['Visual: crisp masala crust'],
          explicitTiming: '10 minutes',
          beginnerTimingHint: '~4 mins per side on medium flame',
          provenance: 'explicit',
        },
      ],
      cookingTips: [],
      culturalExpressions: [],
      aiOrganizedNotes: [],
      missingInformation: [],
    },
    raw
  );

  assert.equal(audited.suggestedCategory, 'Curries & Gravies');
  assert.equal(audited.ingredients[0].spokenQuantity, 'oru naalu slice');
  assert.equal(audited.ingredients[0].beginnerEstimate, '~4 medium steaks (~400g)');
  assert.equal(audited.ingredients[1].spokenQuantity, 'not specified');
  assert.equal(audited.ingredients[1].isVague, true);
  assert.equal(audited.ingredients[1].beginnerEstimate, '~1.5 tsp');
  assert.equal(audited.steps[0].explicitTiming, null);
  assert.equal(audited.steps[0].beginnerTimingHint, '~4 mins per side on medium flame');
});

test('parseStructuredRecipeCandidate tolerates incomplete or alias bilingualGlosses without failing extraction', () => {
  const normalized = parseStructuredRecipeCandidate({
    dishName: 'Amma Sunday Biryani',
    summary: 'Traditional dum biryani.',
    suggestedCategory: 'rice & biryani',
    ingredients: [
      { name: 'Basmati rice', spokenQuantity: '2 cups', isVague: false, provenance: 'explicit' },
    ],
    steps: [
      { stepNumber: 1, instruction: 'Soak rice for 20 minutes.', explicitTiming: '20 minutes' },
    ],
    bilingualGlosses: [
      { originalPhrase: 'konjam', meaning: 'a little / some', language: 'ta-IN' },
      { originalPhrase: 'dum' },
    ],
  });

  assert.equal(normalized.suggestedCategory, 'Rice & Biryani');
  assert.equal(normalized.bilingualGlosses?.length, 1);
  assert.equal(normalized.bilingualGlosses?.[0].englishMeaning, 'a little / some');
});

test('parseStructuredRecipeCandidate preserves ingredient group and imagePrompt', () => {
  const parsed = parseStructuredRecipeCandidate({
    dishName: 'South Indian Rice Congee',
    summary: 'Warm comforting rice porridge.',
    imagePrompt: 'Overhead photo of steaming rice congee kanji in a clay bowl with pickled mango.',
    ingredients: [
      {
        name: 'Raw rice',
        group: 'Base Porridge',
        spokenQuantity: '1 cup',
        beginnerEstimate: '1 cup',
        isVague: false,
      },
    ],
    steps: [{ stepNumber: 1, instruction: 'Simmer rice until soft.' }],
  });

  assert.equal(parsed.ingredients[0].group, 'Base Porridge');
  assert.match(parsed.imagePrompt || '', /congee/i);
});

test('RecipeImageService skips Gemini Image on free tier and generates via Hugging Face FLUX without Pollinations', async () => {
  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'andaaz-se-img-'));
  const storage = new LocalAudioStorageService(tempDir);
  const imageSvc = new RecipeImageService(storage);
  const prev = {
    geminiKey: env.geminiApiKey,
    geminiImgEnabled: env.geminiImageEnabled,
    cfAccount: env.cloudflareAccountId,
    cfToken: env.cloudflareApiToken,
    hfToken: env.hfApiToken,
    hfModel: env.hfImageModel,
    fetch: globalThis.fetch,
  };

  try {
    env.geminiApiKey = 'free-tier-key';
    env.geminiImageEnabled = false;
    env.cloudflareAccountId = '';
    env.cloudflareApiToken = '';
    env.hfApiToken = 'hf_test_token';
    env.hfImageModel = 'black-forest-labs/FLUX.1-schnell';

    const fakeJpeg = Buffer.alloc(4096, 0xff);
    let calledGemini = false;
    let calledPollinations = false;
    const hfModelsCalled: string[] = [];

    globalThis.fetch = (async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes('generativelanguage.googleapis.com')) calledGemini = true;
      if (url.includes('pollinations.ai')) calledPollinations = true;
      if (url.includes('router.huggingface.co')) {
        hfModelsCalled.push(url);
        if (url.includes('FLUX.1-schnell')) {
          return new Response(null, { status: 503 });
        }
        return new Response(fakeJpeg, {
          status: 200,
          headers: { 'Content-Type': 'image/jpeg' },
        });
      }
      return new Response(null, { status: 404 });
    }) as typeof fetch;

    const stored = await imageSvc.generateAndStoreRecipeImage({
      userId: 7,
      recipeId: 'rec_fish_1',
      dishName: 'Fish Curry (Meen Kuzhambu)',
      ingredients: ['Fish', 'Tamarind', 'Shallots'],
    });

    assert.equal(calledGemini, false);
    assert.equal(calledPollinations, false);
    assert.equal(hfModelsCalled.length, 2);
    assert.ok(stored);
    assert.equal(stored.imageS3Key, 'recipe-images/user-7/rec_fish_1.jpg');
    assert.match(stored.providerLabel, /Hugging Face/i);
    const check = await storage.verifyObjectExists(stored.imageS3Key);
    assert.equal(check.exists, true);
    assert.equal(check.sizeBytes, 4096);
  } finally {
    env.geminiApiKey = prev.geminiKey;
    env.geminiImageEnabled = prev.geminiImgEnabled;
    env.cloudflareAccountId = prev.cfAccount;
    env.cloudflareApiToken = prev.cfToken;
    env.hfApiToken = prev.hfToken;
    env.hfImageModel = prev.hfModel;
    globalThis.fetch = prev.fetch;
    fs.rmSync(tempDir, { recursive: true, force: true });
  }
});

test('resolveAiMode supports hybrid-fast when Gemini and Groq keys are configured', () => {
  const prev = {
    aiMode: env.aiMode,
    simulateAiPipeline: env.simulateAiPipeline,
    geminiApiKey: env.geminiApiKey,
    groqApiKey: env.groqApiKey,
  };

  try {
    env.simulateAiPipeline = false;
    env.aiMode = 'hybrid-fast';
    env.geminiApiKey = 'gem-test';
    env.groqApiKey = 'groq-test';
    assert.equal(resolveAiMode(), 'hybrid-fast');

    env.aiMode = 'hybrid';
    assert.equal(resolveAiMode(), 'hybrid-fast');
  } finally {
    env.aiMode = prev.aiMode;
    env.simulateAiPipeline = prev.simulateAiPipeline;
    env.geminiApiKey = prev.geminiApiKey;
    env.groqApiKey = prev.groqApiKey;
  }
});

test('fastSinglePass runs single LLM call + deterministic audit for Gemini and Groq', async () => {
  const prev = {
    fastSinglePass: env.fastSinglePass,
    geminiApiKey: env.geminiApiKey,
    groqApiKey: env.groqApiKey,
    fetch: globalThis.fetch,
  };

  const sampleStructured = {
    dishName: 'Pepper Rasam',
    summary: 'Quick spiced tomato pepper rasam.',
    ingredients: [
      {
        name: 'Black pepper',
        group: 'Tempering & Spice',
        spokenQuantity: 'konjam',
        beginnerEstimate: '1 tsp',
        isVague: true,
      },
    ],
    steps: [{ stepNumber: 1, instruction: 'Crush pepper and simmer with tamarind water.' }],
  };

  try {
    env.fastSinglePass = true;
    env.geminiApiKey = 'gem-key';
    env.groqApiKey = 'groq-key';

    let geminiCalls = 0;
    globalThis.fetch = (async () => {
      geminiCalls += 1;
      return new Response(
        JSON.stringify({
          candidates: [{ content: { parts: [{ text: JSON.stringify(sampleStructured) }] } }],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    }) as typeof fetch;

    const geminiOut = await new GeminiExtractionService().extract({
      transcript: 'Take konjam black pepper and tamarind water.',
      speakerName: 'Paati',
      languageMode: 'en-IN',
      category: 'Curries & Gravies',
    });
    assert.equal(geminiCalls, 1);
    assert.equal(geminiOut.structuredRecipe.dishName, 'Pepper Rasam');
    assert.match(geminiOut.notice, /Single-Pass/i);

    let groqCalls = 0;
    globalThis.fetch = (async () => {
      groqCalls += 1;
      return new Response(
        JSON.stringify({
          choices: [{ message: { content: JSON.stringify(sampleStructured) } }],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    }) as typeof fetch;

    const groqOut = await new GroqExtractionService().extract({
      transcript: 'Take konjam black pepper and tamarind water.',
      speakerName: 'Paati',
      languageMode: 'en-IN',
      category: 'Curries & Gravies',
    });
    assert.equal(groqCalls, 1);
    assert.equal(groqOut.structuredRecipe.dishName, 'Pepper Rasam');
    assert.match(groqOut.notice, /Single-Pass/i);
  } finally {
    env.fastSinglePass = prev.fastSinglePass;
    env.geminiApiKey = prev.geminiApiKey;
    env.groqApiKey = prev.groqApiKey;
    globalThis.fetch = prev.fetch;
  }
});

test('SimulatedProcessingPipeline attaches fast dish images atomically and respects image wait cap', async () => {
  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'andaaz-se-fastpipe-'));
  const dbPath = path.join(tempDir, 'fastpipe.db');
  const repo = new SqliteRecipeRepository(dbPath);
  const now = new Date().toISOString();
  const prevSimulate = env.simulateAiPipeline;

  try {
    env.simulateAiPipeline = true;
    await repo.createRecipe({
      recipeId: 'rec_fast_1',
      userId: 9,
      familyId: 'fam-9',
      status: 'AUDIO_UPLOADED',
      processingStages: [],
      title: 'Quick Noodle',
      speakerName: 'Amma',
      category: 'Breakfast & Snacks',
      languageMode: 'en-IN',
      audioS3Key: 'raw-audio/user-9/rec_fast_1.webm',
      audioMimeType: 'audio/webm',
      audioFileName: 'noodle.webm',
      audioSizeBytes: 1024,
      storageBackend: 'local-signed-vault',
      isDemoTranscription: false,
      transcriptionNotice: 'Live',
      isDemoExtraction: false,
      extractionNotice: 'Live',
      rawTranscript: null,
      structuredRecipe: null,
      clarificationHistory: [],
      errorMessage: null,
      createdAt: now,
      updatedAt: now,
    });

    const slowImageService = {
      generateAndStoreRecipeImage: () =>
        new Promise<{ imageS3Key: string; providerLabel: string }>(() => {
          // Simulates stalled external image API exceeding cap
        }),
    };

    const liveTranscription = {
      transcribe: async () => ({
        transcript: 'Boil noodles with carrot and spices for 3 minutes.',
        isDemo: false,
        notice: 'Gemini Audio',
        providerLabel: 'Gemini Audio',
        detectedLanguage: 'en-IN',
      }),
    };
    const liveExtraction = {
      extract: async () => ({
        structuredRecipe: parseStructuredRecipeCandidate({
          dishName: 'Quick Masala Noodles',
          summary: 'Fast spiced noodles.',
          ingredients: [{ name: 'Noodles', spokenQuantity: '1 pack', isVague: false }],
          steps: [{ stepNumber: 1, instruction: 'Boil and toss.' }],
        }),
        isDemo: false,
        notice: 'Groq Single-Pass',
        providerLabel: 'Groq Fast',
      }),
      mergeClarification: async (existing: ReturnType<typeof parseStructuredRecipeCandidate>) => ({
        structuredRecipe: existing,
        isDemo: false,
        notice: 'Merged',
        providerLabel: 'Groq Fast',
      }),
    };

    // Stalled image exceeds 25ms cap -> READY completes cleanly with null (no post-READY flicker)
    const boundedPipeline = new SimulatedProcessingPipeline(
      repo,
      liveTranscription,
      liveExtraction,
      new EventBridgeService(),
      slowImageService as unknown as RecipeImageService,
      25
    );
    const readyTimedOut = await boundedPipeline.run(9, 'rec_fast_1', 0);
    assert.ok(readyTimedOut);
    assert.equal(readyTimedOut.status, 'READY');
    assert.equal(readyTimedOut.imageS3Key ?? null, null);

    // Fast image attaches atomically inside the READY write
    const fastImageService = {
      generateAndStoreRecipeImage: async () => ({
        imageS3Key: 'recipe-images/user-9/rec_fast_1.jpg',
        providerLabel: 'Test Fast Image',
      }),
    };
    const atomicPipeline = new SimulatedProcessingPipeline(
      repo,
      liveTranscription,
      liveExtraction,
      new EventBridgeService(),
      fastImageService as unknown as RecipeImageService,
      500
    );
    const readyAtomic = await atomicPipeline.run(9, 'rec_fast_1', 0);
    assert.equal(readyAtomic?.status, 'READY');
    assert.equal(readyAtomic?.imageS3Key, 'recipe-images/user-9/rec_fast_1.jpg');
  } finally {
    env.simulateAiPipeline = prevSimulate;
    fs.rmSync(tempDir, { recursive: true, force: true });
  }
});

test('RecipeImageService returns null cleanly with zero external calls when no image provider is enabled', async () => {
  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'andaaz-se-noimg-'));
  const storage = new LocalAudioStorageService(tempDir);
  const imageSvc = new RecipeImageService(storage);
  const prev = {
    geminiImgEnabled: env.geminiImageEnabled,
    cfAccount: env.cloudflareAccountId,
    cfToken: env.cloudflareApiToken,
    hfToken: env.hfApiToken,
    fetch: globalThis.fetch,
  };

  try {
    env.geminiImageEnabled = false;
    env.cloudflareAccountId = '';
    env.cloudflareApiToken = '';
    env.hfApiToken = '';
    let fetchCalled = false;
    globalThis.fetch = (async () => {
      fetchCalled = true;
      return new Response(null, { status: 500 });
    }) as typeof fetch;

    const res = await imageSvc.generateAndStoreRecipeImage({
      userId: 5,
      recipeId: 'rec_sambar_1',
      dishName: 'Sambhar',
      ingredients: ['Toor dal'],
    });

    assert.equal(fetchCalled, false);
    assert.equal(res, null);
  } finally {
    env.geminiImageEnabled = prev.geminiImgEnabled;
    env.cloudflareAccountId = prev.cfAccount;
    env.cloudflareApiToken = prev.cfToken;
    env.hfApiToken = prev.hfToken;
    globalThis.fetch = prev.fetch;
    fs.rmSync(tempDir, { recursive: true, force: true });
  }
});

test('RecipeImageService generates real-time JPEG via Cloudflare Workers AI FLUX.1-schnell', async () => {
  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'andaaz-se-cf-'));
  const storage = new LocalAudioStorageService(tempDir);
  const imageSvc = new RecipeImageService(storage);
  const prev = {
    geminiImgEnabled: env.geminiImageEnabled,
    cfAccount: env.cloudflareAccountId,
    cfToken: env.cloudflareApiToken,
    cfModel: env.cloudflareImageModel,
    hfToken: env.hfApiToken,
    fetch: globalThis.fetch,
  };

  try {
    env.geminiImageEnabled = false;
    env.cloudflareAccountId = 'cf_acct_123';
    env.cloudflareApiToken = 'cf_tok_secret';
    env.cloudflareImageModel = '@cf/black-forest-labs/flux-1-schnell';
    env.hfApiToken = '';

    const fakeJpeg = Buffer.alloc(3072, 0xaa);
    let cfCalledUrl = '';
    let cfAuthHeader = '';

    globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
      cfCalledUrl = String(input);
      const hdrs = (init?.headers || {}) as Record<string, string>;
      cfAuthHeader = hdrs.Authorization || '';
      return new Response(
        JSON.stringify({
          success: true,
          result: { image: fakeJpeg.toString('base64') },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    }) as typeof fetch;

    const stored = await imageSvc.generateAndStoreRecipeImage({
      userId: 3,
      recipeId: 'rec_cf_sambar',
      dishName: 'South Indian Sambar',
      ingredients: ['Toor dal', 'Drumstick', 'Tamarind'],
    });

    assert.match(
      cfCalledUrl,
      /api\.cloudflare\.com\/client\/v4\/accounts\/cf_acct_123\/ai\/run\/@cf\/black-forest-labs\/flux-1-schnell/
    );
    assert.equal(cfAuthHeader, 'Bearer cf_tok_secret');
    assert.ok(stored);
    assert.equal(stored.imageS3Key, 'recipe-images/user-3/rec_cf_sambar.jpg');
    assert.match(stored.providerLabel, /Cloudflare Workers AI/i);

    const check = await storage.verifyObjectExists(stored.imageS3Key);
    assert.equal(check.exists, true);
    assert.equal(check.sizeBytes, 3072);
  } finally {
    env.geminiImageEnabled = prev.geminiImgEnabled;
    env.cloudflareAccountId = prev.cfAccount;
    env.cloudflareApiToken = prev.cfToken;
    env.cloudflareImageModel = prev.cfModel;
    env.hfApiToken = prev.hfToken;
    globalThis.fetch = prev.fetch;
    fs.rmSync(tempDir, { recursive: true, force: true });
  }
});

test('Audit preserves multilingual Tamil/Hindi/synonym quantities while still blocking hallucinations', () => {
  const raw = 'ரெண்டு கப் அரிசி எடுங்க, சால்ட் அரை டீஸ்பூன் போட்டு 10 நிமிஷம் வேக வைங்க.';
  const audited = auditStructuredRecipeDeterministically(
    parseStructuredRecipeCandidate({
      dishName: 'Steamed Rice',
      summary: 'Fluffy plain rice.',
      servings: '3 servings',
      prepTime: '5 mins',
      cookTime: '10 mins',
      ingredients: [
        {
          name: 'Rice',
          spokenQuantity: '2 cups',
          beginnerEstimate: '~2 cups',
          isVague: false,
          provenance: 'explicit',
        },
        {
          name: 'Salt',
          spokenQuantity: '1/2 tsp',
          beginnerEstimate: '~1/2 tsp',
          isVague: false,
          provenance: 'explicit',
        },
        {
          name: 'Ghee',
          spokenQuantity: '9 tbsp',
          beginnerEstimate: '~1 tsp',
          isVague: true,
          provenance: 'explicit',
        },
      ],
      steps: [
        {
          stepNumber: 1,
          instruction: 'Cook the rice with salt for 10 mins.',
          sensoryCues: ['tender grains'],
          explicitTiming: '10 mins',
          provenance: 'explicit',
        },
        {
          stepNumber: 2,
          instruction: 'Simmer for another 25 mins.',
          sensoryCues: [],
          explicitTiming: '25 mins',
          provenance: 'explicit',
        },
      ],
    }),
    raw
  );

  assert.equal(audited.servings, '3 servings');
  assert.equal(audited.prepTime, '5 mins');
  assert.equal(audited.cookTime, '10 mins');
  assert.equal(audited.ingredients[0].spokenQuantity, '2 cups');
  assert.equal(audited.ingredients[1].spokenQuantity, '1/2 tsp');
  assert.equal(audited.ingredients[2].spokenQuantity, 'not specified');
  assert.equal(audited.steps[0].explicitTiming, '10 mins');
  assert.equal(audited.steps[1].explicitTiming, null);
});

test('GroqExtractionService retries json_validate_failed without response_format and falls back to Gemini if needed', async () => {
  const prev = {
    fastSinglePass: env.fastSinglePass,
    groqApiKey: env.groqApiKey,
    geminiApiKey: env.geminiApiKey,
    fetch: globalThis.fetch,
  };

  const validJson = {
    dishName: 'Garlic Rasam',
    summary: 'Warm pepper garlic rasam.',
    ingredients: [
      {
        name: 'Salt',
        spokenQuantity: 'to taste',
        beginnerEstimate: '~1 tsp',
        isVague: true,
        provenance: 'explicit',
      },
    ],
    steps: [{ stepNumber: 1, instruction: 'Simmer with tamarind water and salt.' }],
  };

  try {
    env.fastSinglePass = true;
    env.groqApiKey = 'groq-test';
    env.geminiApiKey = 'gemini-test';

    // Case 1: Groq 400 json_validate_failed retries cleanly without response_format
    let groqCalls = 0;
    globalThis.fetch = (async (_input: RequestInfo | URL, init?: RequestInit) => {
      groqCalls += 1;
      const parsedBody = JSON.parse(String(init?.body || '{}')) as Record<string, unknown>;
      if (groqCalls === 1) {
        assert.ok(parsedBody.response_format);
        return new Response(
          JSON.stringify({ error: { code: 'json_validate_failed', message: 'Failed to validate JSON' } }),
          { status: 400, headers: { 'Content-Type': 'application/json' } }
        );
      }
      assert.equal(parsedBody.response_format, undefined);
      return new Response(
        JSON.stringify({ choices: [{ message: { content: JSON.stringify(validJson) } }] }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    }) as typeof fetch;

    const retryOut = await new GroqExtractionService().extract({
      transcript: 'Add salt to taste and garlic.',
      speakerName: 'Amma',
      languageMode: 'ta-IN',
      category: 'Curries & Gravies',
    });
    assert.equal(groqCalls, 2);
    assert.equal(retryOut.structuredRecipe.dishName, 'Garlic Rasam');

    // Case 2: Both Groq attempts fail -> seamless fallback to GeminiExtractionService
    let fallbackGeminiCalled = false;
    globalThis.fetch = (async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes('api.groq.com')) {
        return new Response(
          JSON.stringify({ error: { code: 'json_validate_failed', message: 'Failed to validate JSON' } }),
          { status: 400, headers: { 'Content-Type': 'application/json' } }
        );
      }
      fallbackGeminiCalled = true;
      return new Response(
        JSON.stringify({
          candidates: [{ content: { parts: [{ text: JSON.stringify(validJson) }] } }],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    }) as typeof fetch;

    const fallbackOut = await new GroqExtractionService().extract({
      transcript: 'Add salt to taste and garlic.',
      speakerName: 'Amma',
      languageMode: 'ta-IN',
      category: 'Curries & Gravies',
    });
    assert.equal(fallbackGeminiCalled, true);
    assert.equal(fallbackOut.structuredRecipe.dishName, 'Garlic Rasam');
    assert.match(fallbackOut.notice, /Gemini/i);
  } finally {
    env.fastSinglePass = prev.fastSinglePass;
    env.groqApiKey = prev.groqApiKey;
    env.geminiApiKey = prev.geminiApiKey;
    globalThis.fetch = prev.fetch;
  }
});
