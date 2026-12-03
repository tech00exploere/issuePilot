import 'package:flutter/material.dart';

import '../models/models.dart';
import '../services/api_client.dart';
import '../theme/app_theme.dart';
import '../utils/file_tree.dart';
import '../widgets/contributions_tab.dart';
import 'repo_workspace_screen.dart';

const List<String> _starterRepos = [
  'immich-app/immich',
  'TwiN/gatus',
  'expressjs/express',
  'flutter/flutter',
];

class DashboardScreen extends StatefulWidget {
  const DashboardScreen({
    super.key,
    required this.user,
    required this.apiClient,
    required this.onSignOut,
  });

  final AuthUser user;
  final IssuePilotApiClient apiClient;
  final Future<void> Function() onSignOut;

  @override
  State<DashboardScreen> createState() => _DashboardScreenState();
}

class _DashboardScreenState extends State<DashboardScreen> {
  final _connectController = TextEditingController();
  final _githubSearchController = TextEditingController();

  int _tabIndex = 0;
  List<ConnectedRepository> _connectedRepos = [];
  List<GitHubAvailableRepo> _availableRepos = [];
  bool _loading = true;
  bool _loadingAvailable = false;
  String? _connectingKey;
  String? _errorMessage;

  @override
  void initState() {
    super.initState();
    _loadData();
  }

  @override
  void dispose() {
    _connectController.dispose();
    _githubSearchController.dispose();
    super.dispose();
  }

  Future<void> _loadData() async {
    setState(() {
      _loading = true;
      _errorMessage = null;
    });

    try {
      final connected = await widget.apiClient.listConnectedRepositories();
      if (!mounted) return;
      setState(() => _connectedRepos = connected);

      setState(() => _loadingAvailable = true);
      widget.apiClient
          .listAvailableGitHubRepos()
          .then((repos) {
            if (mounted) setState(() => _availableRepos = repos);
          })
          .catchError((_) {})
          .whenComplete(() {
            if (mounted) setState(() => _loadingAvailable = false);
          });
    } catch (e) {
      if (!mounted) return;
      setState(() => _errorMessage = e.toString());
    } finally {
      if (mounted) {
        setState(() => _loading = false);
      }
    }
  }

  Future<void> _connectRepo(String repoInput, {bool openImmediately = true}) async {
    final trimmed = repoInput.trim();
    if (trimmed.isEmpty) return;

    setState(() {
      _connectingKey = trimmed;
      _errorMessage = null;
    });

    try {
      final repo = await widget.apiClient.connectRepository(trimmed);
      if (!mounted) return;
      setState(() {
        _connectedRepos = [
          repo,
          ..._connectedRepos.where((item) => item.id != repo.id),
        ];
        if (trimmed == _connectController.text.trim()) {
          _connectController.clear();
        }
      });

      if (openImmediately && mounted) {
        await _openWorkspace(repo);
      }
    } catch (e) {
      if (!mounted) return;
      setState(() => _errorMessage = e.toString());
    } finally {
      if (mounted) {
        setState(() => _connectingKey = null);
      }
    }
  }

  Future<void> _openWorkspace(ConnectedRepository repo) async {
    await Navigator.of(context).push(
      MaterialPageRoute<void>(
        builder: (_) => RepoWorkspaceScreen(
          repositoryId: repo.id,
          initialRepository: repo,
          apiClient: widget.apiClient,
        ),
      ),
    );
    await _loadData();
  }

  Future<void> _syncRepo(String repoId) async {
    try {
      final synced = await widget.apiClient.syncRepository(repoId);
      if (!mounted) return;
      setState(() {
        _connectedRepos = _connectedRepos
            .map((item) => item.id == repoId ? synced.repository : item)
            .toList();
      });
    } catch (e) {
      if (!mounted) return;
      setState(() => _errorMessage = e.toString());
    }
  }

  Future<void> _disconnectRepo(String repoId) async {
    try {
      await widget.apiClient.disconnectRepository(repoId);
      if (!mounted) return;
      setState(() {
        _connectedRepos = _connectedRepos.where((item) => item.id != repoId).toList();
      });
    } catch (e) {
      if (!mounted) return;
      setState(() => _errorMessage = e.toString());
    }
  }

