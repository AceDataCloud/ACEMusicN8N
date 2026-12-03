import { NodeApiError, NodeOperationError } from "n8n-workflow";
import type {
  IDataObject,
  IExecuteFunctions,
  INodeExecutionData,
  JsonObject,
} from "n8n-workflow";

export function requiredText(value: unknown, name: string): string {
  if (typeof value !== "string" || !value.trim())
    throw new Error(`${name} is required`);
  return value.trim();
}

export function object(value: unknown): IDataObject {
  return value !== null && typeof value === "object" && !Array.isArray(value)
    ? (value as IDataObject)
    : {};
}

export function sameTaskId(left: string, right: string): boolean {
  const uuid = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
  return uuid.test(left) && uuid.test(right)
    ? left.toLowerCase() === right.toLowerCase()
    : left === right;
}

const failureStates = ["failed", "partial_failed", "error", "cancelled", "canceled"];
const successStates = ["succeeded", "success", "completed", "complete"];
const activeStates = ["created", "submitting", "processing", "storing", "submission_unknown", "pending", "queued", "running", "in_progress", "submitted"];

function hasExpectedResult(record: IDataObject, data: unknown): boolean {
  if (record.type === "audios") {
    const tracks = Array.isArray(data) ? data : [];
    const delivered = tracks.filter((item) => {
      const track = object(item);
      return typeof track.audio_url === "string" && /^https?:\/\//i.test(track.audio_url)
        && (track.state == null || track.state === "succeeded");
    });
    const action = object(record.request).action;
    const expected = action === "upload" ? 1 : ["generate", "cover", "mashup"].includes(String(action)) ? 2 : 1;
    return delivered.length >= expected;
  }
  if (record.type === "lyrics")
    return Array.isArray(data) && data.some((item) => typeof object(item).text === "string" && !!String(object(item).text).trim());
  if (record.type === "assets") {
    const asset = object(data);
    return typeof asset.id === "string" && !!asset.id.trim() && typeof asset.type === "string" && !!asset.type.trim();
  }
  if (Array.isArray(data)) return data.length > 0;
  return data !== null && typeof data === "object" && Object.keys(data).length > 0;
}

export function taskResult(record: IDataObject): IDataObject {
  const response = object(record.response);
  const state = String(
    record.state ?? record.status ?? response.state ?? response.status ?? "",
  ).toLowerCase();
  const data = response.data ?? null;
  const error = response.error ?? record.error;
  const hasError = error !== null && typeof error === "object"
    ? Object.keys(error).length > 0
    : Boolean(error);
  const finishedAt = typeof record.finished_at === "number" && Number.isFinite(record.finished_at);
  const active = activeStates.includes(state);
  const failed = failureStates.includes(state) || (!active && (
    hasError ||
    (successStates.includes(state) && response.success === false) ||
    (finishedAt && (response.success === false || record.success === false))
  ));
  const successSignal = successStates.includes(state) || (!state && response.success === true);
  const terminal = !failed && !active && finishedAt && successSignal;
  const incomplete = terminal && !hasExpectedResult(record, data);
  const complete = terminal && !incomplete;
  return {
    taskId: record.id ?? record.task_id ?? response.task_id ?? "",
    status: failed || incomplete
      ? failureStates.includes(state) ? state : "failed"
      : complete
        ? "succeeded"
        : successStates.includes(state) ? "processing" : state || "processing",
    finished: failed || incomplete || complete,
    successful: failed || incomplete ? false : complete ? true : null,
    data,
    error: incomplete
      ? { code: "incomplete_result", message: "The completed task did not return its expected result." }
      : error ?? null,
    traceId: record.trace_id ?? response.trace_id ?? null,
  };
}

export function immediateResult(response: IDataObject, type: "lyrics" | "assets"): IDataObject {
  const state = String(response.state ?? response.status ?? "").toLowerCase();
  const failed = failureStates.includes(state) || (!state && response.success === false);
  const terminal = !failed && (successStates.includes(state) || (!state && response.success === true && response.data !== undefined));
  const incomplete = terminal && !hasExpectedResult({ type }, response.data);
  const complete = terminal && !incomplete;
  return {
    taskId: response.id ?? response.task_id ?? "",
    status: failed || incomplete ? failureStates.includes(state) ? state : "failed" : complete ? "succeeded" : state || "processing",
    finished: failed || incomplete || complete,
    successful: failed || incomplete ? false : complete ? true : null,
    data: response.data ?? null,
    error: incomplete ? { code: "incomplete_result", message: "The completed task did not return its expected result." } : response.error ?? null,
    traceId: response.trace_id ?? null,
  };
}

export function submissionResult(response: IDataObject): IDataObject {
  if (typeof response.task_id !== "string" || !response.task_id)
    throw new Error("The service did not return a task ID");
  return {
    taskId: response.task_id,
    status: "submitted",
    finished: false,
    successful: null,
    traceId: response.trace_id ?? null,
  };
}

export async function request(
  context: IExecuteFunctions,
  credential: string,
  endpoint: string,
  body: IDataObject,
): Promise<IDataObject> {
  let result: unknown;
  try {
    result = await context.helpers.httpRequestWithAuthentication.call(
      context,
      credential,
      {
        method: "POST",
        url: `https://api.acedata.cloud${endpoint}`,
        body,
        json: true,
        disableFollowRedirect: true,
        timeout: 60000,
      },
    );
  } catch (error) {
    throw new NodeApiError(context.getNode(), error as JsonObject);
  }
  const data = object(result);
  const taskRecord = endpoint === "/acemusic/tasks" && typeof data.id === "string";
  if (!taskRecord && (data.success === false || data.error)) {
    const error = object(data.error);
    throw new NodeApiError(context.getNode(), {
      message: String(error.message ?? "The service rejected this request"),
      code: error.code,
    } as JsonObject);
  }
  return data;
}

export function output(
  context: IExecuteFunctions,
  data: IDataObject[],
  index: number,
): INodeExecutionData[] {
  return context.helpers.constructExecutionMetaData(
    context.helpers.returnJsonArray(data),
    {
      itemData: { item: index },
    },
  );
}

export function failure(
  context: IExecuteFunctions,
  error: unknown,
  index: number,
): INodeExecutionData {
  const message = error instanceof Error ? error.message : String(error);
  if (context.continueOnFail())
    return { json: { error: message }, pairedItem: { item: index } };
  if (error instanceof NodeApiError || error instanceof NodeOperationError)
    throw error;
  throw new NodeOperationError(context.getNode(), message, {
    itemIndex: index,
  });
}
