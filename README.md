# ACE Music for n8n

Create songs from an idea or custom lyrics, generate lyric drafts, and query the original task. This package integrates only the ACE Music API, maintained by Ace Data Cloud, using one node and one credential. It does not bundle other model services.

## Installation

In a self-hosted n8n instance, open **Settings → Community Nodes → Install** and enter `@acedatacloud/n8n-nodes-acemusic`. The package is published on npm. n8n Cloud discovery requires separate verification by n8n; npm availability does not imply that approval.

## Credentials

Acquire ACE Music or an authorized global application at [Ace Data Cloud](https://platform.acedata.cloud/console/applications?utm_source=npm&utm_medium=referral&utm_campaign=evergreen). If the General Application card has no key, select **Create API Key**, then copy the key shown. For a dedicated application, open **Keys** to copy or create a key. Paste the API token without the Bearer prefix. The credential test only queries one task page and creates no music.

Use the copy button marked **1**, or **Manage Keys** marked **2** to create a separate key.

![Copy an application API key or open Manage Keys](https://raw.githubusercontent.com/AceDataCloud/SunoDify/8d3d03570e73324220f111f7fe343da0792a8071/_assets/tutorial/get-api-key-en.png)

## Use the node

Choose Audio → Create. The default model is `acemusic-v1.1`; choose **Additional Fields → Model** to use `acemusic-v1`. Idea mode accepts a prompt; Custom Lyrics uses Prompt as lyrics and requires both Style and Title. Optional lyric style, upload details, reference title and audio influence also appear under **Additional Fields** for the corresponding operation. Existing version 1 nodes keep their original fields and behavior; newly added nodes use version 1.1. The create operation submits once and returns a task ID. Use Task → Get or Get Many after a Wait node, and continue querying that same ID until `finished` is true. Do not retry Create because a task is processing or a request times out.

Lyrics → Create returns an editable title/text draft. It is a separately billed operation and may return a task ID for later retrieval if processing takes longer.

Task → Get History returns one page of your audio and lyric tasks, newest first. Choose Page and Page Size (1–100), and use Filters to select a task type or inclusive creation-time bounds in Unix seconds. The resulting page offset cannot exceed 10,000. Each returned n8n item is one task; set Simplify off to retain its raw record. Reference-asset history remains under Asset → Get Many.

One complete two-track group is charged once; final failed or partial groups are free. Queries are free, require authorization, and remain available at zero balance. Inspect `successful`, `status`, `error` and `data` before downloading completed audio. Audio → Upload imports one MP3 track from a public HTTPS MP3 URL as a separate priced operation; optional Name and Anchor Audio ID preserve an existing owned source for later reference use. Wait for its task to succeed before using the returned platform audio ID. Upload never creates a cover implicitly.

Simplified task results report success only after a numeric completion time and the expected result: two audio tracks for generate, cover or mashup, one track for upload, lyric text, or an imported asset ID and type. A processing result can contain partial data without being finished. `partial_failed` remains a terminal failure while retaining any completed tracks in `data`. Task queries reject mismatched or duplicate task IDs; matching raw responses remain unchanged.

Audio → Cover uses one successful caller-owned platform audio ID; Audio → Mashup uses exactly two distinct compatible owned audio IDs. Both use `acemusic-v1.1`, require Lyrics and Style, and accept optional Title and Audio Influence 1–100 (default 60). Use the track ID in the task data, not its group task ID. The service validates ownership and reference compatibility. If sources are rejected, report the error without automatically importing or substituting them. Complete two-track reference generations are billed once; failed imports and failed/partial generation groups are free under current service rules. The ACE Music API currently does not offer extension, stem separation, or voice parameters.

Audio operations and Asset → Upload accept an optional public HTTPS Callback URL and Idempotency Key under **Additional Fields**. A key must be 1–128 visible ASCII characters without spaces. Save it before submitting: use the same key and unchanged request for recovery of the same operation, and a new key for an intentional new creation. A replay can return the original completed result, including a partial failure with delivered tracks. The node does not automatically resubmit after an ambiguous response; retain the original task ID and key for recovery.

## Reference assets

Asset → Upload imports an enabled MIDI, image or video type and accepts an optional Asset Name. Check the original task ID until it succeeds, then use its `data.id` and `data.type` in Audio → Create → Additional Fields with idea mode and v1.1. Asset → Get reads one asset. Asset → Get Many returns a page of owned assets, optionally filtered by type. Reads are free. Asset import and song generation are separately billed when successfully delivered.

## Development

```sh
npm install --ignore-scripts
npm run build
npm run lint
npm test
npm pack --dry-run
```

See [API documentation](https://platform.acedata.cloud/documents/acemusic?utm_source=npm&utm_medium=referral&utm_campaign=evergreen) and [current pricing](https://platform.acedata.cloud/models?utm_source=npm&utm_medium=referral&utm_campaign=evergreen). Installation is free; generation, lyric creation and audio uploads use the application balance.

Import [the submit → Wait → get-original-task example](examples/generate-wait-get.json), set the ACE Music credential on both ACE Music nodes, and leave the Create node's automatic retry disabled. The pending branch loops only through Wait and Get. The example has a 15-minute execution timeout; retain the original task ID to resume a slow job.

The source includes the official ACE Music icons from the immutable CDN asset in `brand-assets.json`. `npm run build` verifies their SHA256 and packages them into `dist`. Keeping the same icons in source also lets n8n validate the attested GitHub source before running a build.
