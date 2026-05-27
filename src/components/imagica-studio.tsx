"use client";
/* eslint-disable @next/next/no-img-element */

import { useDeferredValue, useState } from "react";

type GenerationStatus = "loading" | "ready" | "error";

type GenerationEntry = {
  id: string;
  prompt: string;
  createdAt: string;
  model: string;
  size: string;
  mode: "generate" | "edit";
  status: GenerationStatus;
  imageUrl?: string;
  revisedPrompt?: string;
  error?: string;
  referencePreview?: string;
};

type GenerateResponse = {
  imageUrl: string;
  revisedPrompt?: string;
};

type PromptResponse = {
  prompt: string;
};

type ImagicaStudioProps = {
  defaultModel: string;
};

const sizeOptions = ["1024x1024", "1536x1024", "1024x1536"];

function buildEntry(
  prompt: string,
  model: string,
  size: string,
  mode: "generate" | "edit",
  referencePreview?: string,
): GenerationEntry {
  return {
    id: crypto.randomUUID(),
    prompt,
    createdAt: new Date().toLocaleTimeString([], {
      hour: "2-digit",
      minute: "2-digit",
    }),
    model,
    size,
    mode,
    status: "loading",
    referencePreview,
  };
}

async function fileToDataUrl(file: File) {
  return await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error("Could not read the uploaded image."));
    reader.readAsDataURL(file);
  });
}

