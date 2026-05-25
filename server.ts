import express from "express";
import path from "path";
import dotenv from "dotenv";
import { GoogleGenAI } from "@google/genai";
import { createServer as createViteServer } from "vite";

dotenv.config();

const app = express();
const PORT = 3000;

// Set up body parsers with higher limit for uploading/processing image base64 data
app.use(express.json({ limit: "50mb" }));
app.use(express.urlencoded({ limit: "50mb", extended: true }));

// Initialize Gemini SDK lazily, with standard User-Agent header for tracking
let aiClient: GoogleGenAI | null = null;
function getGeminiClient(): GoogleGenAI {
  if (!aiClient) {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      throw new Error("GEMINI_API_KEY 环境变量未设置。请在 Settings > Secrets 里面配置您的 Gemini API Key。");
    }
    aiClient = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          "User-Agent": "aistudio-build",
        },
      },
    });
  }
  return aiClient;
}

// Check configuration status
app.get("/api/config-status", (req, res) => {
  const apiKeySet = !!process.env.GEMINI_API_KEY;
  res.json({ apiKeySet });
});

// Outpainting endpoint
app.post("/api/outpaint", async (req, res) => {
  try {
    const { originalImage, paddedImage, prompt, modelName = "gemini-2.5-flash-image", config = {} } = req.body;

    if (!paddedImage) {
      return res.status(400).json({ error: "缺少已经进行外延性裁剪或填充的画布图片 (paddedImage)" });
    }

    if (!prompt) {
      return res.status(400).json({ error: "请输入扩图意图提示词 (prompt)" });
    }

    // Parse base64
    const extractBase64Data = (dataUrl: string) => {
      const match = dataUrl.match(/^data:([^;]+);base64,(.+)$/);
      if (match) {
        return { mimeType: match[1], data: match[2] };
      }
      // If it's already raw base64
      return { mimeType: "image/png", data: dataUrl };
    };

    const targetImg = extractBase64Data(paddedImage);
    const parts: any[] = [];

    // Provide the expanded/padded canvas as reference
    parts.push({
      inlineData: {
        data: targetImg.data,
        mimeType: targetImg.mimeType,
      },
    });

    // If original image is supplied, provide it as additional clear context
    if (originalImage) {
      const origImg = extractBase64Data(originalImage);
      parts.push({
        inlineData: {
          data: origImg.data,
          mimeType: origImg.mimeType,
        },
      });
    }

    // Enhance and translate prompt to ensure model understands it is an outpainting/extending task
    // It's helpful to specify that the white/transparent/checkered border regions of the image should be filled seamlessly
    const structuredPrompt = `这是一张扩图（Outpainting / 图像延展）任务。
第一张图片是扩图的目标区域及原始图片在中央/相应位置的多余填充图（空白填充区域可能为白色或其它单色底色）。
第二张图片是未扩图的原始图像（作为清晰的细节参考）。

请将第一张图中的空白填充部分完全补全并无缝延伸。
扩图的场景和细节需要严格满足用户的描述指南：
"${prompt}"

请保持原始图像核心区（即第二张图的内容）的高度保真和完整，不要修改核心实体的外观，只需把边缘自然连接延伸到整个画布。生成一张全新高分辨率、合并良好的完整扩幅图像。`;

    parts.push({
      text: structuredPrompt,
    });

    const ai = getGeminiClient();

    // Call generateContent for image editing with gemini-2.5-flash-image or gemini-3.1-flash-image-preview
    const response = await ai.models.generateContent({
      model: modelName,
      contents: {
        parts,
      },
      config: {
        imageConfig: {
          aspectRatio: config.aspectRatio || "1:1",
        },
      },
    });

    if (!response.candidates || response.candidates.length === 0) {
      throw new Error("模型未返回任何生成选项，请重试或修改提示词。");
    }

    let generatedImageUrl = "";
    let messageText = "";

    const candidate = response.candidates[0];
    if (candidate.content && candidate.content.parts) {
      for (const part of candidate.content.parts) {
        if (part.inlineData && part.inlineData.data) {
          generatedImageUrl = `data:${part.inlineData.mimeType || "image/png"};base64,${part.inlineData.data}`;
        } else if (part.text) {
          messageText += part.text + " ";
        }
      }
    }

    if (!generatedImageUrl) {
      throw new Error("Gemini 接口没有返回有效的图片流。返回的文本: " + messageText);
    }

    res.json({
      success: true,
      imageUrl: generatedImageUrl,
      info: messageText.trim() || undefined,
    });
  } catch (error: any) {
    console.error("Outpainting server error:", error);
    res.status(500).json({ error: error.message || "内部服务器错误" });
  }
});

// Configure Vite middleware in development vs static serving in production
async function bootstrap() {
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*", (req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running in ${process.env.NODE_ENV || "development"} mode on http://0.0.0.0:${PORT}`);
  });
}

bootstrap();
