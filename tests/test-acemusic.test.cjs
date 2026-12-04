const { test } = require("node:test");
const assert = require("node:assert/strict");
const { AceMusic } = require("../dist/nodes/AceMusic/AceMusic.node.js");
const { immediateResult, taskResult } = require("../dist/nodes/AceMusic/helpers.js");
const {
  AceDataAceMusicApi,
} = require("../dist/credentials/AceDataAceMusicApi.credentials.js");
function context(parameters, response, typeVersion = 1, continueOnFail = false) {
  const calls = [];
  const ctx = {
    getInputData: () => [{ json: {} }],
    getNodeParameter: (key, index, fallback) => parameters[key] ?? fallback,
    getNode: () => ({
      name: "ACE Music",
      type: "aceMusic",
      typeVersion,
      position: [0, 0],
    }),
    continueOnFail: () => continueOnFail,
    helpers: {
      httpRequestWithAuthentication: async function (credential, request) {
        calls.push({ credential, ...request });
        return response;
      },
      returnJsonArray: (data) => data.map((json) => ({ json })),
      constructExecutionMetaData: (data) => data,
    },
  };
  return { ctx, calls };
}
test("idea creation sends exactly one supported async request", async () => {
  const { ctx, calls } = context(
    {
      resource: "audio",
      operation: "create",
      prompt: "Warm folk song",
      model: "acemusic-v1.1",
      custom: false,
    },
    { task_id: "task-1" },
  );
  const result = await new AceMusic().execute.call(ctx);
  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, "https://api.acedata.cloud/acemusic/audios");
  assert.equal(calls[0].disableFollowRedirect, true);
  assert.deepEqual(calls[0].body, {
    action: "generate",
    model: "acemusic-v1.1",
    async: true,
    custom: false,
    prompt: "Warm folk song",
  });
  assert.equal(result[0][0].json.taskId, "task-1");
  assert.equal(result[0][0].json.finished, false);
});
test("custom creation maps Prompt to lyric with title and style", async () => {
  const { ctx, calls } = context(
    {
      resource: "audio",
      operation: "create",
      prompt: "[Verse] Home",
      model: "acemusic-v1",
      custom: true,
      title: "Home",
      style: "Folk",
    },
    { task_id: "task-2" },
  );
  await new AceMusic().execute.call(ctx);
  assert.equal(calls[0].body.lyric, "[Verse] Home");
  assert.equal(calls[0].body.prompt, undefined);
  assert.equal(calls[0].body.title, "Home");
});
test("lyrics use the independent supported request contract", async () => {
  const { ctx, calls } = context(
    {
      resource: "lyrics",
      operation: "create",
      prompt: "Home",
      lyricsStyle: "Folk",
    },
    {
      success: true,
      task_id: "lyric-1",
      data: [{ title: "Home", text: "words" }],
    },
  );
  const result = await new AceMusic().execute.call(ctx);
  assert.deepEqual(calls[0].body, { prompt: "Home", style: "Folk" });
  assert.equal(result[0][0].json.data[0].text, "words");
});
test("retrieval queries the original identity without creation", async () => {
  const { ctx, calls } = context(
    { resource: "task", operation: "get", taskId: "task-1" },
    {
      id: "task-1",
      state: "partial_failed",
      response: {
        success: false,
        data: [{ audio_url: "https://cdn.acedata.cloud/a.mp3" }],
      },
    },
  );
  const result = await new AceMusic().execute.call(ctx);
  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, "https://api.acedata.cloud/acemusic/tasks");
  assert.equal(result[0][0].json.finished, true);
  assert.equal(result[0][0].json.successful, false);
  assert.equal(result[0][0].json.data.length, 1);
});
test("batch retrieval validates the bound before issuing a request", async () => {
  const { ctx, calls } = context(
    {
      resource: "task",
      operation: "getMany",
      taskIds: Array.from({ length: 101 }, (_, i) => "id-" + i).join(","),
    },
    {},
  );
  await assert.rejects(new AceMusic().execute.call(ctx));
  assert.equal(calls.length, 0);
});
test("processing never counts as completed and credential test is free", () => {
  assert.equal(taskResult({ id: "one", state: "processing" }).finished, false);
  const credential = new AceDataAceMusicApi();
  assert.equal(credential.test.request.url, "/acemusic/tasks");
  assert.deepEqual(credential.test.request.body, {
    action: "list",
    limit: 1,
    offset: 0,
  });
  assert.equal(new AceMusic().description.name, "aceMusic");
});

