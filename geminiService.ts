import { GoogleGenAI } from "@google/genai";
import { Habit, HabitLog } from "./types";
import { calculateHabitStats } from "./utils";

// Initialize Gemini Client
// In a real app, strict error handling for missing API KEY would be here.
// For this demo, we assume process.env.API_KEY is available or injected.
const apiKey = process.env.API_KEY || ''; 
const ai = apiKey ? new GoogleGenAI({ apiKey }) : null;

export const generateSmartInsights = async (habits: Habit[], logs: HabitLog[]): Promise<string> => {
  if (!ai) {
    return "Please configure your API Key to enable Smart Insights.";
  }

  // Prepare a summary of the user's performance
  const summary = habits.map(h => {
    const stats = calculateHabitStats(h, logs);
    return `- Habit: ${h.title} (${h.category}). Streak: ${stats.currentStreak}. Success Rate (30d): ${stats.completionRate}%.`;
  }).join('\n');

  const prompt = `
    You are a motivational habit coach. Analyze the following habit performance data for a user:
    ${summary}

    Provide 3 concise, bullet-pointed insights. 
    1. Identify a strong point.
    2. Identify a habit that needs attention or a pattern (e.g., weekend drop-off).
    3. Provide a short, punchy motivational quote or tip specific to their context.
    
    Keep the tone encouraging but analytical. Output simple text with bullet points.
  `;

  try {
    const response = await ai.models.generateContent({
      model: 'gemini-3-flash-preview',
      contents: prompt,
    });
    return response.text || "Could not generate insights at this time.";
  } catch (error) {
    console.error("Gemini API Error:", error);
    return "Error connecting to the Insights engine. Please try again later.";
  }
};

export const analyzeNutrition = async (query: string): Promise<string> => {
  if (!ai) {
    return "Please configure your API Key to enable Nutrition AI.";
  }

  const prompt = `
    Analyze the nutritional profile of the following food, meal, or diet: "${query}".
    
    Provide a structured summary including:
    1. **Macronutrient Breakdown** (Protein, Carbs, Fats - approximate values if applicable)
    2. **Key Vitamins & Minerals** (What is it rich in?)
    3. **Health Benefits** (Why is it good for you?)
    4. **Potential Downsides** (Any allergies, high sugar, or things to watch out for?)
    
    Keep the response concise, easy to read, and formatted with bullet points. Do not use markdown bolding too heavily, keep it clean.
  `;

  try {
    const response = await ai.models.generateContent({
      model: 'gemini-3-flash-preview',
      contents: prompt,
    });
    return response.text || "Could not analyze nutrition at this time.";
  } catch (error) {
    console.error("Gemini API Error:", error);
    return "Error connecting to the AI engine.";
  }
};
