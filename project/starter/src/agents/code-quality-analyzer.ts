import type { AgentDefinition } from '@anthropic-ai/claude-agent-sdk';
import { CODE_QUALITY_ANALYZER_PROMPT } from '../prompts';

const codeQualityAnalyzer: AgentDefinition = {
  description:
    'Reviews source code for bugs, security vulnerabilities, performance problems and code quality issues.',
  prompt: CODE_QUALITY_ANALYZER_PROMPT,
  model: 'inherit',
  tools: ['Read', 'Grep', 'Glob', 'Skill']
};

export default codeQualityAnalyzer;
