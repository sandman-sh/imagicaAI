import { ImagicaStudio } from "@/components/imagica-studio";

export default function Home() {
  return (
    <ImagicaStudio
      defaultModel={
        process.env.TOKENROUTER_IMAGE_MODEL ?? "openai/gpt-5.4-image-2"
      }
    />
  );
}