test("lyrics acceptance without data remains pending and omits empty optional style", async () => {
  const { ctx, calls } = context(
    { resource: "lyrics", operation: "create", prompt: "Home" },
    { task_id: "lyrics-pending" },
  );
  const result = await new AceMusic().execute.call(ctx);
  assert.deepEqual(calls[0].body, { prompt: "Home" });
  assert.equal(result[0][0].json.taskId, "lyrics-pending");
  assert.equal(result[0][0].json.finished, false);
});

test("explicit processing group never becomes complete from nested success", () => {
  const result = taskResult({
    id: "one",
    state: "processing",
    response: {
      success: true,
      data: [{ audio_url: "https://cdn.acedata.cloud/one.mp3" }],
    },
  });
  assert.equal(result.finished, false);
  assert.equal(result.status, "processing");
  assert.equal(result.data[0].audio_url, "https://cdn.acedata.cloud/one.mp3");
});

test("task completion requires a finished time and the appropriate delivered result", () => {
  const tracks = [
    { state: "succeeded", audio_url: "https://example.com/one.mp3" },
    { state: "succeeded", audio_url: "https://example.com/two.mp3" },
  ];
  const base = { id: "one", type: "audios", state: "succeeded", request: { action: "generate" },
    response: { success: true, task_id: "one", data: tracks } };
  for (const finished_at of [undefined, null, "1700000000", NaN, Infinity]) {
    const pending = taskResult({ ...base, finished_at });
    assert.equal(pending.status, "processing");
    assert.equal(pending.finished, false);
  }
  assert.equal(taskResult({ ...base, finished_at: 1700000000 }).status, "succeeded");
  const incomplete = taskResult({ ...base, finished_at: 1700000000,
    response: { ...base.response, data: [tracks[0]] } });
  assert.equal(incomplete.status, "failed");
  assert.equal(incomplete.error.code, "incomplete_result");
  assert.equal(incomplete.data[0].audio_url, tracks[0].audio_url);
  const upload = taskResult({ ...base, finished_at: 1700000000, request: { action: "upload" },
    response: { ...base.response, data: [tracks[0]] } });
  assert.equal(upload.status, "succeeded");
  const lyrics = taskResult({ id: "lyrics", type: "lyrics", state: "succeeded", finished_at: 1700000000,
    response: { success: true, data: [{ title: "Home", text: "Words" }] } });
  assert.equal(lyrics.status, "succeeded");
  const asset = taskResult({ id: "asset", type: "assets", state: "succeeded", finished_at: 1700000000,
    response: { success: true, data: { id: "asset-id", type: "midi" } } });
  assert.equal(asset.status, "succeeded");
});

test("partial failure keeps delivered tracks and submission-unknown remains pending", () => {
  const partial = taskResult({ id: "one", type: "audios", state: "partial_failed",
    response: { success: false, error: { code: "partial" }, data: [{ state: "succeeded", audio_url: "https://example.com/one.mp3" }] } });
  assert.equal(partial.status, "partial_failed");
  assert.equal(partial.finished, true);
  assert.equal(partial.successful, false);
  assert.equal(partial.data.length, 1);
  const unknown = taskResult({ id: "one", state: "submission_unknown", response: { success: false, data: [] } });
  assert.equal(unknown.status, "submission_unknown");
  assert.equal(unknown.finished, false);
  const error = taskResult({ id: "one", error: { code: "failed" } });
  assert.equal(error.status, "failed");
  assert.equal(error.error.code, "failed");
});

