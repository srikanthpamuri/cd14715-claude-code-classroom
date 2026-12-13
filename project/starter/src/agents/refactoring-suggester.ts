import type { AgentDefinition } from '@anthropic-ai/claude-agent-sdk';
import { REFACTORING_SUGGESTER_PROMPT } from '../prompts';

const refactoringSuggester: AgentDefinition = {
  description:
    'Identifies meaningful refactoring opportunities and maintainability improvements.',
  prompt: REFACTORING_SUGGESTER_PROMPT,
  model: 'inherit',
  tools: ['Read', 'Grep', 'Glob', 'Skill']
};

export default refactoringSuggester;
