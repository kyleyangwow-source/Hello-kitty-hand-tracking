import { GoogleGenAI } from "@google/genai";

// Initialize the client
// API key is strictly sourced from process.env.API_KEY
const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });

export const analyzeHandGesture = async (base64Image: string): Promise<string> => {
  try {
    const modelId = 'gemini-2.5-flash';
    
    // Remove header if present (data:image/jpeg;base64,)
    const cleanBase64 = base64Image.replace(/^data:image\/(png|jpeg|webp);base64,/, "");

    const response = await ai.models.generateContent({
      model: modelId,
      contents: {
        parts: [
          {
            inlineData: {
              mimeType: 'image/jpeg',
              data: cleanBase64
            }
          },
          {
            text: "Analyze the hand gesture in this image. What does it represent (e.g., number, sign language, symbol)? Be extremely concise, max 1 sentence."
          }
        ]
      }
    });

    return response.text || "No analysis available.";
  } catch (error) {
    console.error("Gemini analysis failed:", error);
    return "Failed to analyze gesture. Please try again.";
  }
};