test("synchronous lyrics and asset responses remain supported without a task finish timestamp", async () => {
  const lyrics = context({ resource: "lyrics", operation: "create", prompt: "Home" },
    { success: true, task_id: "lyric", status: "succeeded", data: [{ title: "Home", text: "Words" }] });
  assert.equal((await new AceMusic().execute.call(lyrics.ctx))[0][0].json.status, "succeeded");
  const asset = context({ resource: "asset", operation: "upload", assetType: "midi", assetUrl: "https://example.com/a.mid" },
    { success: true, task_id: "asset", status: "succeeded", data: { id: "asset-id", type: "midi" } });
  assert.equal((await new AceMusic().execute.call(asset.ctx))[0][0].json.data.id, "asset-id");
  const invalid = context({ resource: "lyrics", operation: "create", prompt: "Home" },
    { success: true, task_id: "lyric", status: "succeeded", data: [] });
  assert.equal((await new AceMusic().execute.call(invalid.ctx))[0][0].json.error.code, "incomplete_result");
});

test("task queries reject wrong or duplicate IDs in simplified and raw modes", async () => {
  for (const record of [
    { id: "other", response: { task_id: "other" } },
    { id: "requested", response: { task_id: "other" } },
    { id: "requested", task_id: "other" },
  ]) {
    for (const simplify of [true, false]) {
      const { ctx } = context({ resource: "task", operation: "get", taskId: "requested", simplify }, record);
      await assert.rejects(new AceMusic().execute.call(ctx), /different task ID/);
    }
  }
  const duplicate = context({ resource: "task", operation: "getMany", taskIds: "a,b" },
    { items: [{ id: "a" }, { id: "a" }] }, 1, true);
  const items = (await new AceMusic().execute.call(duplicate.ctx))[0];
  assert.equal(items.length, 1);
  assert.match(items[0].json.error, /duplicate task/);
  const uuid = "abcdef12-3456-7890-abcd-ef1234567890";
  const raw = { id: uuid, state: "processing", request: { prompt: "fixture" }, response: { task_id: uuid.toUpperCase() } };
  const matching = context({ resource: "task", operation: "get", taskId: uuid.toUpperCase(), simplify: false }, raw);
  assert.deepEqual((await new AceMusic().execute.call(matching.ctx))[0][0].json, raw);
});

test("custom mode requires a nonempty title before calling the API", async () => {
  for (const title of [undefined, "", "   "]) {
    const { ctx, calls } = context(
      {
        resource: "audio",
        operation: "create",
        prompt: "[Verse] Home",
        model: "acemusic-v1.1",
        custom: true,
        title,
        style: "folk",
      },
      { task_id: "one" },
    );
    await assert.rejects(new AceMusic().execute.call(ctx), /Title/);
    assert.equal(calls.length, 0);
  }
  const field = new AceMusic().description.properties.find(
    (property) => property.name === "title",
  );
  assert.equal(field.required, true);
});

test("workflow pending branch queries original ID without resubmitting", () => {
  const workflow = require("../examples/generate-wait-get.json");
  const create = workflow.nodes.filter(
    (node) =>
      node.type.endsWith(".aceMusic") && node.parameters.operation === "create",
  );
  assert.equal(create.length, 1);
  const lookup = workflow.nodes.find(
    (node) => node.name === "Get original task",
  );
  assert.match(lookup.parameters.taskId, /Create once/);
  assert.equal(
    workflow.connections["Task finished"].main[1][0].node,
    "Wait before query",
  );
  assert.equal(
    workflow.connections["Wait before query"].main[0][0].node,
    "Get original task",
  );
});

test("compiled credential icon resolves inside the package", () => {
  const fs = require("node:fs"),
    path = require("node:path");
  const credential = new AceDataAceMusicApi();
  const icon = path.resolve(
    __dirname,
    "../dist/credentials",
    credential.icon.replace(/^file:/, ""),
  );
  assert.ok(fs.existsSync(icon));
});