  @override
  Widget build(BuildContext context) {
    final connectedNames =
        _connectedRepos.map((e) => e.fullName.toLowerCase()).toSet();

    final searchQ = _githubSearchController.text.trim().toLowerCase();
    final filteredAvailable = searchQ.isEmpty
        ? _availableRepos
        : _availableRepos.where((r) {
            return r.fullName.toLowerCase().contains(searchQ) ||
                (r.description?.toLowerCase().contains(searchQ) ?? false) ||
                (r.primaryLanguage?.toLowerCase().contains(searchQ) ?? false);
          }).toList();

    return Scaffold(
      appBar: AppBar(
        title: Row(
          children: [
            const Icon(Icons.explore, color: AppColors.indigo, size: 22),
            const SizedBox(width: 8),
            const Text('IssuePilot', style: TextStyle(fontWeight: FontWeight.bold)),
          ],
        ),
        actions: [
          Padding(
            padding: const EdgeInsets.only(right: 4),
            child: Chip(
              label: Text(
                '@${widget.user.username}',
                style: const TextStyle(fontSize: 12),
              ),
              backgroundColor: AppColors.surface,
              side: const BorderSide(color: AppColors.border),
            ),
          ),
          IconButton(
            tooltip: 'Sign out',
            icon: const Icon(Icons.logout, size: 20),
            onPressed: () => widget.onSignOut(),
          ),
        ],
      ),
      bottomNavigationBar: NavigationBar(
        backgroundColor: AppColors.surface,
        selectedIndex: _tabIndex,
        onDestinationSelected: (idx) => setState(() => _tabIndex = idx),
        destinations: [
          NavigationDestination(
            icon: const Icon(Icons.workspaces_outline),
            selectedIcon: const Icon(Icons.workspaces),
            label: 'Workspaces (${_connectedRepos.length})',
          ),
          const NavigationDestination(
            icon: Icon(Icons.folder_shared_outlined),
            selectedIcon: Icon(Icons.folder_shared),
            label: 'My GitHub',
          ),
          const NavigationDestination(
            icon: Icon(Icons.track_changes_outlined),
            selectedIcon: Icon(Icons.track_changes),
            label: 'Contributions',
          ),
        ],
      ),
      body: _tabIndex == 2
          ? ContributionsTab(
              apiClient: widget.apiClient,
              connectedRepos: _connectedRepos,
              onOpenRepoWorkspace: (repo) {
                Navigator.of(context).push(
                  MaterialPageRoute(
                    builder: (_) => RepoWorkspaceScreen(
                      repositoryId: repo.id,
                      initialRepository: repo,
                      apiClient: widget.apiClient,
                    ),
                  ),
                );
              },
            )
          : RefreshIndicator(
              onRefresh: _loadData,
              child: _tabIndex == 0
                  ? _buildWorkspacesTab(connectedNames)
                  : _buildMyGitHubTab(filteredAvailable, connectedNames),
            ),
    );
  }

