import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { once } from 'node:events';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import test from 'node:test';
import { env } from '../src/config/env.js';
import { createApp } from '../src/app.js';
import { auditStructuredRecipeDeterministically } from '../src/services/ai/bedrockExtractionService.js';
import { SimulatedStrandsExtractionService } from '../src/services/ai/recipeExtractionInterface.js';
import { SimulatedTranscriptionService } from '../src/services/ai/transcriptionInterface.js';
import { DynamoRecipeRepository } from '../src/services/db/dynamoRecipeRepo.js';
import { SqliteRecipeRepository } from '../src/services/db/sqliteRecipeRepo.js';
import { EventBridgeService } from '../src/services/events/eventBridgeService.js';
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