test("build asset verifier rejects changed or non-PNG brand bytes", async () => {
  const { createHash } = require("node:crypto");
  const { verifyIcon } = await import("../scripts/fetch-brand-assets.mjs");
  const data = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10, 1]);
  const digest = createHash("sha256").update(data).digest("hex");
  assert.deepEqual(verifyIcon(data, digest), data);
  assert.throws(() => verifyIcon(data, "0".repeat(64)), /SHA256/);
  assert.throws(() => verifyIcon(Buffer.from("html"), digest), /PNG/);
});

test("explicit upload imports once without generation fields", async () => {
  const { ctx, calls } = context(
    {
      resource: "audio",
      operation: "upload",
      audioUrl: "https://example.com/owned.mp3",
      uploadName: "Original",
      anchorAudioId: "audio-anchor",
    },
    { task_id: "upload-one" },
  );
  const result = await new AceMusic().execute.call(ctx);
  assert.equal(calls.length, 1);
  assert.deepEqual(calls[0].body, {
    action: "upload",
    audio_url: "https://example.com/owned.mp3",
    name: "Original",
    audio_id: "audio-anchor",
    async: true,
  });
  assert.equal(result[0][0].json.taskId, "upload-one");
});

test("reference operations map public IDs with no implicit import", async () => {
  for (const [operation, reference] of [
    ["cover", { audioId: "audio-a" }],
    ["mashup", { mashupAudioIds: "audio-a, audio-b" }],
  ]) {
    const { ctx, calls } = context(
      {
        resource: "audio",
        operation,
        referenceLyric: "[Verse] Original",
        referenceStyle: "Folk",
        ...reference,
      },
      { task_id: "one" },
    );
    await new AceMusic().execute.call(ctx);
    assert.equal(calls.length, 1);
    assert.equal(calls[0].body.action, operation);
    assert.equal(calls[0].body.model, "acemusic-v1.1");
    assert.equal(calls[0].body.audio_influence, 60);
    assert.equal(calls[0].body.lyric, "[Verse] Original");
    assert.equal(calls[0].body.title, undefined);
    assert.equal(calls[0].body.custom, undefined);
    if (operation === "cover") assert.equal(calls[0].body.audio_id, "audio-a");
    else
      assert.deepEqual(calls[0].body.mashup_audio_ids, ["audio-a", "audio-b"]);
  }
});

test("invalid references never submit any request", async () => {
  for (const parameters of [
    { operation: "upload", audioUrl: "http://example.com/audio.mp3" },
    { operation: "mashup", mashupAudioIds: "a,a" },
    { operation: "cover", audioId: "a", audioInfluence: 0 },
  ]) {
    const { ctx, calls } = context(
      {
        resource: "audio",
        referenceLyric: "Original",
        referenceStyle: "Folk",
        ...parameters,
      },
      {},
    );
    await assert.rejects(new AceMusic().execute.call(ctx));
    assert.equal(calls.length, 0);
  }
});

test("new nodes use default model without requiring an optional field", async () => {
  const { ctx, calls } = context(
    { resource: "audio", operation: "create", prompt: "Warm folk song" },
    { task_id: "one" },
    1.1,
  );
  await new AceMusic().execute.call(ctx);
  assert.equal(calls.length, 1);
  assert.equal(calls[0].body.model, "acemusic-v1.1");
});

