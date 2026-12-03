export interface GitHubUserProfile {
  id: number;
  login: string;
  name: string | null;
  avatar_url: string;
  email: string | null;
}

export interface GitHubEmailEntry {
  email: string;
  primary: boolean;
  verified: boolean;
  visibility: string | null;
}

export interface GitHubRepoPayload {
  id: number;
  name: string;
  full_name: string;
  description: string | null;
  default_branch: string;
  private: boolean;
  html_url: string;
  language: string | null;
  stargazers_count: number;
  forks_count: number;
  open_issues_count: number;
  topics?: string[];
  updated_at: string;
  owner: {
    login: string;
  };
}

export interface GitHubBranchPayload {
  name: string;
  protected: boolean;
  commit: {
    sha: string;
    commit?: {
      tree?: {
        sha: string;
      };
    };
  };
}

export interface GitHubContributorPayload {
  login?: string;
  avatar_url?: string;
  html_url?: string;
  contributions: number;
}

export interface GitHubTreeResponsePayload {
  sha: string;
  truncated: boolean;
  tree: Array<{
    path: string;
    mode: string;
    type: 'blob' | 'tree' | 'commit';
    sha: string;
    size?: number;
  }>;
}

export interface GitHubContentPayload {
  type: 'file' | 'dir' | 'symlink' | 'submodule';
  name: string;
  path: string;
  sha: string;
  size: number;
  html_url: string | null;
  encoding?: string;
  content?: string;
}

export interface GitHubIssueLabelPayload {
  name: string;
  color: string;
  description?: string | null;
}

export interface GitHubIssuePayload {
  number: number;
  title: string;
  body: string | null;
  state: 'open' | 'closed';
  html_url: string;
  comments: number;
  created_at: string;
  updated_at: string;
  pull_request?: unknown;
  user: {
    login: string;
    avatar_url?: string;
  } | null;
  assignees?: Array<{ login: string }>;
  labels: GitHubIssueLabelPayload[];
}

export interface GitHubIssueCommentPayload {
  id: number;
  body: string;
  html_url: string;
  created_at: string;
  user: {
    login: string;
    avatar_url?: string;
  } | null;
}

export interface GitHubPullRequestPayload {
  id: number;
  number: number;
  title: string;
  html_url: string;
  state: 'open' | 'closed';
  draft?: boolean;
  user: {
    login: string;
    avatar_url?: string | null;
  } | null;
  labels?: Array<{
    id?: number;
    name: string;
    color?: string | null;
    description?: string | null;
  }>;
  requested_reviewers?: Array<{
    login: string;
  }>;
  head?: {
    ref?: string | null;
  } | null;
  base?: {
    ref?: string | null;
    repo?: {
      full_name?: string;
    } | null;
  } | null;
  comments?: number;
  review_comments?: number;
  commits?: number;
  additions?: number;
  deletions?: number;
  changed_files?: number;
  created_at: string;
  updated_at: string;
  merged_at: string | null;
  pull_request?: {
    merged_at?: string | null;
  } | null;
}

export interface GitHubPullRequestReviewPayload {
  id: number;
  user: {
    login: string;
  } | null;
  state: 'APPROVED' | 'CHANGES_REQUESTED' | 'COMMENTED' | 'DISMISSED' | 'PENDING' | string;
  submitted_at?: string | null;
}

export interface GitHubSearchIssueItemPayload {
  id: number;
  number: number;
  title: string;
  html_url: string;
  repository_url: string;
  state: 'open' | 'closed';
  draft?: boolean;
  comments: number;
  created_at: string;
  updated_at: string;
  user: {
    login: string;
    avatar_url?: string | null;
  } | null;
  labels: Array<{
    id?: number;
    name: string;
    color?: string | null;
    description?: string | null;
  }>;
  pull_request?: {
    url?: string;
    html_url?: string;
    merged_at?: string | null;
  } | null;
}

export interface GitHubSearchIssuesResponsePayload {
  total_count: number;
  incomplete_results: boolean;
  items: GitHubSearchIssueItemPayload[];
}
