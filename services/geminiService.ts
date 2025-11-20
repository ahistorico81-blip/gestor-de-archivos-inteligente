import { GoogleGenAI } from "@google/genai";

const getGeminiClient = () => {
  const apiKey = process.env.API_KEY;
  if (!apiKey) {
    throw new Error("API Key not found in environment variables");
  }
  return new GoogleGenAI({ apiKey });
};

export const extractTextFromImage = async (base64Image: string, mimeType: string): Promise<string> => {
  try {
    const ai = getGeminiClient();
    const modelId = 'gemini-2.5-flash'; 

    const response = await ai.models.generateContent({
      model: modelId,
      contents: {
        parts: [
            {
                inlineData: {
                    data: base64Image,
                    mimeType: mimeType
                }
            },
            {
                text: "Transcribe todo el texto visible en esta imagen. Devuélvelo como texto plano sin formato markdown."
            }
        ]
      }
    });

    return response.text || "No se pudo extraer texto.";
  } catch (error) {
    console.error("Error extracting text with Gemini:", error);
    throw error;
  }
};