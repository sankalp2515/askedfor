// Chooses the model behind classify(). Default: Forge LLM (data stays on Atlassian).
// ASKEDFOR_LLM=gemini is for our own testing on synthetic tickets only (owner decision, 20 Dec).
import { chat } from '@forge/llm';
import { fetch as forgeFetch } from '@forge/api';

const FORGE_MODEL = process.env.ASKEDFOR_FORGE_MODEL || 'claude-sonnet-5-5';
const GEMINI_MODEL = process.env.ASKEDFOR_GEMINI_MODEL || 'gemini-2.5-flash';

export const provider = () => (process.env.ASKEDFOR_LLM === 'gemini' && process.env.GEMINI_API_KEY ? 'gemini' : 'forge');

async function forgeLlm(messages) {
  const response = await chat({ model: FORGE_MODEL, messages, temperature: 0 });
  const content = response?.choices?.[0]?.message?.content;
  return typeof content === 'string' ? content : (content || []).map(p => p.text || '').join('');
}

async function geminiLlm(messages) {
  const system = messages.filter(m => m.role === 'system').map(m => m.content).join('\n');
  const user = messages.filter(m => m.role !== 'system').map(m => m.content).join('\n');
  const res = await forgeFetch(
    `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL}:generateContent`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': process.env.GEMINI_API_KEY },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: system }] },
        contents: [{ role: 'user', parts: [{ text: user }] }],
        generationConfig: { temperature: 0, responseMimeType: 'application/json' }
      })
    });
  if (!res.ok) throw new Error(`Gemini status ${res.status}`);
  const body = await res.json();
  return (body?.candidates?.[0]?.content?.parts || []).map(p => p.text || '').join('');
}

export const llm = messages => (provider() === 'gemini' ? geminiLlm(messages) : forgeLlm(messages));
export const modelName = () => (provider() === 'gemini' ? `gemini:${GEMINI_MODEL}` : `forge:${FORGE_MODEL}`);
