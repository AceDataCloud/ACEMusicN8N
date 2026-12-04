import type { INodeProperties } from "n8n-workflow";

const assetTypes = [
  { name: "Image", value: "image" },
  { name: "MIDI", value: "midi" },
  { name: "Video", value: "video" },
];
const fields: INodeProperties[] = [
  {
    displayName: "Resource",
    name: "resource",
    type: "options",
    default: "audio",
    noDataExpression: true,
    options: [
      { name: "Asset", value: "asset" },
      {
        name: "Audio",
        value: "audio",
      },
      {
        name: "Lyric",
        value: "lyrics",
      },
      {
        name: "Task",
        value: "task",
      },
    ],
  },
  {
    displayName: "Operation",
    name: "operation",
    type: "options",
    default: "upload",
    noDataExpression: true,
    displayOptions: { show: { resource: ["asset"] } },
    options: [
      {
        name: "Get",
        value: "get",
        description: "Retrieve one owned reference asset",
        action: "Get a reference asset",
      },
      {
        name: "Get Many",
        value: "getMany",
        description: "Retrieve one page of owned reference assets",
        action: "Get many reference assets",
      },
      {
        name: "Upload",
        value: "upload",
        description: "Import a MIDI, image, or video reference",
        action: "Upload a reference asset",
      },
    ],
  },
  {
    displayName: "Asset Type",
    name: "assetType",
    type: "options",
    default: "midi",
    options: assetTypes,
    displayOptions: { show: { resource: ["asset"], operation: ["upload"] } },
  },
  {
    displayName: "File URL",
    name: "assetUrl",
    type: "string",
    required: true,
    default: "",
    displayOptions: { show: { resource: ["asset"], operation: ["upload"] } },
    description: "Public HTTPS URL for the selected file type",
  },
  {
    displayName: "Asset Name",
    name: "assetName",
    type: "string",
    default: "",
    displayOptions: { show: { resource: ["asset"], operation: ["upload"] } },
    description: "Optional display name for the imported reference asset",
  },
  {
    displayName: "Asset ID",
    name: "assetId",
    type: "string",
    required: true,
    default: "",
    displayOptions: { show: { resource: ["asset"], operation: ["get"] } },
  },
  {
    displayName: "Type Filter",
    name: "assetFilter",
    type: "options",
    default: "",
    options: [{ name: "All", value: "" }, ...assetTypes],
    displayOptions: { show: { resource: ["asset"], operation: ["getMany"] } },
  },
  {
    displayName: "Page",
    name: "assetPage",
    type: "number",
    default: 1,
    typeOptions: { minValue: 1 },
    displayOptions: { show: { resource: ["asset"], operation: ["getMany"] } },
  },
  {
    displayName: "Page Size",
    name: "assetPageSize",
    type: "number",
    default: 20,
    typeOptions: { minValue: 1, maxValue: 100 },
    displayOptions: { show: { resource: ["asset"], operation: ["getMany"] } },
  },
  {
    displayName: "Reference Asset ID",
    name: "referenceAssetId",
    type: "string",
    default: "",
    displayOptions: {
      show: { resource: ["audio"], operation: ["create"], custom: [false] },
    },
    description: "Owned asset ID for idea generation using ACE Music v1.1",
  },
  {
    displayName: "Reference Asset Type",
    name: "referenceAssetType",
    type: "options",
    default: "",
    options: [{ name: "None", value: "" }, ...assetTypes],
    displayOptions: {
      show: { resource: ["audio"], operation: ["create"], custom: [false] },
    },
  },
  {
    displayName: "Operation",
    name: "operation",
    type: "options",
    default: "create",
    noDataExpression: true,
    displayOptions: {
      show: {
        resource: ["audio"],
      },
    },
    options: [
      {
        name: "Create",
        value: "create",
        description: "Create audio through AceDataCloud",
        action: "Create audio",
      },
      {
        name: "Upload",
        value: "upload",
        description: "Import one reference track from a public HTTPS MP3 URL",
        action: "Upload audio",
      },
      {
        name: "Cover",
        value: "cover",
        description: "Create a cover using an owned platform audio ID",
        action: "Create an audio cover",
      },
      {
        name: "Mashup",
        value: "mashup",
        description:
          "Create a mashup using two compatible owned platform audio IDs",
        action: "Create an audio mashup",
      },
    ],
  },
  {
    displayName: "Operation",
    name: "operation",
    type: "options",
    default: "create",
    noDataExpression: true,
    displayOptions: {
      show: {
        resource: ["lyrics"],
      },
    },
    options: [
      {
        name: "Create",
        value: "create",
        description: "Create lyrics through AceDataCloud",
        action: "Create lyrics",
      },
    ],
  },
  {
    displayName: "Operation",
    name: "operation",
    type: "options",
    default: "get",
    noDataExpression: true,
    displayOptions: {
      show: {
        resource: ["task"],
      },
    },
    options: [
      {
        name: "Get",
        value: "get",
        description: "Retrieve an existing task",
        action: "Get a task",
      },
      {
        name: "Get History",
        value: "history",
        description: "Retrieve a page of your audio or lyric task history",
        action: "Get task history",
      },
      {
        name: "Get Many",
        value: "getMany",
        description: "Retrieve existing tasks",
        action: "Get many tasks",
      },
    ],
  },
  {
    displayName: "Task ID",
    name: "taskId",
    type: "string",
    default: "",
    required: true,
    displayOptions: {
      show: {
        resource: ["task"],
        operation: ["get"],
      },
    },
    description: "The task ID returned by Create",
  },
  {
    displayName: "Task IDs",
    name: "taskIds",
    type: "string",
    default: "",
    required: true,
    displayOptions: {
      show: {
        resource: ["task"],
        operation: ["getMany"],
      },
    },
    description: "Comma-separated task IDs, up to 100",
  },
  {
    displayName: "Page",
    name: "taskPage",
    type: "number",
    default: 1,
    typeOptions: { minValue: 1, maxValue: 10001 },
    displayOptions: { show: { resource: ["task"], operation: ["history"] } },
    description: "History page to retrieve, starting at 1",
  },
  {
    displayName: "Page Size",
    name: "taskPageSize",
    type: "number",
    default: 20,
    typeOptions: { minValue: 1, maxValue: 100 },
    displayOptions: { show: { resource: ["task"], operation: ["history"] } },
    description: "Maximum tasks to return on this page",
  },
  {
    displayName: "Filters",
    name: "taskFilters",
    type: "collection",
    placeholder: "Add Filter",
    default: {},
    displayOptions: { show: { resource: ["task"], operation: ["history"] } },
    options: [
      {
        displayName: "Created After",
        name: "createdAtMin",
        type: "number",
        default: 0,
        typeOptions: { minValue: 0 },
        description: "Inclusive creation-time lower bound in Unix seconds",
      },
      {
        displayName: "Created Before",
        name: "createdAtMax",
        type: "number",
        default: 0,
        typeOptions: { minValue: 0 },
        description: "Inclusive creation-time upper bound in Unix seconds",
      },
      {
        displayName: "Task Type",
        name: "type",
        type: "options",
        default: "",
        options: [
          { name: "All", value: "" },
          { name: "Audio", value: "audios" },
          { name: "Lyrics", value: "lyrics" },
        ],
        description: "Audio includes song creation, uploads, covers, and mashups",
      },
    ],
  },
  {
    displayName: "Prompt",
    name: "prompt",
    type: "string",
    default: "",
    required: true,
    typeOptions: {
      rows: 4,
    },
    displayOptions: {
      show: {
        resource: ["audio", "lyrics"],
        operation: ["create"],
      },
    },
    description:
      "Describe your song or lyrics topic. In custom audio mode, enter the lyrics.",
  },
  {
    displayName: "Model",
    name: "model",
    type: "options",
    default: "acemusic-v1.1",
    options: [
      {
        name: "ACE Music v1.1",
        value: "acemusic-v1.1",
      },
      {
        name: "ACE Music V1",
        value: "acemusic-v1",
      },
    ],
    displayOptions: {
      show: {
        resource: ["audio"],
        operation: ["create"],
      },
    },
    description: "The music model to use",
  },
  {
    displayName: "Custom Lyrics",
    name: "custom",
    type: "boolean",
    default: false,
    displayOptions: {
      show: {
        resource: ["audio"],
        operation: ["create"],
      },
    },
    description:
      "Whether to use Prompt as exact lyrics and supply a musical style",
  },
  {
    displayName: "Title",
    name: "title",
    type: "string",
    default: "",
    required: true,
    displayOptions: {
      show: {
        resource: ["audio"],
        operation: ["create"],
        custom: [true],
      },
    },
  },
  {
    displayName: "Style",
    name: "style",
    type: "string",
    default: "",
    required: true,
    displayOptions: {
      show: {
        resource: ["audio"],
        operation: ["create"],
        custom: [true],
      },
    },
    description: "Genre, mood, and instruments",
  },
  {
    displayName: "Lyrics Style",
    name: "lyricsStyle",
    type: "string",
    default: "",
    displayOptions: {
      show: {
        resource: ["lyrics"],
      },
    },
    description: "Optional musical style for the lyric draft",
  },
  {
    displayName: "Audio URL",
    name: "audioUrl",
    type: "string",
    default: "",
    required: true,
    displayOptions: { show: { resource: ["audio"], operation: ["upload"] } },
    description:
      "Public HTTPS MP3 URL you own or may use. This import is separately priced and does not create a cover.",
  },
  {
    displayName: "Name",
    name: "uploadName",
    type: "string",
    default: "",
    displayOptions: { show: { resource: ["audio"], operation: ["upload"] } },
    description: "Optional display name for the imported reference",
  },
  {
    displayName: "Anchor Audio ID",
    name: "anchorAudioId",
    type: "string",
    default: "",
    displayOptions: { show: { resource: ["audio"], operation: ["upload"] } },
    description:
      "Optional successful caller-owned platform audio ID to anchor the import for reference use",
  },
  {
    displayName: "Audio ID",
    name: "audioId",
    type: "string",
    default: "",
    required: true,
    displayOptions: { show: { resource: ["audio"], operation: ["cover"] } },
    description: "A successful caller-owned platform audio ID, not its task ID",
  },
  {
    displayName: "Audio IDs",
    name: "mashupAudioIds",
    type: "string",
    default: "",
    required: true,
    displayOptions: { show: { resource: ["audio"], operation: ["mashup"] } },
    description:
      "Exactly two distinct compatible caller-owned platform audio IDs, separated by a comma",
  },
  {
    displayName: "Lyrics",
    name: "referenceLyric",
    type: "string",
    default: "",
    required: true,
    typeOptions: { rows: 4 },
    displayOptions: {
      show: { resource: ["audio"], operation: ["cover", "mashup"] },
    },
    description:
      "Lyrics for the new songs. Reference actions use ACE Music v1.1.",
  },
  {
    displayName: "Style",
    name: "referenceStyle",
    type: "string",
    default: "",
    required: true,
    displayOptions: {
      show: { resource: ["audio"], operation: ["cover", "mashup"] },
    },
    description: "Musical style for the new songs",
  },
  {
    displayName: "Title",
    name: "referenceTitle",
    type: "string",
    default: "",
    displayOptions: {
      show: { resource: ["audio"], operation: ["cover", "mashup"] },
    },
    description: "Optional title for the new songs",
  },
  {
    displayName: "Audio Influence",
    name: "audioInfluence",
    type: "number",
    default: 60,
    typeOptions: { minValue: 1, maxValue: 100 },
    displayOptions: {
      show: { resource: ["audio"], operation: ["cover", "mashup"] },
    },
    description:
      "Reference influence from 1 to 100. Incompatible references are rejected without automatic upload or replacement.",
  },
  {
    displayName: "Callback URL",
    name: "callbackUrl",
    type: "string",
    default: "",
    displayOptions: {
      show: {
        resource: ["audio", "asset"],
        operation: ["create", "upload", "cover", "mashup"],
      },
    },
    description: "Optional public HTTPS URL to receive the final result",
  },
  {
    displayName: "Idempotency Key",
    name: "idempotencyKey",
    type: "string",
    default: "",
    displayOptions: {
      show: {
        resource: ["audio", "asset"],
        operation: ["create", "upload", "cover", "mashup"],
      },
    },
    description:
      "Optional key for the same submission and body; use a different key for each new creation",
  },
  {
    displayName: "Simplify",
    name: "simplify",
    type: "boolean",
    default: true,
    description: "Whether to return a simplified response instead of raw data",
  },
];