export function ImagicaStudio({ defaultModel }: ImagicaStudioProps) {
  const [prompt, setPrompt] = useState(
    "dreamy perfume campaign with sculptural glass bottle and dramatic colored light",
  );
  const [model, setModel] = useState(defaultModel);
  const [size, setSize] = useState("1024x1024");
  const [entries, setEntries] = useState<GenerationEntry[]>([]);
  const [uploadedFile, setUploadedFile] = useState<File | null>(null);
  const [uploadedPreview, setUploadedPreview] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState(
    "Imagica AI is ready. Type an idea or upload a reference image to edit.",
  );
  const [isGenerating, setIsGenerating] = useState(false);
  const [isPrompting, setIsPrompting] = useState(false);

  const deferredEntries = useDeferredValue(entries);
  const latestFinished =
    deferredEntries.find((entry) => entry.status === "ready") ?? null;
  const isEditMode = Boolean(uploadedFile);

  async function handleFileChange(file: File | null) {
    if (!file) {
      setUploadedFile(null);
      setUploadedPreview(null);
      setStatusMessage("Reference image removed. You are back in generate mode.");
      return;
    }

    const preview = await fileToDataUrl(file);
    setUploadedFile(file);
    setUploadedPreview(preview);
    setStatusMessage("Reference image added. The next run will edit this upload.");
  }

  async function handlePromptCreator() {
    const trimmedPrompt = prompt.trim();

    if (!trimmedPrompt || isPrompting || isGenerating) {
      return;
    }

    setIsPrompting(true);
    setStatusMessage("Building a cleaner production-ready prompt...");

    try {
      const response = await fetch("/api/prompt", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          input: trimmedPrompt,
          size,
          mode: isEditMode ? "edit" : "generate",
        }),
      });

      const responseText = await response.text();
      const payload = JSON.parse(responseText) as PromptResponse & {
        error?: string;
      };

      if (!response.ok) {
        throw new Error(payload.error ?? "Prompt creation failed.");
      }

      setPrompt(payload.prompt);
      setStatusMessage("Prompt upgraded. Review it, then generate your image.");
    } catch (error) {
      const message =
        error instanceof Error ? error.message : "Prompt creation failed.";
      setStatusMessage(message);
    } finally {
      setIsPrompting(false);
    }
  }

  async function handleDownload(imageUrl: string, promptText: string) {
    try {
      const response = await fetch(imageUrl);
      const blob = await response.blob();
      const objectUrl = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      const safeName = promptText
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-+|-+$/g, "")
        .slice(0, 40);

      anchor.href = objectUrl;
      anchor.download = `${safeName || "imagica"}-${Date.now()}.png`;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      URL.revokeObjectURL(objectUrl);
      setStatusMessage("Image downloaded.");
    } catch {
      setStatusMessage("Download failed. Try opening the image in a new tab.");
    }
  }

  async function handleSubmit() {
    const trimmedPrompt = prompt.trim();

    if (!trimmedPrompt || isGenerating || isPrompting) {
      return;
    }

    const pendingEntry = buildEntry(
      trimmedPrompt,
      model,
      size,
      isEditMode ? "edit" : "generate",
      uploadedPreview ?? undefined,
    );

    setIsGenerating(true);
    setEntries((current) => [pendingEntry, ...current]);
    setStatusMessage(
      isEditMode
        ? "Editing the uploaded image now..."
        : "Generating your image now...",
    );

    try {
      const formData = new FormData();
      formData.append("prompt", trimmedPrompt);
      formData.append("model", model);
      formData.append("size", size);

      if (uploadedFile) {
        formData.append("image", uploadedFile);
      }

      const response = await fetch("/api/generate", {
        method: "POST",
        body: formData,
      });

      const responseText = await response.text();
      let payload: (GenerateResponse & { error?: string }) | null = null;

      try {
        payload = JSON.parse(responseText) as GenerateResponse & {
          error?: string;
        };
      } catch {
        payload = null;
      }

      if (!response.ok) {
        throw new Error(
          payload?.error ??
            responseText.slice(0, 180) ??
            "Image generation failed.",
        );
      }

      if (!payload) {
        throw new Error("The server returned an unreadable response.");
      }

      setEntries((current) =>
        current.map((entry) =>
          entry.id === pendingEntry.id
            ? {
                ...entry,
                status: "ready",
                imageUrl: payload.imageUrl,
                revisedPrompt: payload.revisedPrompt,
              }
            : entry,
        ),
      );
      setStatusMessage(
        isEditMode
          ? "Edited image ready. You can download it or keep iterating."
          : "Fresh image ready. Download it or keep exploring.",
      );
    } catch (error) {
      const message =
        error instanceof Error ? error.message : "Image generation failed.";

      setEntries((current) =>
        current.map((entry) =>
          entry.id === pendingEntry.id
            ? {
                ...entry,
                status: "error",
                error: message,
              }
            : entry,
        ),
      );
      setStatusMessage(message);
    } finally {
      setIsGenerating(false);
    }
  }

  return (
    <div className="relative overflow-hidden selection:bg-accent-yellow selection:text-ink">
      <main className="relative mx-auto flex min-h-[100dvh] w-full max-w-7xl flex-col gap-6 px-4 py-6 sm:px-6 sm:py-8 lg:px-8">
        <section className="rounded-none sm:rounded-2xl border-4 border-ink bg-white p-5 sm:p-6 shadow-[6px_6px_0px_0px_#000000] sm:shadow-[8px_8px_0px_0px_#000000]">
          <div className="flex flex-col gap-3 md:flex-row md:items-end md:justify-between">
            <div className="space-y-2">
              <span className="inline-flex items-center rounded-none sm:rounded-full border-2 sm:border-[3px] border-ink bg-accent-yellow px-3 py-1 text-xs font-bold uppercase tracking-widest text-ink">
                AI image studio
              </span>
              <h1 className="font-display text-4xl uppercase leading-tight sm:text-5xl md:text-6xl lg:text-7xl">
                Imagica AI
              </h1>
              <p className="max-w-2xl text-sm font-semibold text-ink/75 sm:text-base">
                Create from text, upload a reference to edit, then download the
                result when it lands.
              </p>
            </div>

          </div>
        </section>

        {deferredEntries.length > 0 && (
          <section className="grid gap-6 lg:grid-cols-2">
          <div className="flex flex-col gap-6 order-2 lg:order-1">
            <div className="rounded-none sm:rounded-2xl border-4 border-ink bg-white p-5 sm:p-6 shadow-[6px_6px_0_0_#000000] sm:shadow-[8px_8px_0_0_#000000]">
              <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="text-xs font-bold uppercase tracking-[0.25em] text-muted">
                    Preview
                  </p>
                  <h2 className="font-display text-2xl uppercase sm:text-3xl">
                    Latest result
                  </h2>
                </div>
                {latestFinished?.imageUrl ? (
                  <button
                    type="button"
                    onClick={() =>
                      void handleDownload(
                        latestFinished.imageUrl!,
                        latestFinished.prompt,
                      )
                    }
                    className="rounded-none sm:rounded-full border-4 border-ink bg-accent-green px-5 py-2.5 text-xs font-bold uppercase shadow-[4px_4px_0_0_#000000] transition-transform hover:-translate-y-1 active:translate-y-0 active:shadow-none text-ink"
                  >
                    Download image
                  </button>
                ) : null}
              </div>

              <div className="rounded-none sm:rounded-2xl border-4 border-dashed border-ink bg-panel p-3 sm:p-4">
                <div className="flex min-h-[300px] items-center justify-center rounded-none sm:rounded-2xl border-4 border-ink bg-background p-3 sm:p-4 sm:min-h-[420px]">
                  {latestFinished?.imageUrl && (
                    <img
                      src={latestFinished.imageUrl}
                      alt={latestFinished.prompt}
                      className="h-full w-full rounded-none sm:rounded-xl border-4 border-ink object-cover shadow-[4px_4px_0_0_#000000] sm:shadow-[6px_6px_0_0_#000000]"
                    />
                  )}
                </div>
              </div>
            </div>
          </div>

          <aside className="flex flex-col gap-6 order-3 lg:order-2">
            <div className="rounded-none sm:rounded-2xl border-4 border-ink bg-panel p-5 sm:p-6 shadow-[6px_6px_0_0_#000000] sm:shadow-[8px_8px_0_0_#000000]">
              <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="text-xs font-bold uppercase tracking-[0.25em] text-muted">
                    History
                  </p>
                  <h2 className="font-display text-2xl uppercase sm:text-3xl">
                    Recent runs
                  </h2>
                </div>
                <span className="rounded-none sm:rounded-full border-4 border-ink bg-white px-3 py-1.5 text-xs font-bold uppercase text-ink">
                  {deferredEntries.length} total
                </span>
              </div>

              <div className="space-y-4">

                {deferredEntries.map((entry) => (
                  <article
                    key={entry.id}
                    className="grid gap-4 rounded-none sm:rounded-2xl border-4 border-ink bg-white p-5 shadow-[4px_4px_0_0_#000000] sm:shadow-[6px_6px_0_0_#000000]"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="rounded-none sm:rounded-full border-2 border-ink bg-accent-blue px-3 py-1.5 text-xs font-bold uppercase text-ink">
                          {entry.mode === "edit" ? "edit run" : "generate run"}
                        </span>
                        <span className="rounded-none sm:rounded-full border-2 border-ink bg-panel px-3 py-1.5 text-xs font-bold uppercase text-ink">
                          {entry.createdAt}
                        </span>
                      </div>
                      <span className="rounded-none sm:rounded-full border-2 border-ink bg-accent-yellow px-3 py-1.5 text-xs font-bold uppercase text-ink">
                        {entry.size}
                      </span>
                    </div>

                    <p className="text-base font-semibold text-ink sm:text-lg">
                      {entry.prompt}
                    </p>

                    {entry.status === "loading" ? (
                      <ProcessingCard label={entry.mode === "edit" ? "Editing image" : "Generating image"} />
                    ) : null}

                    {entry.status === "ready" && entry.imageUrl ? (
                      <div className="overflow-hidden rounded-none sm:rounded-2xl border-4 border-ink bg-background p-3 sm:p-4">
                        <img
                          src={entry.imageUrl}
                          alt={entry.prompt}
                          className="aspect-square w-full rounded-none sm:rounded-xl border-4 border-ink object-cover md:aspect-[4/3] shadow-[4px_4px_0_0_#000000]"
                        />
                        <div className="mt-3 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                          {entry.revisedPrompt ? (
                            <p className="text-sm font-medium text-ink/80">
                              Refined prompt: {entry.revisedPrompt}
                            </p>
                          ) : (
                            <p className="text-sm font-medium text-ink/65">
                              Output ready for download.
                            </p>
                          )}
                          <button
                            type="button"
                            onClick={() =>
                              void handleDownload(entry.imageUrl!, entry.prompt)
                            }
                            className="rounded-none sm:rounded-full border-4 border-ink bg-accent-green px-5 py-2.5 text-xs font-bold uppercase shadow-[4px_4px_0_0_#000000] transition-transform hover:-translate-y-1 active:translate-y-0 active:shadow-none text-ink w-full sm:w-auto mt-2 sm:mt-0"
                          >
                            Download
                          </button>
                        </div>
                      </div>
                    ) : null}

                    {entry.status === "error" ? (
                      <div className="rounded-none sm:rounded-2xl border-4 border-ink bg-[#ffd9d9] p-5">
                        <p className="text-sm font-bold uppercase tracking-[0.2em]">
                          Request failed
                        </p>
                        <p className="mt-2 text-sm font-medium">
                          {entry.error ?? "The request could not be completed."}
                        </p>
                      </div>
                    ) : null}
                  </article>
                ))}
              </div>
            </div>

          </aside>
        </section>
        )}

        <section className="order-1 lg:order-3 sticky bottom-0 z-10 lg:bottom-4 pb-4 sm:pb-0">
          <form
            onSubmit={(event) => {
              event.preventDefault();
              void handleSubmit();
            }}
            className="rounded-none sm:rounded-2xl border-t-4 sm:border-4 border-ink bg-white p-5 sm:p-6 shadow-[0px_-4px_0px_0px_#000000] sm:shadow-[8px_8px_0_0_#000000]"
          >
            <div className="grid gap-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="text-xs font-bold uppercase tracking-[0.25em] text-muted">
                    Prompt box
                  </p>
                  <h2 className="font-display text-2xl uppercase sm:text-3xl">
                    {isEditMode ? "Describe your edit" : "Describe your image"}
                  </h2>
                </div>
                <span className="rounded-none sm:rounded-full border-2 border-ink bg-accent-yellow px-3 py-1.5 text-xs font-bold uppercase text-ink">
                  {isEditMode ? "Edit mode active" : "Create mode active"}
                </span>
              </div>

              <div className="grid gap-3 sm:grid-cols-2 lg:flex lg:flex-row">
                <label className="lg:flex-1 grid gap-2 text-sm font-bold uppercase min-w-0">
                  Image model
                  <input
                    value={model}
                    readOnly
                    className="rounded-none sm:rounded-xl border-4 border-ink bg-panel px-4 py-3 text-sm font-bold outline-none cursor-not-allowed text-muted shadow-none"
                    title="Default image model cannot be changed"
                  />
                </label>

                <label className="lg:w-44 grid gap-2 text-sm font-bold uppercase min-w-0">
                  Output size
                  <select
                    value={size}
                    onChange={(event) => setSize(event.target.value)}
                    className="rounded-none sm:rounded-xl border-4 border-ink bg-white px-4 py-3 text-sm font-bold outline-none focus:shadow-[4px_4px_0_0_#000000] transition-shadow"
                  >
                    {sizeOptions.map((option) => (
                      <option key={option} value={option}>
                        {option}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="sm:col-span-2 lg:col-span-1 lg:w-auto grid gap-2 text-sm font-bold uppercase min-w-0">
                  Upload image
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    className="w-full rounded-none sm:rounded-xl border-4 border-ink bg-white px-3 py-3 text-sm font-bold file:mr-3 file:rounded-none file:sm:rounded-full file:border-2 file:border-ink file:bg-accent-blue file:px-3 file:py-1 file:font-bold file:uppercase file:text-ink cursor-pointer hover:file:bg-blue-400 overflow-hidden text-ellipsis whitespace-nowrap"
                    onChange={(event) =>
                      void handleFileChange(event.target.files?.[0] ?? null)
                    }
                  />
                </label>
              </div>

              <textarea
                value={prompt}
                onChange={(event) => setPrompt(event.target.value)}
                rows={4}
                placeholder="Type a rough idea or a detailed art direction..."
                className="min-h-32 w-full resize-y rounded-none sm:rounded-2xl border-4 border-ink bg-background px-5 py-4 text-base font-bold outline-none focus:shadow-[6px_6px_0_0_#000000] transition-shadow sm:text-lg text-ink"
              />

              <div className="flex flex-wrap items-center justify-between gap-3">
                <p
                  aria-live="polite"
                  className="text-sm font-semibold text-ink/75"
                >
                  {statusMessage}
                </p>
                {uploadedPreview ? (
                  <button
                    type="button"
                    onClick={() => void handleFileChange(null)}
                    className="rounded-none sm:rounded-full border-4 border-ink bg-accent-blue px-4 py-2 text-xs font-bold uppercase shadow-[4px_4px_0_0_#000000] text-ink active:translate-y-1 active:shadow-none transition-all"
                  >
                    Uploaded image active
                  </button>
                ) : null}
              </div>

              <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
                <p className="text-sm font-semibold text-ink/75">
                  Use prompt creator for stronger art direction before you
                  generate.
                </p>

                <div className="flex flex-col gap-3 sm:flex-row">
                  <button
                    type="button"
                    onClick={() => void handlePromptCreator()}
                    disabled={isPrompting || isGenerating}
                    className="inline-flex flex-1 items-center justify-center rounded-none sm:rounded-2xl border-4 border-ink bg-white px-6 py-4 text-sm font-black uppercase tracking-widest shadow-[6px_6px_0_0_#000000] transition-transform hover:-translate-y-1 active:translate-y-0 active:shadow-none disabled:cursor-not-allowed disabled:opacity-70 disabled:hover:translate-y-0 text-ink"
                  >
                    {isPrompting ? "Creating..." : "Prompt creator"}
                  </button>
                  <button
                    type="submit"
                    disabled={isGenerating || isPrompting}
                    className="inline-flex flex-1 items-center justify-center rounded-none sm:rounded-2xl border-4 border-ink bg-accent-pink px-8 py-4 text-sm font-black uppercase tracking-widest text-ink shadow-[6px_6px_0_0_#000000] transition-transform hover:-translate-y-1 active:translate-y-0 active:shadow-none disabled:cursor-not-allowed disabled:opacity-70 disabled:hover:translate-y-0"
                  >
                    {isGenerating
                      ? isEditMode
                        ? "Editing..."
                        : "Generating..."
                      : isEditMode
                        ? "Generate edit"
                        : "Generate image"}
                  </button>
                </div>
              </div>

              {(isGenerating || isPrompting) ? (
                <div className="rounded-none sm:rounded-2xl border-4 border-ink bg-background p-5 mt-2">
                  <ProcessingCard
                    label={
                      isPrompting
                        ? "Creating stronger prompt"
                        : isEditMode
                          ? "Processing image edit"
                          : "Processing image request"
                    }
                    compact
                  />
                </div>
              ) : null}
            </div>
          </form>
        </section>
      </main>
    </div>
  );
}

function ProcessingCard({
  label,
  compact = false,
}: {
  label: string;
  compact?: boolean;
}) {
  return (
    <div className="rounded-none sm:rounded-2xl border-4 border-dashed border-ink bg-background p-5">
      <div className={`flex ${compact ? "items-center gap-5" : "flex-col gap-5"}`}>
        <div className="relative flex h-14 w-14 items-center justify-center rounded-none sm:rounded-full border-4 border-ink bg-white shadow-[4px_4px_0_0_#000000]">
          <div className="absolute h-10 w-10 animate-spin rounded-none sm:rounded-full border-4 border-transparent border-t-accent-pink border-r-accent-blue" />
          <div className="h-3 w-3 animate-pulse rounded-none sm:rounded-full bg-accent-yellow border-2 border-ink" />
        </div>
        <div className="flex-1">
          <p className="text-sm font-bold uppercase tracking-[0.2em] text-muted">
            {label}
          </p>
          <div className="mt-3 flex gap-2">
            <span className="h-3 w-3 animate-bounce rounded-full border-2 border-ink bg-accent-pink [animation-delay:-0.3s]" />
            <span className="h-3 w-3 animate-bounce rounded-full border-2 border-ink bg-accent-blue [animation-delay:-0.15s]" />
            <span className="h-3 w-3 animate-bounce rounded-full border-2 border-ink bg-accent-green" />
          </div>
        </div>
      </div>
    </div>
  );
}
