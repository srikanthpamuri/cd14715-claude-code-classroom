
import * as dotenv from 'dotenv';
import { withRetry } from '../utils/error-handler';

dotenv.config();

interface GitHubPullRequest {
  head: {
    sha: string;
  };
}

interface GitHubPullRequestFile {
  filename: string;
  status: string;
}

interface GitHubContentResponse {
  type: string;
  encoding: string;
  content?: string;
  download_url?: string | null;
}

export class PRFetcher {
  private readonly token: string | undefined;

  private readonly baseUrl = 'https://api.github.com';

  // Stores the PR head SHA for the current repository.
  private readonly headRefs = new Map<string, string>();

  constructor() {
    this.token =
      process.env.GITHUB_TOKEN ||
      process.env.GITHUB_PERSONAL_ACCESS_TOKEN;
  }

  /**
   * Common headers for GitHub API requests
   */
  private getHeaders(): Record<string, string> {
    const headers: Record<string, string> = {
      Accept: 'application/vnd.github+json',
      'X-GitHub-Api-Version': '2022-11-28'
    };

    if (this.token) {
      headers.Authorization = `Bearer ${this.token}`;
    }

    return headers;
  }

  /**
   * Retry temporary GitHub API failures.
   */
  private async fetchWithRetry(
    url: string,
    init?: RequestInit
  ): Promise<Response> {
    return withRetry(async () => {
      const response = await fetch(url, init);

      if (
        response.status === 429 ||
        response.status >= 500
      ) {
        throw new Error(
          `Temporary GitHub API error: ${response.status}`
        );
      }

      return response;
    });
  }

  /**
   * Fetch PR metadata and obtain its head commit SHA.
   */
  private async getPullRequestHeadSha(
    owner: string,
    repo: string,
    prNumber: number
  ): Promise<string> {
    const url =
      `${this.baseUrl}/repos/${encodeURIComponent(owner)}` +
      `/${encodeURIComponent(repo)}/pulls/${prNumber}`;

    const response = await this.fetchWithRetry(url, {
      method: 'GET',
      headers: this.getHeaders()
    });

    if (!response.ok) {
      throw new Error(
        `Unable to fetch pull request metadata: ${response.status} ${response.statusText}`
      );
    }

    const pullRequest =
      await response.json() as GitHubPullRequest;

    if (!pullRequest.head?.sha) {
      throw new Error('GitHub did not return a PR head SHA.');
    }

    return pullRequest.head.sha;
  }

  /**
   * Fetch all changed files in a pull request.
   */
  async getPullRequestFiles(
    owner: string,
    repo: string,
    prNumber: number
  ): Promise<string[]> {
    console.log(
      `Fetching PR #${prNumber} from ${owner}/${repo}`
    );

    // Get the exact commit associated with the PR.
    const headSha = await this.getPullRequestHeadSha(
      owner,
      repo,
      prNumber
    );

    // Store the SHA for subsequent file-content requests.
    const repositoryKey = `${owner}/${repo}`;

    this.headRefs.set(repositoryKey, headSha);

    console.log(`PR head SHA: ${headSha}`);

    const files: string[] = [];

    let page = 1;

    while (true) {
      const url =
        `${this.baseUrl}/repos/${encodeURIComponent(owner)}` +
        `/${encodeURIComponent(repo)}/pulls/${prNumber}/files` +
        `?per_page=100&page=${page}`;

      const response = await this.fetchWithRetry(url, {
        method: 'GET',
        headers: this.getHeaders()
      });

      if (!response.ok) {
        throw new Error(
          `GitHub API error: ${response.status} ${response.statusText}`
        );
      }

      const data =
        await response.json() as GitHubPullRequestFile[];

      if (!Array.isArray(data)) {
        throw new Error('Unexpected response from GitHub API.');
      }

      // Exclude deleted files.
      files.push(
        ...data
          .filter((file) => file.status !== 'removed')
          .map((file) => file.filename)
      );

      if (data.length < 100) {
        break;
      }

      page++;

      // GitHub's endpoint supports a maximum of 3000 files.
      if (page > 30) {
        break;
      }
    }

    console.log(`Found ${files.length} changed files.`);

    return files;
  }

  /**
   * Fetch file content from the PR's exact head commit.
   */
  async getFileContent(
    owner: string,
    repo: string,
    filePath: string
  ): Promise<string> {
    console.log(`Fetching PR version of file: ${filePath}`);

    const repositoryKey = `${owner}/${repo}`;

    const headSha = this.headRefs.get(repositoryKey);

    if (!headSha) {
      throw new Error(
        `PR head SHA not found for ${repositoryKey}. ` +
        'Call getPullRequestFiles() before fetching file content.'
      );
    }

    const encodedPath = filePath
      .split('/')
      .map(encodeURIComponent)
      .join('/');

    const url =
      `${this.baseUrl}/repos/${encodeURIComponent(owner)}` +
      `/${encodeURIComponent(repo)}/contents/${encodedPath}` +
      `?ref=${encodeURIComponent(headSha)}`;

    const response = await this.fetchWithRetry(url, {
      method: 'GET',
      headers: this.getHeaders()
    });

    if (!response.ok) {
      throw new Error(
        `Unable to fetch ${filePath}: ` +
        `${response.status} ${response.statusText}`
      );
    }

    const data =
      await response.json() as GitHubContentResponse;

    if (data.type !== 'file') {
      throw new Error(
        `${filePath} is not a regular file.`
      );
    }

    if (data.encoding === 'base64' && data.content) {
      return Buffer.from(
        data.content,
        'base64'
      ).toString('utf-8');
    }

    if (data.download_url) {
      const downloadResponse = await this.fetchWithRetry(data.download_url);

      if (!downloadResponse.ok) {
        throw new Error(
          `Unable to download file content: ${filePath}`
        );
      }

      return await downloadResponse.text();
    }

    throw new Error(
      `No readable content returned for ${filePath}.`
    );
  }
}
