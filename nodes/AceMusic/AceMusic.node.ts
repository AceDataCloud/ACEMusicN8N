import { NodeConnectionTypes, NodeOperationError } from "n8n-workflow";
import type {
  IDataObject,
  IExecuteFunctions,
  INodeExecutionData,
  INodeType,
  INodeTypeDescription,
} from "n8n-workflow";
import {
  failure,
  immediateResult,
  object,
  output,
  request,
  requiredText,
  sameTaskId,
  submissionResult,
  taskResult,
} from "./helpers";
import { properties } from "./properties";

export class AceMusic implements INodeType {
  description: INodeTypeDescription = {
    displayName: "ACE Music",
    name: "aceMusic",
    icon: { light: "file:icon.png", dark: "file:icon.dark.png" },
    group: ["transform"],
    version: [1, 1.1],
    subtitle: '={{$parameter["operation"] + ": " + $parameter["resource"]}}',
    description:
      "Create ACE Music songs and lyrics, then retrieve the same task through Ace Data Cloud",
    defaults: { name: "ACE Music" },
    inputs: [NodeConnectionTypes.Main],
    outputs: [NodeConnectionTypes.Main],
    usableAsTool: true,
    credentials: [{ name: "aceDataAceMusicApi", required: true }],
    codex: {
      alias: ["ace music", "acemusic", "music generation"],
      categories: ["Marketing & Content"],
      resources: {
        primaryDocumentation: [
          {
            url: "https://github.com/AceDataCloud/ACEMusicN8N#use-the-node",
          },
        ],
        credentialDocumentation: [
          {
            url: "https://github.com/AceDataCloud/ACEMusicN8N#credentials",
          },
        ],
      },
    },
    properties,
  };