test("new Additional Fields preserve the legacy API payloads", async () => {
  const cases = [
    [
      { resource: "audio", operation: "create", prompt: "Warm folk song" },
      { model: "acemusic-v1" },
    ],
    [
      { resource: "lyrics", operation: "create", prompt: "Home" },
      { lyricsStyle: "Folk" },
    ],
    [
      {
        resource: "audio",
        operation: "upload",
        audioUrl: "https://example.com/owned.mp3",
      },
      { uploadName: "Original", anchorAudioId: "anchor-one" },
    ],
    [
      {
        resource: "audio",
        operation: "cover",
        audioId: "audio-one",
        referenceLyric: "Home",
        referenceStyle: "Folk",
      },
      { referenceTitle: "Home", audioInfluence: 75 },
    ],
  ];
  for (const [required, options] of cases) {
    const oldNode = context({ ...required, ...options }, { task_id: "one" });
    const newNode = context(
      { ...required, additionalFields: options },
      { task_id: "one" },
      1.1,
    );
    await new AceMusic().execute.call(oldNode.ctx);
    await new AceMusic().execute.call(newNode.ctx);
    assert.deepEqual(newNode.calls, oldNode.calls);
  }
});

test("n8n displays optional fields in the collection only on new nodes", () => {
  const { NodeHelpers } = require("n8n-workflow");
  const description = new AceMusic().description;
  const values = { resource: "audio", operation: "create", custom: false };
  const visible = (typeVersion) =>
    description.properties
      .filter((field) =>
        NodeHelpers.displayParameter(
          values,
          field,
          { typeVersion },
          description,
        ),
      )
      .map((field) => field.name);
  assert.equal(visible(1).includes("model"), true);
  assert.equal(visible(1).includes("additionalFields"), false);
  assert.equal(visible(1.1).includes("model"), false);
  assert.equal(visible(1.1).includes("additionalFields"), true);
  const collection = description.properties.find(
    (field) => field.name === "additionalFields",
  );
  const shown = collection.options.filter((field) =>
    NodeHelpers.displayParameter(
      {},
      field,
      { typeVersion: 1.1 },
      description,
      values,
    ),
  );
  assert.deepEqual(
    shown.map((field) => field.name),
    ["callbackUrl", "idempotencyKey", "model", "referenceAssetId", "referenceAssetType"],
  );
});

test("reference assets use the assets endpoint and the original idea action", async () => {
  const cases = [
    [
      {
        resource: "asset",
        operation: "upload",
        assetUrl: "https://example.com/song.mid",
        assetType: "midi",
      },
      { task_id: "job" },
      "/acemusic/assets",
      {
        action: "upload",
        url: "https://example.com/song.mid",
        type: "midi",
        async: true,
      },
    ],
    [
      { resource: "asset", operation: "get", assetId: "a" },
      { success: true, data: { id: "a" } },
      "/acemusic/assets",
      { action: "retrieve", id: "a" },
    ],
    [
      { resource: "asset", operation: "getMany", assetFilter: "image" },
      { items: [], count: 0 },
      "/acemusic/assets",
      { action: "retrieve", type: "image", page: 1, page_size: 20 },
    ],
    [
      {
        resource: "audio",
        operation: "create",
        prompt: "Music",
        additionalFields: {
          referenceAssetId: "a",
          referenceAssetType: "image",
        },
      },
      { task_id: "song" },
      "/acemusic/audios",
      {
        action: "generate",
        custom: false,
        model: "acemusic-v1.1",
        async: true,
        prompt: "Music",
        asset_id: "a",
        asset_type: "image",
      },
    ],
  ];
  for (const [parameters, response, path, expected] of cases) {
    const { ctx, calls } = context(parameters, response, 1.1);
    await new AceMusic().execute.call(ctx);
    assert.deepEqual(
      calls.map((x) => [x.url, x.body]),
      [["https://api.acedata.cloud" + path, expected]],
    );
  }
});

