import 'package:flutter/material.dart';

import '../models/models.dart';
import '../screens/issue_detail_screen.dart';
import '../services/api_client.dart';
import '../theme/app_theme.dart';

class IssuesTab extends StatefulWidget {
  const IssuesTab({
    super.key,
    required this.repositoryId,
    required this.repoFullName,
    required this.apiClient,
    required this.onOpenCitation,
  });

  final String repositoryId;
  final String repoFullName;
  final IssuePilotApiClient apiClient;
  final ValueChanged<CodeCitation> onOpenCitation;

  @override
  State<IssuesTab> createState() => _IssuesTabState();
}

class _IssuesTabState extends State<IssuesTab> {
  final _searchController = TextEditingController();
  String _filter = 'all';
  String _sort = 'recommended';
  List<GitHubIssueItem> _issues = [];
  bool _loading = true;
  String? _errorMessage;

  @override
  void initState() {
    super.initState();
    _loadIssues();
  }

  @override
  void dispose() {
    _searchController.dispose();
    super.dispose();
  }

  Future<void> _loadIssues() async {
    setState(() {
      _loading = true;
      _errorMessage = null;
    });

    try {
      final items = await widget.apiClient.listRepositoryIssues(
        widget.repositoryId,
        filter: _filter,
        sort: _sort,
        search: _searchController.text,
      );
      if (!mounted) return;
      setState(() => _issues = items);
    } catch (e) {
      if (mounted) setState(() => _errorMessage = e.toString());
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  Color _difficultyColor(String difficulty) {
    return switch (difficulty) {
      'beginner' => AppColors.emerald,
      'advanced' => AppColors.rose,
      _ => AppColors.amber,
    };
  }

  @override
  Widget build(BuildContext context) {
    return Column(
      children: [
        Padding(
          padding: const EdgeInsets.fromLTRB(12, 12, 12, 8),
          child: Column(
            children: [
              TextField(
                controller: _searchController,
                onSubmitted: (_) => _loadIssues(),
                style: const TextStyle(fontSize: 13),
                decoration: InputDecoration(
                  hintText: 'Search open issues by title, label, or #...',
                  prefixIcon: const Icon(Icons.search, size: 18),
                  suffixIcon: IconButton(
                    icon: const Icon(Icons.refresh, size: 18),
                    onPressed: _loadIssues,
                  ),
                ),
              ),
              const SizedBox(height: 10),
              SingleChildScrollView(
                scrollDirection: Axis.horizontal,
                child: Row(
                  children: [
                    _filterChip('all', 'All Open'),
                    const SizedBox(width: 8),
                    _filterChip('beginner', 'Beginner Friendly'),
                    const SizedBox(width: 8),
                    _filterChip('unassigned', 'Unassigned'),
                    const SizedBox(width: 12),
                    ActionChip(
                      avatar: const Icon(Icons.sort, size: 15),
                      label: Text(
                        _sort == 'recommended' ? 'Sort: Starter' : 'Sort: Recent',
                        style: const TextStyle(fontSize: 12),
                      ),
                      onPressed: () {
                        setState(() {
                          _sort =
                              _sort == 'recommended' ? 'updated' : 'recommended';
                        });
                        _loadIssues();
                      },
                    ),
                  ],
                ),
              ),
            ],
          ),
        ),
        const Divider(height: 1),
        Expanded(
          child: RefreshIndicator(
            onRefresh: _loadIssues,
            child: _loading
                ? const Center(child: CircularProgressIndicator())
                : _errorMessage != null
                    ? ListView(
                        padding: const EdgeInsets.all(24),
                        children: [
                          Text(
                            _errorMessage!,
                            style: const TextStyle(color: AppColors.rose),
                          ),
                        ],
                      )
                    : _issues.isEmpty
                        ? ListView(
                            padding: const EdgeInsets.all(32),
                            children: const [
                              Icon(
                                Icons.check_circle_outline,
                                size: 36,
                                color: AppColors.textSecondary,
                              ),
                              SizedBox(height: 10),
                              Text(
                                'No matching open issues found.',
                                textAlign: TextAlign.center,
                                style: TextStyle(color: AppColors.textSecondary),
                              ),
                            ],
                          )
                        : ListView.builder(
                            padding: const EdgeInsets.all(12),
                            itemCount: _issues.length,
                            itemBuilder: (context, index) {
                              final issue = _issues[index];
                              final diffColor =
                                  _difficultyColor(issue.difficultyHint);

                              return Card(
                                margin: const EdgeInsets.only(bottom: 10),
                                child: InkWell(
                                  borderRadius: BorderRadius.circular(16),
                                  onTap: () async {
                                    await Navigator.of(context).push(
                                      MaterialPageRoute<void>(
                                        builder: (_) => IssueDetailScreen(
                                          repositoryId: widget.repositoryId,
                                          repoFullName: widget.repoFullName,
                                          initialIssue: issue,
                                          apiClient: widget.apiClient,
                                          onOpenCitation: widget.onOpenCitation,
                                        ),
                                      ),
                                    );
                                    _loadIssues();
                                  },
                                  child: Padding(
                                    padding: const EdgeInsets.all(14),
                                    child: Column(
                                      crossAxisAlignment:
                                          CrossAxisAlignment.start,
                                      children: [
                                        Row(
                                          children: [
                                            Text(
                                              '#${issue.number}',
                                              style: const TextStyle(
                                                fontFamily: 'monospace',
                                                fontSize: 12,
                                                color: AppColors.textSecondary,
                                              ),
                                            ),
                                            const SizedBox(width: 8),
                                            Container(
                                              padding:
                                                  const EdgeInsets.symmetric(
                                                horizontal: 8,
                                                vertical: 2,
                                              ),
                                              decoration: BoxDecoration(
                                                color: diffColor.withValues(
                                                    alpha: 0.14),
                                                borderRadius:
                                                    BorderRadius.circular(99),
                                              ),
                                              child: Text(
                                                issue.difficultyHint,
                                                style: TextStyle(
                                                  fontSize: 10.5,
                                                  fontWeight: FontWeight.w600,
                                                  color: diffColor,
                                                ),
                                              ),
                                            ),
                                            const SizedBox(width: 6),
                                            Text(
                                              'Score ${issue.beginnerScore}',
                                              style: const TextStyle(
                                                fontSize: 11,
                                                color: AppColors.textSecondary,
                                              ),
                                            ),
                                            const Spacer(),
                                            if (issue.hasAiAnalysis)
                                              const Icon(
                                                Icons.auto_awesome,
                                                size: 16,
                                                color: AppColors.indigo,
                                              ),
                                          ],
                                        ),
                                        const SizedBox(height: 8),
                                        Text(
                                          issue.title,
                                          style: const TextStyle(
                                            fontSize: 14,
                                            fontWeight: FontWeight.w600,
                                            height: 1.35,
                                          ),
                                        ),
                                        const SizedBox(height: 8),
                                        Wrap(
                                          spacing: 6,
                                          runSpacing: 4,
                                          children: [
                                            for (final label
                                                in issue.labels.take(4))
                                              Container(
                                                padding:
                                                    const EdgeInsets.symmetric(
                                                  horizontal: 8,
                                                  vertical: 2,
                                                ),
                                                decoration: BoxDecoration(
                                                  color: AppColors
                                                      .surfaceElevated,
                                                  borderRadius:
                                                      BorderRadius.circular(6),
                                                  border: Border.all(
                                                    color: AppColors.border,
                                                  ),
                                                ),
                                                child: Text(
                                                  label.name,
                                                  style: const TextStyle(
                                                    fontSize: 10.5,
                                                    color:
                                                        AppColors.textSecondary,
                                                  ),
                                                ),
                                              ),
                                            Row(
                                              mainAxisSize: MainAxisSize.min,
                                              children: [
                                                const Icon(
                                                  Icons.comment_outlined,
                                                  size: 13,
                                                  color:
                                                      AppColors.textSecondary,
                                                ),
                                                const SizedBox(width: 4),
                                                Text(
                                                  '${issue.commentsCount}',
                                                  style: const TextStyle(
                                                    fontSize: 11,
                                                    color:
                                                        AppColors.textSecondary,
                                                  ),
                                                ),
                                              ],
                                            ),
                                          ],
                                        ),
                                      ],
                                    ),
                                  ),
                                ),
                              );
                            },
                          ),
          ),
        ),
      ],
    );
  }

  Widget _filterChip(String key, String label) {
    final selected = _filter == key;
    return ChoiceChip(
      label: Text(label, style: const TextStyle(fontSize: 12)),
      selected: selected,
      selectedColor: AppColors.indigo.withValues(alpha: 0.25),
      onSelected: (_) {
        setState(() => _filter = key);
        _loadIssues();
      },
    );
  }
}