  async execute(this: IExecuteFunctions): Promise<INodeExecutionData[][]> {
    const items = this.getInputData();
    const result: INodeExecutionData[] = [];
    for (let index = 0; index < items.length; index++) {
      try {
        const additionalFields =
          this.getNode().typeVersion >= 1.1
            ? (this.getNodeParameter(
                "additionalFields",
                index,
                {},
              ) as IDataObject)
            : null;
        const optional = (name: string, fallback: string | number) =>
          additionalFields
            ? (additionalFields[name] ?? fallback)
            : this.getNodeParameter(name, index, fallback);
        const resource = this.getNodeParameter("resource", index) as string;
        const operation = this.getNodeParameter("operation", index) as string;
        const simplify = this.getNodeParameter(
          "simplify",
          index,
          true,
        ) as boolean;
        if (resource === "asset") {
          let body: IDataObject;
          if (operation === "upload") {
            const url = new URL(
              requiredText(
                this.getNodeParameter("assetUrl", index),
                "File URL",
              ),
            );
            if (
              url.protocol !== "https:" ||
              url.username ||
              url.password ||
              url.hash
            )
              throw new NodeOperationError(
                this.getNode(),
                "Provide a public HTTPS file URL",
              );
            body = {
              action: "upload",
              type: this.getNodeParameter("assetType", index),
              url: url.href,
              async: true,
            };
          } else if (operation === "get") {
            body = {
              action: "retrieve",
              id: requiredText(
                this.getNodeParameter("assetId", index),
                "Asset ID",
              ),
            };
          } else if (operation === "getMany") {
            const filter = this.getNodeParameter("assetFilter", index, "");
            body = {
              action: "retrieve",
              page: this.getNodeParameter("assetPage", index, 1),
              page_size: this.getNodeParameter("assetPageSize", index, 20),
              ...(filter ? { type: filter } : {}),
            };
          } else
            throw new NodeOperationError(
              this.getNode(),
              "Select a supported asset operation",
            );
          const response = await request(
            this,
            "aceDataAceMusicApi",
            "/acemusic/assets",
            body,
          );
          if (!simplify) result.push(...output(this, [response], index));
          else if (operation === "getMany") {
            if (!Array.isArray(response.items))
              throw new NodeOperationError(
                this.getNode(),
                "Expected an asset page",
              );
            result.push(...output(this, response.items.map(object), index));
          } else if (operation === "get")
            result.push(...output(this, [object(response.data)], index));
          else
            result.push(
              ...output(
                this,
                [
                  response.data
                    ? immediateResult(response, "assets")
                    : submissionResult(response),
                ],
                index,
              ),
            );
        } else if (resource === "task") {
          let body: IDataObject;
          let requestedIds: string[];
          if (operation === "get") {
            requestedIds = [requiredText(this.getNodeParameter("taskId", index), "Task ID")];
            body = {
              action: "retrieve",
              id: requestedIds[0],
            };
          } else if (operation === "getMany") {
            const ids = requiredText(
              this.getNodeParameter("taskIds", index),
              "Task IDs",
            )
              .split(",")
              .map((id) => id.trim())
              .filter(Boolean);
            if (!ids.length || ids.length > 100)
              throw new NodeOperationError(
                this.getNode(),
                "Provide between 1 and 100 task IDs",
              );
            requestedIds = ids;
            body = { action: "retrieve_batch", ids };
          } else {
            throw new NodeOperationError(
              this.getNode(),
              "Select a supported task operation",
            );
          }
          const response = await request(
            this,
            "aceDataAceMusicApi",
            "/acemusic/tasks",
            body,
          );
          const records = operation === "getMany" ? response.items : [response];
          if (!Array.isArray(records))
            throw new NodeOperationError(
              this.getNode(),
              "The service returned an unexpected task list",
            );
          const valid = records.map((record) => object(record));
          const seen: string[] = [];
          for (const record of valid) {
            const id = record.id ?? record.task_id;
            if (typeof id !== "string" || !id.trim())
              throw new NodeOperationError(this.getNode(), "The task was not found. Check the task ID and service credential");
            const responseId = object(record.response).task_id;
            const ids = [record.task_id, responseId].filter((value) => value != null);
            if (!requestedIds.some((requested) => sameTaskId(requested, id)) ||
              ids.some((value) => typeof value !== "string" || !sameTaskId(id, value)))
              throw new NodeOperationError(this.getNode(), "The service returned a different task ID");
            if (seen.some((previous) => sameTaskId(previous, id)))
              throw new NodeOperationError(this.getNode(), "The service returned a duplicate task");
            seen.push(id);
          }
          result.push(
            ...output(
              this,
              valid.map((record) => (simplify ? taskResult(record) : record)),
              index,
            ),
          );
        } else {
          if (resource === "lyrics" && operation !== "create")
            throw new NodeOperationError(
              this.getNode(),
              "Select a supported lyrics operation",
            );
          if (resource === "lyrics") {
            const response = await request(
              this,
              "aceDataAceMusicApi",
              "/acemusic/lyrics",
              {
                prompt: requiredText(
                  this.getNodeParameter("prompt", index),
                  "Prompt",
                ),
                ...(String(optional("lyricsStyle", "")).trim()
                  ? {
                      style: String(optional("lyricsStyle", "")).trim(),
                    }
                  : {}),
              },
            );
            result.push(
              ...output(
                this,
                [
                  simplify
                    ? response.data !== undefined
                      ? immediateResult(response, "lyrics")
                      : submissionResult(response)
                    : response,
                ],
                index,
              ),
            );
          } else if (resource === "audio") {
            const body: IDataObject = { async: true };
            if (operation === "create") {
              const prompt = requiredText(
                this.getNodeParameter("prompt", index),
                "Prompt",
              );
              const custom = this.getNodeParameter(
                "custom",
                index,
                false,
              ) as boolean;
              Object.assign(body, {
                action: "generate",
                model: optional("model", "acemusic-v1.1"),
                custom,
              });
              if (custom) {
                body.lyric = prompt;
                body.title = requiredText(
                  this.getNodeParameter("title", index),
                  "Title",
                );
                body.style = requiredText(
                  this.getNodeParameter("style", index),
                  "Style",
                );
              } else {
                body.prompt = prompt;
                const id = String(optional("referenceAssetId", "")).trim();
                const type = optional("referenceAssetType", "");
                if (id || type) {
                  if (
                    !id ||
                    !["midi", "image", "video"].includes(String(type)) ||
                    body.model !== "acemusic-v1.1"
                  )
                    throw new NodeOperationError(
                      this.getNode(),
                      "Select an asset ID and type with ACE Music v1.1",
                    );
                  Object.assign(body, { asset_id: id, asset_type: type });
                }
              }
            } else if (operation === "upload") {
              const audioUrl = requiredText(
                this.getNodeParameter("audioUrl", index),
                "Audio URL",
              );
              const parsed = new URL(audioUrl);
              if (
                parsed.protocol !== "https:" ||
                parsed.username ||
                parsed.password
              )
                throw new NodeOperationError(
                  this.getNode(),
                  "A public HTTPS MP3 URL without credentials is required",
                );
              Object.assign(body, { action: "upload", audio_url: audioUrl });
              const name = String(optional("uploadName", "")).trim();
              const anchor = String(optional("anchorAudioId", "")).trim();
              if (name) body.name = name;
              if (anchor) body.audio_id = anchor;
            } else if (["cover", "mashup"].includes(operation)) {
              const influence = optional("audioInfluence", 60) as number;
              if (
                !Number.isFinite(influence) ||
                influence < 1 ||
                influence > 100
              )
                throw new NodeOperationError(
                  this.getNode(),
                  "Audio Influence must be a number from 1 to 100",
                );
              Object.assign(body, {
                action: operation,
                model: "acemusic-v1.1",
                lyric: requiredText(
                  this.getNodeParameter("referenceLyric", index),
                  "Lyrics",
                ),
                style: requiredText(
                  this.getNodeParameter("referenceStyle", index),
                  "Style",
                ),
                audio_influence: influence,
              });
              const title = String(optional("referenceTitle", "")).trim();
              if (title) body.title = title;
              if (operation === "cover")
                body.audio_id = requiredText(
                  this.getNodeParameter("audioId", index),
                  "Audio ID",
                );
              else {
                const ids = requiredText(
                  this.getNodeParameter("mashupAudioIds", index),
                  "Audio IDs",
                )
                  .split(",")
                  .map((id) => id.trim())
                  .filter(Boolean);
                if (ids.length !== 2 || new Set(ids).size !== 2)
                  throw new NodeOperationError(
                    this.getNode(),
                    "Provide exactly two distinct platform audio IDs",
                  );
                body.mashup_audio_ids = ids;
              }
            } else
              throw new NodeOperationError(
                this.getNode(),
                "Select a supported audio operation",
              );
            const response = await request(
              this,
              "aceDataAceMusicApi",
              "/acemusic/audios",
              body,
            );
            const normalized = submissionResult(response);
            result.push(
              ...output(this, [simplify ? normalized : response], index),
            );
          } else {
            throw new NodeOperationError(
              this.getNode(),
              "Select a supported resource",
            );
          }
        }
      } catch (error) {
        result.push(failure(this, error, index));
      }
    }
    return [result];
  }
}
