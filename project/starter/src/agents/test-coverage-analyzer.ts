import type { AgentDefinition } from '@anthropic-ai/claude-agent-sdk';
import { TEST_COVERAGE_ANALYZER_PROMPT } from '../prompts';

const testCoverageAnalyzer: AgentDefinition = {
  description:
    'Reviews source code and existing tests to identify missing test coverage and edge cases.',
  prompt: TEST_COVERAGE_ANALYZER_PROMPT,
  model: 'inherit',
  tools: ['Read', 'Grep', 'Glob', 'Skill']
};

export default testCoverageAnalyzer;
