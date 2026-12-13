
import * as dotenv from 'dotenv';
import * as fs from 'fs/promises';
import * as path from 'path';

import { CodeReviewOrchestrator } from './orchestrator';
import { ReportGenerator } from './utils/report-generator';
import { PRFetcher } from './fetchers/pr-fetcher';

// Load environment variables.
dotenv.config();

/**
 * Main entry point for the Claude Multi-Agent Code Review System.
 *
 * Usage:
 * npm run dev <owner> <repo> <pr-number>
 */
async function main(): Promise<void> {

  // Step 1: Read command-line arguments.
  const [owner, repo, prStr] = process.argv.slice(2);

  // Step 2: Validate arguments.
  if (!owner || !repo || !prStr) {
    console.error(
      'Usage: npm run dev <owner> <repo> <pr-number>'
    );

    process.exit(1);
  }

  // Step 3: Validate PR number.
  const prNumber = Number(prStr);

  if (!Number.isInteger(prNumber) || prNumber <= 0) {
    console.error(
      'Error: PR number must be a valid positive integer.'
    );

    process.exit(1);
  }

  // Step 4: Validate authentication.
  const hasAnthropicAuth = !!process.env.ANTHROPIC_API_KEY;

  const hasAwsAuth =
    !!process.env.AWS_ACCESS_KEY_ID &&
    !!process.env.AWS_SECRET_ACCESS_KEY;

  if (hasAnthropicAuth) {

    console.log(
      '🔐 Using Anthropic API authentication'
    );

  } else if (hasAwsAuth) {

    if (!process.env.AWS_REGION) {
      console.error(
        'Error: AWS_REGION is required for AWS Bedrock authentication.'
      );

      process.exit(1);
    }

    console.log(
      '🔐 Using AWS Bedrock authentication'
    );

  } else {

    console.error(
      'Error: Authentication not configured.\n\n' +
      'Configure one of the following:\n' +
      '1. ANTHROPIC_API_KEY\n' +
      '2. AWS_ACCESS_KEY_ID + AWS_SECRET_ACCESS_KEY + AWS_REGION'
    );

    process.exit(1);
  }

  // Step 5: Validate model configuration.
  const model = process.env.ANTHROPIC_MODEL;

  if (!model) {
    console.error(
      'Error: ANTHROPIC_MODEL environment variable is required.'
    );

    process.exit(1);
  }

  console.log('Using model:', model);

  console.log(
    `Starting review for ${owner}/${repo} PR #${prNumber}`
  );

  try {

    // Step 6: Initialize PR fetcher.
    const prFetcher = new PRFetcher();

    // Step 7: Initialize orchestrator.
    // The orchestrator registers and delegates to all three
    // Claude SDK subagents.
    const orchestrator = new CodeReviewOrchestrator({
      prFetcher
    });

    // Step 8: Execute pull request review.
    const reviewReport = await orchestrator.reviewPullRequest(
      owner,
      repo,
      prNumber
    );

    // Step 9: Generate reports.
    const reportGenerator = new ReportGenerator();

    const markdownReport =
      reportGenerator.generateMarkdownReport(reviewReport);

    const htmlReport =
      reportGenerator.generateHTMLReport(reviewReport);

    const jsonReport =
      reportGenerator.generateJSONReport(reviewReport);

    // Step 10: Create reports directory.
    const reportsDir = path.join(
      process.cwd(),
      'reports'
    );

    await fs.mkdir(reportsDir, {
      recursive: true
    });

    // Step 11: Save reports.
    const filePrefix =
      `${owner}-${repo}-PR-${prNumber}`;

    await Promise.all([

      fs.writeFile(
        path.join(reportsDir, `${filePrefix}.md`),
        markdownReport,
        'utf-8'
      ),

      fs.writeFile(
        path.join(reportsDir, `${filePrefix}.html`),
        htmlReport,
        'utf-8'
      ),

      fs.writeFile(
        path.join(reportsDir, `${filePrefix}.json`),
        jsonReport,
        'utf-8'
      )

    ]);

    // Step 12: Display success.
    console.log(
      '\n✅ Pull request review completed successfully!'
    );

    console.log(`Reports saved to: ${reportsDir}`);

    console.log(`- ${filePrefix}.md`);
    console.log(`- ${filePrefix}.html`);
    console.log(`- ${filePrefix}.json`);

  } catch (error) {

    console.error(
      '\n❌ Error:',
      error instanceof Error
        ? error.message
        : error
    );

    process.exitCode = 1;
  }
}

// Start application.
main();
