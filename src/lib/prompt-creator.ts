type PromptMode = "generate" | "edit";

type BuildPromptInput = {
  input: string;
  mode: PromptMode;
  size: string;
};

function inferOrientation(size: string) {
  if (size === "1536x1024") {
    return "landscape composition";
  }

  if (size === "1024x1536") {
    return "portrait composition";
  }

  return "balanced square composition";
}

function extractCoreIdea(input: string) {
  return input
    .replace(/\s+/g, " ")
    .trim()
    .replace(/[.]+$/g, "");
}

export function buildProfessionalPrompt({
  input,
  mode,
  size,
}: BuildPromptInput) {
  const idea = extractCoreIdea(input);
  const orientation = inferOrientation(size);

  if (!idea) {
    return "";
  }

  if (mode === "edit") {
    return `Transform the uploaded reference image based on this direction: ${idea}. Preserve the key subject identity and overall recognizability of the original image while improving visual polish. Use ${orientation}, intentional framing, clean subject separation, rich texture detail, believable lighting, controlled contrast, and a premium finished look. Keep the final image cohesive, sharp, and production-ready. Avoid random extra limbs, warped anatomy, muddy backgrounds, visible artifacts, unwanted text, logos, and watermarks.`;
  }

  return `Create a high-end image of ${idea}. Use ${orientation}, a strong focal subject, intentional composition, cinematic lighting, crisp material detail, depth, texture, clean color contrast, and a polished editorial finish. Make the scene feel premium, visually confident, and highly readable at first glance. Avoid clutter, awkward anatomy, distorted hands, duplicated features, blurry details, unwanted text, logos, and watermarks.`;
}
