import 'package:flutter/material.dart';
import 'package:url_launcher/url_launcher.dart';

import '../models/models.dart';
import '../services/api_client.dart';
import '../theme/app_theme.dart';

class PullRequestsTab extends StatefulWidget {
  const PullRequestsTab({
    super.key,
    required this.repositoryId,
    required this.apiClient,
  });

  final String repositoryId;
  final IssuePilotApiClient apiClient;

  @override
  State<PullRequestsTab> createState() => _PullRequestsTabState();
}

class _PullRequestsTabState extends State<PullRequestsTab> {
  String _stateFilter = 'all';
  List<ContributionPullRequest> _pullRequests = [];
  bool _loading = true;
  String? _errorMessage;

  @override
  void initState() {
    super.initState();
    _loadPullRequests();
  }

  Future<void> _loadPullRequests() async {
    setState(() {
      _loading = true;
      _errorMessage = null;
    });

    try {
      final response = await widget.apiClient.listRepositoryPullRequests(
        widget.repositoryId,
        state: _stateFilter,
      );
      if (!mounted) return;
      setState(() => _pullRequests = response.pullRequests);
    } catch (e) {
      if (mounted) setState(() => _errorMessage = e.toString());
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  Color _statusColor(String status) {
    return switch (status) {
      'merged' => const Color(0xFFA855F7),
      'approved' => AppColors.emerald,
      'changes_requested' => AppColors.rose,
      'review_required' => AppColors.amber,
      'commented' => AppColors.cyan,
      'closed' => AppColors.textSecondary,
      'draft' => AppColors.textSecondary,
      _ => AppColors.indigo,
    };
  }

  String _statusLabel(String status) {
    return switch (status) {
      'merged' => 'Merged',
      'approved' => 'Approved',
      'changes_requested' => 'Changes Requested',
      'review_required' => 'Review Required',
      'commented' => 'Commented',
      'closed' => 'Closed',
      'draft' => 'Draft',
      _ => 'Open',
    };
  }

  Future<void> _openUrl(String url) async {
    final uri = Uri.tryParse(url);
    if (uri == null) return;
    await launchUrl(uri, mode: LaunchMode.externalApplication);
  }

  @override
  Widget build(BuildContext context) {
    return Column(
      children: [
        Padding(
          padding: const EdgeInsets.fromLTRB(14, 12, 14, 8),
          child: Row(
            children: [
              Expanded(
                child: Wrap(
                  spacing: 8,
                  children: [
                    _filterChip('All', 'all'),
                    _filterChip('Open', 'open'),
                    _filterChip('Closed', 'closed'),
                  ],
                ),
              ),
              IconButton(
                tooltip: 'Refresh Pull Requests',
                onPressed: _loadPullRequests,
                icon: const Icon(Icons.refresh, size: 20),
              ),
            ],
          ),
        ),
        const Divider(height: 1),
        Expanded(
          child: _loading
              ? const Center(child: CircularProgressIndicator())
              : _errorMessage != null
                  ? Center(
                      child: Padding(
                        padding: const EdgeInsets.all(20),
                        child: Column(
                          mainAxisSize: MainAxisSize.min,
                          children: [
                            Text(
                              _errorMessage!,
                              textAlign: TextAlign.center,
                              style: const TextStyle(color: AppColors.rose),
                            ),
                            const SizedBox(height: 10),
                            OutlinedButton(
                              onPressed: _loadPullRequests,
                              child: const Text('Retry'),
                            ),
                          ],
                        ),
                      ),
                    )
                  : _pullRequests.isEmpty
                      ? const Center(
                          child: Padding(
                            padding: EdgeInsets.all(24),
                            child: Text(
                              'No pull requests found for the selected state.',
                              style: TextStyle(color: AppColors.textSecondary),
                            ),
                          ),
                        )
                      : RefreshIndicator(
                          onRefresh: _loadPullRequests,
                          child: ListView.separated(
                            padding: const EdgeInsets.all(14),
                            itemCount: _pullRequests.length,
                            separatorBuilder: (_, _) => const SizedBox(height: 10),
                            itemBuilder: (_, index) {
                              final pr = _pullRequests[index];
                              final statusColor = _statusColor(pr.reviewStatus);
                              return Card(
                                child: InkWell(
                                  borderRadius: BorderRadius.circular(16),
                                  onTap: () => _openUrl(pr.htmlUrl),
                                  child: Padding(
                                    padding: const EdgeInsets.all(14),
                                    child: Column(
                                      crossAxisAlignment:
                                          CrossAxisAlignment.start,
                                      children: [
                                        Row(
                                          children: [
                                            Container(
                                              padding:
                                                  const EdgeInsets.symmetric(
                                                horizontal: 8,
                                                vertical: 3,
                                              ),
                                              decoration: BoxDecoration(
                                                color: statusColor.withValues(
                                                  alpha: 0.16,
                                                ),
                                                borderRadius:
                                                    BorderRadius.circular(8),
                                              ),
                                              child: Text(
                                                _statusLabel(pr.reviewStatus),
                                                style: TextStyle(
                                                  fontSize: 11,
                                                  fontWeight: FontWeight.w600,
                                                  color: statusColor,
                                                ),
                                              ),
                                            ),
                                            const SizedBox(width: 8),
                                            Text(
                                              '#${pr.number}',
                                              style: const TextStyle(
                                                fontSize: 12,
                                                color: AppColors.textSecondary,
                                                fontFamily: 'monospace',
                                              ),
                                            ),
                                            const Spacer(),
                                            const Icon(
                                              Icons.open_in_new,
                                              size: 16,
                                              color: AppColors.textSecondary,
                                            ),
                                          ],
                                        ),
                                        const SizedBox(height: 8),
                                        Text(
                                          pr.title,
                                          style: const TextStyle(
                                            fontSize: 14,
                                            fontWeight: FontWeight.w600,
                                          ),
                                        ),
                                        const SizedBox(height: 8),
                                        Wrap(
                                          spacing: 10,
                                          runSpacing: 4,
                                          children: [
                                            Text(
                                              'by @${pr.authorLogin}',
                                              style: const TextStyle(
                                                fontSize: 11,
                                                color: AppColors.textSecondary,
                                              ),
                                            ),
                                            if (pr.headRef != null &&
                                                pr.baseRef != null)
                                              Text(
                                                '${pr.headRef} -> ${pr.baseRef}',
                                                style: const TextStyle(
                                                  fontSize: 11,
                                                  fontFamily: 'monospace',
                                                  color: AppColors.cyan,
                                                ),
                                              ),
                                            if (pr.commentsCount > 0)
                                              Text(
                                                '${pr.commentsCount} comments',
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

  Widget _filterChip(String label, String value) {
    return ChoiceChip(
      label: Text(label),
      selected: _stateFilter == value,
      onSelected: (_) {
        if (_stateFilter != value) {
          setState(() => _stateFilter = value);
          _loadPullRequests();
        }
      },
    );
  }
}
