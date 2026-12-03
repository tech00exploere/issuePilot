import 'package:flutter/material.dart';
import 'package:url_launcher/url_launcher.dart';

import '../models/models.dart';
import '../services/api_client.dart';
import '../theme/app_theme.dart';
import '../widgets/codebase_qa_tab.dart';
import '../widgets/file_explorer_tab.dart';
import '../widgets/issues_tab.dart';
import '../widgets/language_bar.dart';
import '../widgets/pull_requests_tab.dart';

class RepoWorkspaceScreen extends StatefulWidget {
  const RepoWorkspaceScreen({
    super.key,
    required this.repositoryId,
    required this.initialRepository,
    required this.apiClient,
  });

  final String repositoryId;
  final ConnectedRepository initialRepository;
  final IssuePilotApiClient apiClient;

  @override
  State<RepoWorkspaceScreen> createState() => _RepoWorkspaceScreenState();
}

class _RepoWorkspaceScreenState extends State<RepoWorkspaceScreen>
    with SingleTickerProviderStateMixin {
  late final TabController _tabController;

  RepoDetailsResponse? _details;
  RepoTreeResponse? _tree;
  RepositoryIndexStatusResponse? _indexStatus;
  String _activeBranch = '';
  String? _selectedPath;
  HighlightLineRange? _highlightRange;
  RepoFileContent? _fileContent;

  bool _loading = true;
  bool _loadingTree = false;
  bool _loadingFile = false;
  bool _syncing = false;
  String? _pageError;
  String? _fileError;

  @override
  void initState() {
    super.initState();
    _tabController = TabController(length: 5, vsync: this);
    _activeBranch = widget.initialRepository.defaultBranch;
    _loadWorkspace();
  }

  @override
  void dispose() {
    _tabController.dispose();
    super.dispose();
  }

  Future<void> _loadWorkspace() async {
    setState(() {
      _loading = true;
      _pageError = null;
    });

    try {
      final results = await Future.wait([
        widget.apiClient.getRepositoryDetails(widget.repositoryId),
        widget.apiClient.getRepositoryIndexStatus(widget.repositoryId),
      ]);
      if (!mounted) return;

      final details = results[0] as RepoDetailsResponse;
      final indexStatus = results[1] as RepositoryIndexStatusResponse;
      final defaultBranch = details.repository.defaultBranch;

      setState(() {
        _details = details;
        _indexStatus = indexStatus;
        _activeBranch = defaultBranch;
        _loadingTree = true;
      });

      final tree = await widget.apiClient.getRepositoryTree(
        widget.repositoryId,
        branch: defaultBranch,
      );
      if (!mounted) return;
      setState(() {
        _tree = tree;
        _loadingTree = false;
      });

      final readme = details.keyFiles.firstWhere(
        (file) => file.toLowerCase() == 'readme.md',
        orElse: () => details.keyFiles.isNotEmpty ? details.keyFiles.first : '',
      );
      if (readme.isNotEmpty) {
        _openFile(readme, defaultBranch);
      }
    } catch (e) {
      if (!mounted) return;
      setState(() => _pageError = e.toString());
    } finally {
      if (mounted) {
        setState(() {
          _loading = false;
          _loadingTree = false;
        });
      }
    }
  }

  Future<void> _openFile(
    String path,
    String branch, {
    HighlightLineRange? highlight,
  }) async {
    setState(() {
      _selectedPath = path;
      _highlightRange = highlight;
      _loadingFile = true;
      _fileError = null;
    });

    try {
      final content = await widget.apiClient.getRepositoryFile(
        widget.repositoryId,
        path,
        ref: branch,
      );
      if (!mounted) return;
      setState(() => _fileContent = content);
    } catch (e) {
      if (!mounted) return;
      setState(() {
        _fileContent = null;
        _fileError = e.toString();
      });
    } finally {
      if (mounted) setState(() => _loadingFile = false);
    }
  }

  Future<void> _switchBranch(String branch) async {
    setState(() {
      _activeBranch = branch;
      _loadingTree = true;
      _selectedPath = null;
      _highlightRange = null;
      _fileContent = null;
    });

    try {
      final tree = await widget.apiClient.getRepositoryTree(
        widget.repositoryId,
        branch: branch,
      );
      if (!mounted) return;
      setState(() => _tree = tree);
    } catch (e) {
      if (mounted) setState(() => _pageError = e.toString());
    } finally {
      if (mounted) setState(() => _loadingTree = false);
    }
  }

  Future<void> _syncRepo() async {
    setState(() => _syncing = true);
    try {
      final synced = await widget.apiClient.syncRepository(
        widget.repositoryId,
        branch: _activeBranch,
      );
      final refreshed =
          await widget.apiClient.getRepositoryDetails(widget.repositoryId);
      if (!mounted) return;
      setState(() {
        _tree = synced.tree;
        _details = refreshed;
      });
    } catch (e) {
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(content: Text('Sync failed: $e')),
        );
      }
    } finally {
      if (mounted) setState(() => _syncing = false);
    }
  }

  void _handleOpenCitation(CodeCitation citation) {
    final targetBranch = _indexStatus?.indexedBranch ?? _activeBranch;
    _tabController.animateTo(1);
    _openFile(
      citation.filePath,
      targetBranch,
      highlight: HighlightLineRange(
        startLine: citation.startLine,
        endLine: citation.endLine,
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final repo = _details?.repository ?? widget.initialRepository;

    return Scaffold(
      appBar: AppBar(
        title: Text(
          repo.fullName,
          overflow: TextOverflow.ellipsis,
          style: const TextStyle(fontSize: 16, fontWeight: FontWeight.bold),
        ),
        actions: [
          IconButton(
            tooltip: 'Sync metadata & tree',
            icon: _syncing
                ? const SizedBox(
                    width: 18,
                    height: 18,
                    child: CircularProgressIndicator(strokeWidth: 2),
                  )
                : const Icon(Icons.refresh),
            onPressed: _syncing ? null : _syncRepo,
          ),
          IconButton(
            tooltip: 'View on GitHub',
            icon: const Icon(Icons.open_in_new),
            onPressed: () => launchUrl(
              Uri.parse(repo.htmlUrl),
              mode: LaunchMode.externalApplication,
            ),
          ),
        ],
        bottom: TabBar(
          controller: _tabController,
          isScrollable: true,
          indicatorColor: AppColors.indigo,
          tabs: const [
            Tab(icon: Icon(Icons.info_outline, size: 18), text: 'Overview'),
            Tab(icon: Icon(Icons.account_tree_outlined, size: 18), text: 'Explorer'),
            Tab(icon: Icon(Icons.auto_awesome_outlined, size: 18), text: 'AI Q&A'),
            Tab(icon: Icon(Icons.bug_report_outlined, size: 18), text: 'Issues'),
            Tab(icon: Icon(Icons.call_split, size: 18), text: 'PRs'),
          ],
        ),
      ),
      body: _loading
          ? const Center(child: CircularProgressIndicator())
          : _pageError != null
              ? Center(
                  child: Padding(
                    padding: const EdgeInsets.all(24),
                    child: Text(
                      _pageError!,
                      style: const TextStyle(color: AppColors.rose),
                    ),
                  ),
                )
              : TabBarView(
                  controller: _tabController,
                  children: [
                    _buildOverviewTab(),
                    FileExplorerTab(
                      entries: _tree?.entries ?? const [],
                      truncated: _tree?.truncated ?? false,
                      loadingTree: _loadingTree,
                      selectedPath: _selectedPath,
                      fileContent: _fileContent,
                      loadingFile: _loadingFile,
                      fileError: _fileError,
                      highlightRange: _highlightRange,
                      onSelectFile: (path) => _openFile(path, _activeBranch),
                      onExpandTruncatedFolder: (path) async {
                        final res = await widget.apiClient.getRepositoryTree(
                          widget.repositoryId,
                          branch: _activeBranch,
                          path: path,
                        );
                        return res.entries;
                      },
                    ),
                    CodebaseQaTab(
                      repositoryId: widget.repositoryId,
                      repoFullName: repo.fullName,
                      activeBranch: _activeBranch,
                      apiClient: widget.apiClient,
                      initialStatus: _indexStatus,
                      onStatusChange: (next) => setState(() => _indexStatus = next),
                      onOpenCitation: _handleOpenCitation,
                    ),
                    IssuesTab(
                      repositoryId: widget.repositoryId,
                      repoFullName: repo.fullName,
                      apiClient: widget.apiClient,
                      onOpenCitation: _handleOpenCitation,
                    ),
                    PullRequestsTab(
                      repositoryId: widget.repositoryId,
                      apiClient: widget.apiClient,
                    ),
                  ],
                ),
    );
  }

  Widget _buildOverviewTab() {
    final details = _details!;
    final repo = details.repository;

    return ListView(
      padding: const EdgeInsets.all(16),
      children: [
        Card(
          child: Padding(
            padding: const EdgeInsets.all(16),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                if (repo.description != null && repo.description!.isNotEmpty) ...[
                  Text(
                    repo.description!,
                    style: const TextStyle(
                      fontSize: 13.5,
                      color: AppColors.textSecondary,
                      height: 1.5,
                    ),
                  ),
                  const SizedBox(height: 14),
                ],
                Wrap(
                  spacing: 14,
                  runSpacing: 8,
                  children: [
                    _metricChip(Icons.star_border, '${repo.starsCount} stars'),
                    _metricChip(Icons.call_split, '${repo.forksCount} forks'),
                    _metricChip(Icons.adjust, '${repo.openIssuesCount} issues'),
                    if (_tree != null)
                      _metricChip(
                        Icons.folder_copy_outlined,
                        '${_tree!.totalEntries} items',
                      ),
                  ],
                ),
                const SizedBox(height: 14),
                Row(
                  children: [
                    const Icon(Icons.alt_route, size: 16, color: AppColors.textSecondary),
                    const SizedBox(width: 8),
                    const Text('Branch:', style: TextStyle(fontSize: 12)),
                    const SizedBox(width: 8),
                    DropdownButton<String>(
                      value: _activeBranch,
                      dropdownColor: AppColors.surfaceElevated,
                      underline: const SizedBox.shrink(),
                      style: const TextStyle(
                        fontFamily: 'monospace',
                        fontSize: 12,
                        color: Colors.white,
                      ),
                      items: (details.branches.isNotEmpty
                              ? details.branches.map((b) => b.name).toList()
                              : [repo.defaultBranch])
                          .map(
                            (name) => DropdownMenuItem(value: name, child: Text(name)),
                          )
                          .toList(),
                      onChanged: (next) {
                        if (next != null) _switchBranch(next);
                      },
                    ),
                  ],
                ),
              ],
            ),
          ),
        ),
        const SizedBox(height: 12),
        Card(
          child: Padding(
            padding: const EdgeInsets.all(16),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                const Text(
                  'Languages',
                  style: TextStyle(fontSize: 13, fontWeight: FontWeight.w600),
                ),
                const SizedBox(height: 12),
                LanguageBar(stats: details.languageStats),
              ],
            ),
          ),
        ),
        const SizedBox(height: 12),
        Card(
          child: Padding(
            padding: const EdgeInsets.all(16),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                const Text(
                  'Recommended Starting Files',
                  style: TextStyle(fontSize: 13, fontWeight: FontWeight.w600),
                ),
                const SizedBox(height: 10),
                if (details.keyFiles.isEmpty)
                  const Text(
                    'No standard entry files detected yet.',
                    style: TextStyle(fontSize: 12, color: AppColors.textSecondary),
                  )
                else
                  Wrap(
                    spacing: 8,
                    runSpacing: 6,
                    children: [
                      for (final path in details.keyFiles)
                        ActionChip(
                          label: Text(
                            path,
                            style: const TextStyle(
                              fontSize: 11,
                              fontFamily: 'monospace',
                            ),
                          ),
                          onPressed: () {
                            _tabController.animateTo(1);
                            _openFile(path, _activeBranch);
                          },
                        ),
                    ],
                  ),
              ],
            ),
          ),
        ),
        if (details.contributors.isNotEmpty) ...[
          const SizedBox(height: 12),
          Card(
            child: Padding(
              padding: const EdgeInsets.all(16),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  const Text(
                    'Top Contributors',
                    style: TextStyle(fontSize: 13, fontWeight: FontWeight.w600),
                  ),
                  const SizedBox(height: 10),
                  Wrap(
                    spacing: 10,
                    runSpacing: 8,
                    children: [
                      for (final contributor in details.contributors.take(8))
                        Tooltip(
                          message:
                              '${contributor.login} (${contributor.contributions} commits)',
                          child: CircleAvatar(
                            radius: 18,
                            backgroundImage: contributor.avatarUrl.isNotEmpty
                                ? NetworkImage(contributor.avatarUrl)
                                : null,
                            child: contributor.avatarUrl.isEmpty
                                ? Text(contributor.login.substring(0, 1).toUpperCase())
                                : null,
                          ),
                        ),
                    ],
                  ),
                ],
              ),
            ),
          ),
        ],
        const SizedBox(height: 12),
        Card(
          child: Padding(
            padding: const EdgeInsets.all(16),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: const [
                Text(
                  'Completed Phases',
                  style: TextStyle(fontSize: 13, fontWeight: FontWeight.w600),
                ),
                SizedBox(height: 8),
                Text(
                  '• Phase 1–2: Explorer, code citations & RAG Q&A\n• Phase 3: AI issue discovery & task breakdown\n• Phase 4: Contribution & PR tracking dashboard',
                  style: TextStyle(
                    fontSize: 12,
                    color: AppColors.textSecondary,
                    height: 1.5,
                  ),
                ),
              ],
            ),
          ),
        ),
      ],
    );
  }

  Widget _metricChip(IconData icon, String label) {
    return Row(
      mainAxisSize: MainAxisSize.min,
      children: [
        Icon(icon, size: 15, color: AppColors.amber),
        const SizedBox(width: 5),
        Text(label, style: const TextStyle(fontSize: 12)),
      ],
    );
  }
}