  Widget _buildWorkspacesTab(Set<String> connectedNames) {
    return ListView(
      padding: const EdgeInsets.all(16),
      children: [
        Card(
          child: Padding(
            padding: const EdgeInsets.all(16),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                const Text(
                  'Connect a Repository',
                  style: TextStyle(fontSize: 16, fontWeight: FontWeight.bold),
                ),
                const SizedBox(height: 4),
                const Text(
                  'Enter owner/repo or paste a GitHub URL',
                  style: TextStyle(fontSize: 12, color: AppColors.textSecondary),
                ),
                const SizedBox(height: 12),
                Row(
                  children: [
                    Expanded(
                      child: TextField(
                        controller: _connectController,
                        style: const TextStyle(fontSize: 13),
                        decoration: const InputDecoration(
                          hintText: 'e.g. immich-app/immich',
                          prefixIcon: Icon(Icons.folder_outlined, size: 18),
                        ),
                        onSubmitted: (val) => _connectRepo(val),
                      ),
                    ),
                    const SizedBox(width: 8),
                    FilledButton(
                      onPressed: _connectingKey != null
                          ? null
                          : () => _connectRepo(_connectController.text),
                      style: FilledButton.styleFrom(
                        backgroundColor: AppColors.indigo,
                        padding: const EdgeInsets.symmetric(
                          horizontal: 16,
                          vertical: 14,
                        ),
                      ),
                      child: _connectingKey != null
                          ? const SizedBox(
                              width: 16,
                              height: 16,
                              child: CircularProgressIndicator(strokeWidth: 2),
                            )
                          : const Text('Explore'),
                    ),
                  ],
                ),
                const SizedBox(height: 12),
                Wrap(
                  spacing: 8,
                  runSpacing: 6,
                  children: [
                    for (final slug in _starterRepos)
                      ActionChip(
                        label: Text(
                          connectedNames.contains(slug.toLowerCase())
                              ? slug
                              : '+ $slug',
                          style: const TextStyle(
                            fontSize: 11,
                            fontFamily: 'monospace',
                          ),
                        ),
                        onPressed: _connectingKey != null
                            ? null
                            : () => _connectRepo(slug),
                      ),
                  ],
                ),
              ],
            ),
          ),
        ),
        if (_errorMessage != null) ...[
          const SizedBox(height: 12),
          Container(
            padding: const EdgeInsets.all(12),
            decoration: BoxDecoration(
              color: AppColors.rose.withValues(alpha: 0.12),
              borderRadius: BorderRadius.circular(12),
              border: Border.all(color: AppColors.rose.withValues(alpha: 0.35)),
            ),
            child: Text(
              _errorMessage!,
              style: const TextStyle(fontSize: 12, color: Color(0xFFFDA4AF)),
            ),
          ),
        ],
        const SizedBox(height: 16),
        Text(
          'Connected Workspaces (${_connectedRepos.length})',
          style: const TextStyle(fontSize: 15, fontWeight: FontWeight.w600),
        ),
        const SizedBox(height: 10),
        if (_loading)
          const Center(
            child: Padding(
              padding: EdgeInsets.all(32),
              child: CircularProgressIndicator(),
            ),
          )
        else if (_connectedRepos.isEmpty)
          Card(
            child: Padding(
              padding: const EdgeInsets.all(24),
              child: Column(
                children: const [
                  Icon(Icons.folder_open, size: 36, color: AppColors.textSecondary),
                  SizedBox(height: 10),
                  Text(
                    'No repositories connected yet',
                    style: TextStyle(fontWeight: FontWeight.w600),
                  ),
                  SizedBox(height: 4),
                  Text(
                    'Tap one of the popular repositories above or switch to My GitHub.',
                    textAlign: TextAlign.center,
                    style: TextStyle(fontSize: 12, color: AppColors.textSecondary),
                  ),
                ],
              ),
            ),
          )
        else
          for (final repo in _connectedRepos) _buildRepoCard(repo),
      ],
    );
  }

  Widget _buildRepoCard(ConnectedRepository repo) {
    final badgeColor = switch (repo.indexStatus) {
      'ready' => AppColors.emerald,
      'indexing' => AppColors.indigo,
      'failed' => AppColors.rose,
      _ => AppColors.textSecondary,
    };

    final badgeLabel = switch (repo.indexStatus) {
      'ready' => 'AI Ready · ${repo.indexedChunksCount} chunks',
      'indexing' => 'AI Indexing...',
      'failed' => 'AI Index Failed',
      _ => 'Not Indexed for AI Q&A',
    };

    return Padding(
      padding: const EdgeInsets.only(bottom: 12),
      child: Card(
        child: InkWell(
          borderRadius: BorderRadius.circular(16),
          onTap: () => _openWorkspace(repo),
          child: Padding(
            padding: const EdgeInsets.all(16),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Row(
                  children: [
                    Expanded(
                      child: Text(
                        repo.fullName,
                        style: const TextStyle(
                          fontSize: 15,
                          fontWeight: FontWeight.bold,
                        ),
                      ),
                    ),
                    PopupMenuButton<String>(
                      onSelected: (value) {
                        if (value == 'sync') {
                          _syncRepo(repo.id);
                        } else if (value == 'remove') {
                          _disconnectRepo(repo.id);
                        }
                      },
                      itemBuilder: (_) => const [
                        PopupMenuItem(value: 'sync', child: Text('Sync metadata & tree')),
                        PopupMenuItem(value: 'remove', child: Text('Remove workspace')),
                      ],
                    ),
                  ],
                ),
                if (repo.description != null && repo.description!.isNotEmpty) ...[
                  const SizedBox(height: 4),
                  Text(
                    repo.description!,
                    maxLines: 2,
                    overflow: TextOverflow.ellipsis,
                    style: const TextStyle(
                      fontSize: 12,
                      color: AppColors.textSecondary,
                    ),
                  ),
                ],
                const SizedBox(height: 12),
                Wrap(
                  spacing: 12,
                  runSpacing: 6,
                  crossAxisAlignment: WrapCrossAlignment.center,
                  children: [
                    if (repo.primaryLanguage != null)
                      Row(
                        mainAxisSize: MainAxisSize.min,
                        children: [
                          Container(
                            width: 8,
                            height: 8,
                            decoration: BoxDecoration(
                              color: languageColor(repo.primaryLanguage),
                              shape: BoxShape.circle,
                            ),
                          ),
                          const SizedBox(width: 5),
                          Text(
                            repo.primaryLanguage!,
                            style: const TextStyle(fontSize: 12),
                          ),
                        ],
                      ),
                    _statPill(Icons.star_border, '${repo.starsCount}'),
                    _statPill(Icons.call_split, '${repo.forksCount}'),
                    _statPill(Icons.adjust, '${repo.openIssuesCount}'),
                  ],
                ),
                const SizedBox(height: 12),
                Row(
                  children: [
                    Container(
                      padding: const EdgeInsets.symmetric(
                        horizontal: 10,
                        vertical: 4,
                      ),
                      decoration: BoxDecoration(
                        color: badgeColor.withValues(alpha: 0.14),
                        borderRadius: BorderRadius.circular(99),
                        border: Border.all(
                          color: badgeColor.withValues(alpha: 0.35),
                        ),
                      ),
                      child: Text(
                        badgeLabel,
                        style: TextStyle(
                          fontSize: 11,
                          fontWeight: FontWeight.w500,
                          color: badgeColor,
                        ),
                      ),
                    ),
                    const Spacer(),
                    const Text(
                      'Open',
                      style: TextStyle(
                        fontSize: 12,
                        fontWeight: FontWeight.w600,
                        color: AppColors.indigo,
                      ),
                    ),
                    const SizedBox(width: 4),
                    const Icon(
                      Icons.arrow_forward,
                      size: 14,
                      color: AppColors.indigo,
                    ),
                  ],
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }

  Widget _statPill(IconData icon, String label) {
    return Row(
      mainAxisSize: MainAxisSize.min,
      children: [
        Icon(icon, size: 14, color: AppColors.textSecondary),
        const SizedBox(width: 4),
        Text(
          label,
          style: const TextStyle(fontSize: 12, color: AppColors.textSecondary),
        ),
      ],
    );
  }

  Widget _buildMyGitHubTab(
    List<GitHubAvailableRepo> repos,
    Set<String> connectedNames,
  ) {
    return ListView(
      padding: const EdgeInsets.all(16),
      children: [
        TextField(
          controller: _githubSearchController,
          onChanged: (_) => setState(() {}),
          decoration: const InputDecoration(
            hintText: 'Search your accessible GitHub repositories...',
            prefixIcon: Icon(Icons.search, size: 18),
          ),
        ),
        const SizedBox(height: 12),
        if (_loadingAvailable)
          const Center(
            child: Padding(
              padding: EdgeInsets.all(32),
              child: CircularProgressIndicator(),
            ),
          )
        else if (repos.isEmpty)
          const Padding(
            padding: EdgeInsets.all(32),
            child: Center(
              child: Text(
                'No accessible repositories matched your filter.',
                style: TextStyle(color: AppColors.textSecondary),
              ),
            ),
          )
        else
          for (final repo in repos)
            Card(
              margin: const EdgeInsets.only(bottom: 10),
              child: ListTile(
                title: Text(
                  repo.fullName,
                  style: const TextStyle(
                    fontSize: 14,
                    fontWeight: FontWeight.w600,
                  ),
                ),
                subtitle: repo.description != null
                    ? Text(
                        repo.description!,
                        maxLines: 2,
                        overflow: TextOverflow.ellipsis,
                        style: const TextStyle(
                          fontSize: 12,
                          color: AppColors.textSecondary,
                        ),
                      )
                    : null,
                trailing: FilledButton(
                  onPressed: _connectingKey != null
                      ? null
                      : () => _connectRepo(repo.fullName),
                  style: FilledButton.styleFrom(
                    backgroundColor: connectedNames.contains(repo.fullName.toLowerCase())
                        ? AppColors.emerald.withValues(alpha: 0.2)
                        : AppColors.indigo,
                    foregroundColor: connectedNames.contains(repo.fullName.toLowerCase())
                        ? AppColors.emerald
                        : Colors.white,
                  ),
                  child: Text(
                    _connectingKey == repo.fullName
                        ? '...'
                        : connectedNames.contains(repo.fullName.toLowerCase())
                            ? 'Open'
                            : 'Connect',
                  ),
                ),
              ),
            ),
      ],
    );
  }
}
