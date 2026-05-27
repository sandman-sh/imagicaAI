# Imagica AI - AI Image Studio

Imagica AI is a modern, high-contrast, neobrutalist web application built for creating and editing AI-generated images. Powered by Next.js and TokenRouter's API, it provides a seamless and visually striking interface for prompt creation, reference image uploading, and real-time generation previews.

## ✨ Features

- **Text-to-Image Generation**: Describe your vision and let the AI bring it to life using state-of-the-art image models.
- **Reference Image Editing**: Upload an existing image as a reference and provide a prompt to generate an edited or stylized variation.
- **Prompt Refinement**: Built-in "Prompt Creator" feature to automatically upgrade rough ideas into clean, production-ready art directions.
- **Neobrutalist Aesthetic**: A striking, bold, and fully responsive UI featuring sharp borders, heavy drop-shadows, and high-contrast vibrant colors.
- **Download Ready**: Easily save your generated masterpieces directly from the studio.

## 🚀 Tech Stack

- **Framework**: [Next.js 15+](https://nextjs.org/) (App Router)
- **Styling**: [Tailwind CSS v4](https://tailwindcss.com/)
- **Language**: TypeScript
- **Fonts**: Space Grotesk (Body), Archivo Black (Display)

## 📦 Getting Started

### 1. Clone the repository

```bash
git clone https://github.com/sandman-sh/imagicaAI.git
cd imagicaAI
```

### 2. Install dependencies

```bash
npm install
# or
yarn install
# or
pnpm install
```

### 3. Set up environment variables

Copy the example environment file and configure it with your API keys:

```bash
cp .env.example .env.local
```

Open `.env.local` and add your keys:

```ini
TOKENROUTER_API_KEY=tr_your_api_key_here
TOKENROUTER_BASE_URL=https://api.tokenrouter.com/v1
TOKENROUTER_IMAGE_ENDPOINT=/images/generations
TOKENROUTER_IMAGE_MODEL=openai/gpt-5.4-image-2
```

### 4. Run the development server

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) with your browser to see the studio.

## ☁️ Deploy to Vercel

The easiest way to deploy this Next.js application is to use the [Vercel Platform](https://vercel.com/new).

1. Push your code to a GitHub repository.
2. Import the project into Vercel.
3. Add the required Environment Variables (`TOKENROUTER_API_KEY`, etc.) in the Vercel project settings.
4. Deploy! Vercel will automatically detect it as a Next.js project and handle the build process natively.

---

*Designed and developed for creators.*
