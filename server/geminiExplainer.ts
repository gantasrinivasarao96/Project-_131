/**
 * Optional server-side Gemini explanation helper for Project 131.
 * Core repository analysis works 100% independently without GEMINI_API_KEY.
 * Gemini outputs are advisory explanations only — never static-analysis findings
 * or defect labels.
 */

import { GoogleGenAI } from "@google/genai";

let cachedClient: GoogleGenAI | null = null;

function getClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    return null;
  }
  if (!cachedClient) {
    cachedClient = new GoogleGenAI({
      apiKey,
      httpOptions: { headers: { "User-Agent": "aistudio-build" } },
    });
  }
  return cachedClient;
}

export async function generateContextualExplanation(params: {
  topic: string;
  payload: unknown;
}): Promise<{ explanation: string; disclaimer: string; model: string }> {
  const ai = getClient();
  if (!ai) {
    const err = new Error(
      "GEMINI_API_KEY is not configured in server secrets. Core analysis remains fully operational."
    ) as Error & { status?: number };
    err.status = 503;
    throw err;
  }

  const serialized = JSON.stringify(params.payload ?? {}, null, 2).slice(0, 12_000);
  const interaction = await ai.interactions.create({
    model: "gemini-helium",
    system_instruction:
      "You are a software engineering reviewer explaining real static-analysis and dependency-graph output from Project 131. " +
      "Base every statement strictly on the provided JSON evidence. Never invent vulnerabilities, defect probabilities, or unseen code. " +
      "Always keep heuristic review-priority scores clearly distinguished from trained ML predictions. Keep responses concise and practical.",
    input: `Topic: ${params.topic}\n\nVerified Project 131 output JSON:\n${serialized}`,
    store: false,
  });

  return {
    explanation: interaction.output_text ?? "",
    disclaimer:
      "AI-generated explanation of verified tool outputs. It is advisory only and does not represent confirmed defects or additional scanner findings.",
    model: "gemini-helium",
  };
}