test("task history retrieves one filtered page and preserves task results", async () => {
  const completed = {
    id: "song-one", type: "audios", state: "succeeded", finished_at: 1700000010,
    request: { action: "generate" },
    response: { success: true, task_id: "song-one", data: [
      { state: "succeeded", audio_url: "https://example.com/one.mp3" },
      { state: "succeeded", audio_url: "https://example.com/two.mp3" },
    ] },
  };
  const pending = { id: "song-two", type: "audios", state: "processing", response: { task_id: "song-two" } };
  const parameters = {
    resource: "task", operation: "history", taskPage: 2, taskPageSize: 20,
    taskFilters: { type: "audios", createdAtMin: 0, createdAtMax: 1700000020 },
  };
  const response = { items: [completed, pending], count: 25 };
  for (const simplify of [true, false]) {
    const { ctx, calls } = context({ ...parameters, simplify }, response, 1.1);
    const result = (await new AceMusic().execute.call(ctx))[0].map((item) => item.json);
    assert.equal(calls.length, 1);
    assert.deepEqual(calls[0].body, {
      action: "list", page: 2, page_size: 20, type: "audios",
      created_at_min: 0, created_at_max: 1700000020,
    });
    if (simplify) {
      assert.equal(result[0].status, "succeeded");
      assert.equal(result[1].status, "processing");
    } else assert.deepEqual(result, [completed, pending]);
  }
  const empty = context({ resource: "task", operation: "history" }, { items: [], count: 0 }, 1.1);
  assert.deepEqual((await new AceMusic().execute.call(empty.ctx))[0], []);
  assert.deepEqual(empty.calls[0].body, { action: "list", page: 1, page_size: 20 });
});

test("invalid task history filters stop before the network", async () => {
  for (const extra of [
    { taskPage: 0 }, { taskPage: 1.5 }, { taskPageSize: 101 },
    { taskPage: 102, taskPageSize: 100 },
    { taskFilters: { type: "assets" } },
    { taskFilters: { createdAtMin: -1 } },
    { taskFilters: { createdAtMax: Infinity } },
    { taskFilters: { createdAtMin: 20, createdAtMax: 10 } },
  ]) {
    const { ctx, calls } = context({ resource: "task", operation: "history", ...extra }, {}, 1.1);
    await assert.rejects(new AceMusic().execute.call(ctx));
    assert.equal(calls.length, 0);
  }
});

test("task history rejects inconsistent and duplicate returned identities", async () => {
  for (const items of [
    [{ id: "one", response: { task_id: "other" } }],
    [{ id: "one" }, { id: "one" }],
    [{ state: "processing" }],
  ]) {
    const { ctx, calls } = context({ resource: "task", operation: "history" }, { items }, 1.1);
    await assert.rejects(new AceMusic().execute.call(ctx));
    assert.equal(calls.length, 1);
  }
});

test("audio and asset submissions send explicit callback and idempotency options", async () => {
  const options = { callbackUrl: "https://example.com/hook?source=n8n", idempotencyKey: "same-job-42" };
  const cases = [
    [{ resource: "audio", operation: "create", prompt: "A song" }, "/acemusic/audios", undefined],
    [{ resource: "asset", operation: "upload", assetType: "midi", assetUrl: "https://example.com/a.mid" }, "/acemusic/assets", "Piano"],
  ];
  for (const [parameters, path, assetName] of cases) {
    const fields = { ...options, ...(assetName ? { assetName } : {}) };
    const legacy = context({ ...parameters, ...fields }, { task_id: "task" }, 1);
    const current = context({ ...parameters, additionalFields: fields }, { task_id: "task" }, 1.1);
    for (const item of [legacy, current]) {
      await new AceMusic().execute.call(item.ctx);
      assert.equal(item.calls.length, 1);
      assert.equal(item.calls[0].url, "https://api.acedata.cloud" + path);
      assert.equal(item.calls[0].headers["Idempotency-Key"], options.idempotencyKey);
      assert.equal(item.calls[0].body.callback_url, options.callbackUrl);
      if (assetName) assert.equal(item.calls[0].body.name, assetName);
    }
    assert.deepEqual(current.calls, legacy.calls);
  }
});