const optionalNames = new Set([
  "assetName",
  "referenceAssetId",
  "referenceAssetType",
  "model",
  "lyricsStyle",
  "uploadName",
  "anchorAudioId",
  "referenceTitle",
  "audioInfluence",
  "callbackUrl",
  "idempotencyKey",
]);

const additionalOptions = fields
  .filter((field) => optionalNames.has(field.name))
  .map((field) => ({
    ...field,
    displayOptions: {
      show: Object.fromEntries(
        Object.entries(field.displayOptions?.show ?? {}).map(
          ([key, value]) => [`/${key}`, value],
        ),
      ),
    },
  }))
  .sort((left, right) => left.displayName.localeCompare(right.displayName));

export const properties: INodeProperties[] = [
  ...fields.map((field) =>
    optionalNames.has(field.name)
      ? {
          ...field,
          displayOptions: {
            show: { ...field.displayOptions?.show, "@version": [1] },
          },
        }
      : field,
  ),
  {
    displayName: "Additional Fields",
    name: "additionalFields",
    type: "collection",
    placeholder: "Add Field",
    default: {},
    displayOptions: {
      show: { "@version": [1.1], resource: ["audio", "lyrics"] },
    },
    options: additionalOptions,
  },
  {
    displayName: "Additional Fields",
    name: "additionalFields",
    type: "collection",
    placeholder: "Add Field",
    default: {},
    displayOptions: {
      show: { "@version": [1.1], resource: ["asset"], operation: ["upload"] },
    },
    options: additionalOptions.filter((field) =>
      ["assetName", "callbackUrl", "idempotencyKey"].includes(field.name),
    ),
  },
];
