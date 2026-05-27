import { NextResponse } from "next/server";
import { buildProfessionalPrompt } from "@/lib/prompt-creator";

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as {
      input?: string;
      mode?: "generate" | "edit";
      size?: string;
    };

    const input = body.input?.trim() ?? "";
    const mode = body.mode === "edit" ? "edit" : "generate";
    const size = body.size?.trim() || "1024x1024";

    if (!input) {
      return NextResponse.json(
        { error: "Enter an idea before using prompt creator." },
        { status: 400 },
      );
    }

    const prompt = buildProfessionalPrompt({
      input,
      mode,
      size,
    });

    return NextResponse.json({ prompt });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Prompt creation failed.";

    return NextResponse.json({ error: message }, { status: 500 });
  }
}