test("invalid submission options never create a task", async () => {
  for (const additionalFields of [
    { idempotencyKey: "has space" }, { idempotencyKey: "é" },
    { idempotencyKey: "x".repeat(129) }, { idempotencyKey: "line\nbreak" },
    { callbackUrl: "http://example.com/hook" }, { callbackUrl: "https://user:pass@example.com/" },
    { callbackUrl: "https://example.com/#fragment" }, { callbackUrl: "not-a-url" },
  ]) {
    const { ctx, calls } = context({ resource: "audio", operation: "create", prompt: "A song", additionalFields }, {}, 1.1);
    await assert.rejects(new AceMusic().execute.call(ctx));
    assert.equal(calls.length, 0);
  }
});

test("idempotent replay exposes a terminal result without losing partial tracks", async () => {
  const tracks = [
    { state: "succeeded", audio_url: "https://example.com/one.mp3" },
    { state: "succeeded", audio_url: "https://example.com/two.mp3" },
  ];
  const parameters = { resource: "audio", operation: "create", prompt: "A song", additionalFields: { idempotencyKey: "same-job" } };
  const cases = [
    [{ success: true, status: "succeeded", task_id: "one", data: tracks }, "succeeded", true, 2],
    [{ success: true, status: "succeeded", task_id: "one", data: tracks.slice(0, 1) }, "failed", false, 1],
    [{ success: false, status: "partial_failed", task_id: "one", data: tracks.slice(0, 1), error: { code: "partial" } }, "partial_failed", false, 1],
  ];
  for (const [response, status, successful, length] of cases) {
    const simplified = context(parameters, response, 1.1);
    const value = (await new AceMusic().execute.call(simplified.ctx))[0][0].json;
    assert.equal(value.status, status);
    assert.equal(value.finished, true);
    assert.equal(value.successful, successful);
    assert.equal(value.data.length, length);
    const raw = context({ ...parameters, simplify: false }, response, 1.1);
    assert.deepEqual((await new AceMusic().execute.call(raw.ctx))[0][0].json, response);
  }
  const unknown = context(parameters, { task_id: "one", status: "submission_unknown" }, 1.1);
  const value = (await new AceMusic().execute.call(unknown.ctx))[0][0].json;
  assert.equal(value.status, "submission_unknown");
  assert.equal(value.finished, false);
  assert.equal(unknown.calls.length, 1);
});

test("an immediate false success flag cannot be reported as successful", () => {
  const data = [{ text: "Words" }];
  assert.equal(immediateResult({ status: "succeeded", success: false, data }, "lyrics").successful, false);
  const processing = immediateResult({ status: "processing", success: false, data }, "lyrics");
  assert.equal(processing.finished, false);
  assert.equal(processing.status, "processing");
});

test("asset upload options appear only for upload and history filters only for history", () => {
  const { NodeHelpers } = require("n8n-workflow");
  const description = new AceMusic().description;
  const visible = (values) => description.properties.filter((field) =>
    NodeHelpers.displayParameter(values, field, { typeVersion: 1.1 }, description));
  const upload = { resource: "asset", operation: "upload" };
  const assetFields = visible(upload).find((field) => field.name === "additionalFields");
  assert.deepEqual(assetFields.options.filter((field) =>
    NodeHelpers.displayParameter({}, field, { typeVersion: 1.1 }, description, upload)).map((field) => field.name),
    ["assetName", "callbackUrl", "idempotencyKey"]);
  assert.equal(visible({ resource: "asset", operation: "get" }).some((field) => field.name === "additionalFields"), false);
  assert.equal(visible({ resource: "task", operation: "get" }).some((field) => field.name === "taskFilters"), false);
  assert.equal(visible({ resource: "task", operation: "history" }).some((field) => field.name === "taskFilters"), true);
});

test("lyrics request allows the service's synchronous wait budget", async () => {
  const { ctx, calls } = context({ resource: "lyrics", operation: "create", prompt: "Home" },
    { success: true, task_id: "lyric", data: [{ text: "Words" }] }, 1.1);
  await new AceMusic().execute.call(ctx);
  assert.equal(calls[0].timeout, 100000);
});
