// The model behind classify(): Forge LLM only, so ticket text stays on Atlassian.
import { chat } from '@forge/llm';

const MODEL = 'claude-sonnet-5-5';

export async function llm(messages) {
  const response = await chat({ model: MODEL, messages, temperature: 0 });
  const content = response?.choices?.[0]?.message?.content;
  return typeof content === 'string' ? content : (content || []).map(p => p.text || '').join('');
}

export const modelName = () => `forge:${MODEL}`;
