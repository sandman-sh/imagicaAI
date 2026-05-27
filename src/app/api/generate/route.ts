import { NextResponse } from "next/server";

const SIZE_OPTIONS = new Set(["1024x1024", "1536x1024", "1024x1536"]);
const FALLBACK_BASE_URL = "https://api.tokenrouter.com/v1";

type ImageServicePayload = {
  data?: Array<{
    b64_json?: string;
    mime_type?: string;
    revised_prompt?: string;
    url?: string;
  }>;
  output?: Array<{
    content?: Array<{
      b64_json?: string;
      file_data?: string;
      image_url?: string;
      mime_type?: string;
      revised_prompt?: string;
      url?: string;
    }>;
  }>;
  error?: { message?: string } | string;
};

type ParsedImage = {
  imageUrl: string;
  revisedPrompt?: string;
};

function normalizeBaseUrl(baseUrl: string) {
  return baseUrl.endsWith("/") ? baseUrl.slice(0, -1) : baseUrl;
}

function buildCandidateBaseUrls(configuredBaseUrl: string) {
  const normalizedConfigured = normalizeBaseUrl(configuredBaseUrl);
  const normalizedFallback = normalizeBaseUrl(FALLBACK_BASE_URL);

  return Array.from(new Set([normalizedConfigured, normalizedFallback]));
}

async function readResponseBody(response: Response) {
  const contentType = response.headers.get("content-type") ?? "";
  const bodyText = await response.text();
  const isJson = contentType.toLowerCase().includes("application/json");

  if (!isJson) {
    return {
      contentType,
      bodyText,
      json: null as ImageServicePayload | null,
    };
  }

  try {
    return {
      contentType,
      bodyText,
      json: JSON.parse(bodyText) as ImageServicePayload,
    };
  } catch {
    return {
      contentType,
      bodyText,
      json: null as ImageServicePayload | null,
    };
  }
}

function parseImagePayload(payload: ImageServicePayload | null): ParsedImage | null {
  if (!payload) {
    return null;
  }

  const dataItem = payload.data?.find((item) => item.url || item.b64_json);

  if (dataItem?.url) {
    return {
      imageUrl: dataItem.url,
      revisedPrompt: dataItem.revised_prompt,
    };
  }

  if (dataItem?.b64_json) {
    return {
      imageUrl: `data:${dataItem.mime_type ?? "image/png"};base64,${dataItem.b64_json}`,
      revisedPrompt: dataItem.revised_prompt,
    };
  }

  for (const outputBlock of payload.output ?? []) {
    for (const content of outputBlock.content ?? []) {
      if (content.url || content.image_url) {
        return {
          imageUrl: content.url ?? content.image_url ?? "",
          revisedPrompt: content.revised_prompt,
        };
      }

      if (content.b64_json || content.file_data) {
        const fileData = content.b64_json ?? content.file_data ?? "";
        const normalized = fileData.startsWith("data:")
          ? fileData
          : `data:${content.mime_type ?? "image/png"};base64,${fileData}`;

        return {
          imageUrl: normalized,
          revisedPrompt: content.revised_prompt,
        };
      }
    }
  }

  return null;
}

function toMessageFromBody(bodyText: string, status: number) {
  const cleaned = bodyText
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 220);

  return cleaned || `Image service request failed with status ${status}.`;
}

export async function POST(request: Request) {
  const apiKey = process.env.TOKENROUTER_API_KEY;
  const baseUrl =
    process.env.TOKENROUTER_BASE_URL ?? FALLBACK_BASE_URL;
  const imageEndpoint =
    process.env.TOKENROUTER_IMAGE_ENDPOINT ?? "/images/generations";

  if (!apiKey) {
    return NextResponse.json(
      {
        error:
          "Missing TOKENROUTER_API_KEY. Add it to your .env.local before generating images.",
      },
      { status: 500 },
    );
  }

  try {
    const contentType = request.headers.get("content-type") ?? "";
    let prompt = "";
    let model =
      process.env.TOKENROUTER_IMAGE_MODEL ?? "openai/gpt-5.4-image-2";
    let size = "1024x1024";
    let imageFile: File | null = null;

    if (contentType.includes("multipart/form-data")) {
      const formData = await request.formData();
      prompt = String(formData.get("prompt") ?? "").trim();
      model = String(formData.get("model") ?? model).trim() || model;
      size = String(formData.get("size") ?? size).trim();
      const candidate = formData.get("image");
      imageFile = candidate instanceof File && candidate.size > 0 ? candidate : null;
    } else {
      const body = (await request.json()) as {
        prompt?: string;
        model?: string;
        size?: string;
      };

      prompt = body.prompt?.trim() ?? "";
      model = body.model?.trim() || model;
      size = body.size?.trim() || size;
    }

    if (!prompt) {
      return NextResponse.json(
        { error: "A prompt is required to generate an image." },
        { status: 400 },
      );
    }

    if (!SIZE_OPTIONS.has(size)) {
      size = "1024x1024";
    }

    const candidateBaseUrls = buildCandidateBaseUrls(baseUrl);
    const endpoint = imageFile ? "/images/edits" : imageEndpoint;
    let lastError = "Image request failed.";

    for (const candidateBaseUrl of candidateBaseUrls) {
      const requestUrl = `${candidateBaseUrl}${endpoint.startsWith("/") ? endpoint : `/${endpoint}`}`;
      const body = imageFile
        ? (() => {
            const formData = new FormData();
            formData.append("model", model);
            formData.append("prompt", prompt);
            formData.append("image", imageFile);
            return formData;
          })()
        : JSON.stringify({
            model,
            prompt,
            size,
          });

      const response = await fetch(requestUrl, {
        method: "POST",
        headers: imageFile
          ? {
              Authorization: `Bearer ${apiKey}`,
            }
          : {
              Authorization: `Bearer ${apiKey}`,
              "Content-Type": "application/json",
            },
        body,
      });

      const parsedBody = await readResponseBody(response);
      const payload = parsedBody.json;

      if (!response.ok) {
        const message =
          typeof payload?.error === "string"
            ? payload.error
            : payload?.error?.message ?? toMessageFromBody(parsedBody.bodyText, response.status);

        lastError = message;

        const shouldTryFallback =
          candidateBaseUrl !== normalizeBaseUrl(FALLBACK_BASE_URL) &&
          parsedBody.contentType.includes("text/html");

        if (shouldTryFallback) {
          continue;
        }

        return NextResponse.json({ error: lastError }, { status: response.status });
      }

      const parsedImage = parseImagePayload(payload);

      if (!parsedImage?.imageUrl) {
        lastError =
          "The image service returned a success response, but no image payload was found.";

        if (candidateBaseUrl !== normalizeBaseUrl(FALLBACK_BASE_URL)) {
          continue;
        }

        return NextResponse.json({ error: lastError }, { status: 502 });
      }

      return NextResponse.json({
        imageUrl: parsedImage.imageUrl,
        revisedPrompt: parsedImage.revisedPrompt,
      });
    }

    return NextResponse.json({ error: lastError }, { status: 502 });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Unexpected server error.";

    return NextResponse.json({ error: message }, { status: 500 });
  }
}
