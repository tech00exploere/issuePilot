import 'package:flutter/material.dart';
import 'package:url_launcher/url_launcher.dart';

import '../models/models.dart';
import '../services/api_client.dart';
import '../theme/app_theme.dart';

class ContributionsTab extends StatefulWidget {
  const ContributionsTab({
    super.key,
    required this.apiClient,
    required this.connectedRepos,
    required this.onOpenRepoWorkspace,
  });

  final IssuePilotApiClient apiClient;
  final List<ConnectedRepository> connectedRepos;
  final ValueChanged<ConnectedRepository> onOpenRepoWorkspace;

  @override
  State<ContributionsTab> createState() => _ContributionsTabState();
}

class _ContributionsTabState extends State<ContributionsTab> {
  ContributionsDashboardResponse? _dashboard;
  String? _selectedRepoFilter;
  String _viewFilter = 'all';
  bool _loading = true;
  String? _errorMessage;

  @override
  void initState() {
    super.initState();
    _loadDashboard();
  }

  Future<void> _loadDashboard() async {
    setState(() {
      _loading = true;
      _errorMessage = null;
    });

    try {
      final data = await widget.apiClient.getContributionsDashboard();
      if (!mounted) return;
      setState(() => _dashboard = data);
    } catch (e) {
      if (mounted) setState(() => _errorMessage = e.toString());
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  Future<void> _openUrl(String url) async {
    final uri = Uri.tryParse(url);
    if (uri == null) return;
    await launchUrl(uri, mode: LaunchMode.externalApplication);
  }

  Color _prStatusColor(String status) {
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

  String _prStatusLabel(String status) {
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

  Color _trackingStatusColor(String? status) {
    return switch (status) {
      'pr_submitted' => AppColors.cyan,
      'completed' => AppColors.emerald,
      _ => AppColors.indigo,
    };
  }

  String _trackingStatusLabel(String? status) {
    return switch (status) {
      'pr_submitted' => 'PR Submitted',
      'completed' => 'Completed',
      _ => 'Working On',
    };
  }

  Future<void> _showTrackIssueSheet({ContributionIssueItem? existing}) async {
    final repoController = TextEditingController(
      text: existing?.repoFullName ??
          (widget.connectedRepos.isNotEmpty
              ? widget.connectedRepos.first.fullName
              : ''),
    );
    final issueNumberController = TextEditingController(
      text: existing != null ? '${existing.issueNumber}' : '',
    );
    final titleController = TextEditingController(text: existing?.title ?? '');
    final notesController = TextEditingController(text: existing?.notes ?? '');
    final prNumberController = TextEditingController(
      text: existing?.linkedPrNumber != null ? '${existing!.linkedPrNumber}' : '',
    );
    final prUrlController = TextEditingController(
      text: existing?.linkedPrUrl ?? '',
    );
    var status = existing?.trackingStatus ?? 'working_on';
    String? sheetError;
    var saving = false;

    await showModalBottomSheet<void>(
      context: context,
      isScrollControlled: true,
      useSafeArea: true,
      backgroundColor: AppColors.surface,
      shape: const RoundedRectangleBorder(
        borderRadius: BorderRadius.vertical(top: Radius.circular(20)),
      ),
      builder: (sheetContext) {
        return StatefulBuilder(
          builder: (context, setModalState) {
            return Padding(
              padding: EdgeInsets.fromLTRB(
                20,
                18,
                20,
                20 + MediaQuery.of(context).viewInsets.bottom,
              ),
              child: SingleChildScrollView(
                child: Column(
                  mainAxisSize: MainAxisSize.min,
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  children: [
                    Row(
                      children: [
                        Expanded(
                          child: Text(
                            existing == null
                                ? 'Track Issue Progress'
                                : 'Update #${existing.issueNumber} Tracking',
                            style: const TextStyle(
                              fontSize: 16,
                              fontWeight: FontWeight.bold,
                            ),
                          ),
                        ),
                        IconButton(
                          onPressed: () => Navigator.of(sheetContext).pop(),
                          icon: const Icon(Icons.close),
                        ),
                      ],
                    ),
                    const SizedBox(height: 10),
                    TextField(
                      controller: repoController,
                      readOnly: existing != null,
                      decoration: const InputDecoration(
                        labelText: 'Repository (owner/repo)',
                        hintText: 'e.g. flutter/flutter',
                      ),
                    ),
                    const SizedBox(height: 10),
                    Row(
                      children: [
                        SizedBox(
                          width: 120,
                          child: TextField(
                            controller: issueNumberController,
                            readOnly: existing != null,
                            keyboardType: TextInputType.number,
                            decoration: const InputDecoration(
                              labelText: 'Issue #',
                              hintText: '123',
                            ),
                          ),
                        ),
                        const SizedBox(width: 10),
                        Expanded(
                          child: DropdownButtonFormField<String>(
                            initialValue: status,
                            decoration: const InputDecoration(
                              labelText: 'Work Status',
                            ),
                            items: const [
                              DropdownMenuItem(
                                value: 'working_on',
                                child: Text('Working On'),
                              ),
                              DropdownMenuItem(
                                value: 'pr_submitted',
                                child: Text('PR Submitted'),
                              ),
                              DropdownMenuItem(
                                value: 'completed',
                                child: Text('Completed'),
                              ),
                            ],
                            onChanged: (value) {
                              if (value != null) {
                                setModalState(() => status = value);
                              }
                            },
                          ),
                        ),
                      ],
                    ),
                    const SizedBox(height: 10),
                    TextField(
                      controller: titleController,
                      decoration: const InputDecoration(
                        labelText: 'Issue Title',
                        hintText: 'Short summary of the issue',
                      ),
                    ),
                    const SizedBox(height: 10),
                    TextField(
                      controller: notesController,
                      maxLines: 2,
                      decoration: const InputDecoration(
                        labelText: 'Work Notes (optional)',
                        hintText: 'Branch name, findings, or next step',
                      ),
                    ),
                    const SizedBox(height: 10),
                    Row(
                      children: [
                        SizedBox(
                          width: 110,
                          child: TextField(
                            controller: prNumberController,
                            keyboardType: TextInputType.number,
                            decoration: const InputDecoration(
                              labelText: 'PR # (opt)',
                              hintText: '45',
                            ),
                          ),
                        ),
                        const SizedBox(width: 10),
                        Expanded(
                          child: TextField(
                            controller: prUrlController,
                            keyboardType: TextInputType.url,
                            decoration: const InputDecoration(
                              labelText: 'PR URL (optional)',
                              hintText: 'https://github.com/.../pull/45',
                            ),
                          ),
                        ),
                      ],
                    ),
                    if (sheetError != null) ...[
                      const SizedBox(height: 10),
                      Text(
                        sheetError!,
                        style: const TextStyle(
                          fontSize: 12,
                          color: AppColors.rose,
                        ),
                      ),
                    ],
                    const SizedBox(height: 16),
                    FilledButton(
                      onPressed: saving
                          ? null
                          : () async {
                              final repo = repoController.text.trim();
                              final issueNum = int.tryParse(
                                issueNumberController.text.trim(),
                              );
                              final title = titleController.text.trim();
                              if (!repo.contains('/') ||
                                  issueNum == null ||
                                  issueNum <= 0 ||
                                  title.isEmpty) {
                                setModalState(() {
                                  sheetError =
                                      'Enter a valid owner/repo, positive issue number, and title.';
                                });
                                return;
                              }

                              final prNumText = prNumberController.text.trim();
                              final prNum = prNumText.isEmpty
                                  ? null
                                  : int.tryParse(prNumText);
                              var prUrl = prUrlController.text.trim();
                              if (prUrl.isEmpty && prNum != null && prNum > 0) {
                                prUrl = 'https://github.com/$repo/pull/$prNum';
                              }

                              setModalState(() {
                                saving = true;
                                sheetError = null;
                              });

                              try {
                                await widget.apiClient.trackIssue(
                                  repositoryId: existing?.repositoryId,
                                  repoFullName: repo,
                                  issueNumber: issueNum,
                                  issueTitle: title,
                                  issueUrl: existing?.htmlUrl ??
                                      'https://github.com/$repo/issues/$issueNum',
                                  status: status,
                                  notes: notesController.text.trim(),
                                  prNumber: prNum,
                                  prUrl: prUrl.isEmpty ? null : prUrl,
                                );
                                if (!sheetContext.mounted) return;
                                Navigator.of(sheetContext).pop();
                                await _loadDashboard();
                              } catch (e) {
                                setModalState(() {
                                  saving = false;
                                  sheetError = e.toString();
                                });
                              }
                            },
                      style: FilledButton.styleFrom(
                        backgroundColor: AppColors.indigo,
                        padding: const EdgeInsets.symmetric(vertical: 14),
                      ),
                      child: Text(saving ? 'Saving...' : 'Save Tracking'),
                    ),
                    if (existing?.trackingId != null) ...[
                      const SizedBox(height: 8),
                      TextButton.icon(
                        onPressed: saving
                            ? null
                            : () async {
                                setModalState(() => saving = true);
                                try {
                                  await widget.apiClient
                                      .removeTrackedContribution(
                                    existing!.trackingId!,
                                  );
                                  if (!sheetContext.mounted) return;
                                  Navigator.of(sheetContext).pop();
                                  await _loadDashboard();
                                } catch (e) {
                                  setModalState(() {
                                    saving = false;
                                    sheetError = e.toString();
                                  });
                                }
                              },
                        icon: const Icon(
                          Icons.delete_outline,
                          color: AppColors.rose,
                        ),
                        label: const Text(
                          'Remove from Tracked Issues',
                          style: TextStyle(color: AppColors.rose),
                        ),
                      ),
                    ],
                  ],
                ),
              ),
            );
          },
        );
      },
    );

    repoController.dispose();
    issueNumberController.dispose();
    titleController.dispose();
    notesController.dispose();
    prNumberController.dispose();
    prUrlController.dispose();
  }

  List<ContributionIssueItem> _filteredIssues(
    ContributionsDashboardResponse data,
  ) {
    return data.issues.where((issue) {
      if (_selectedRepoFilter != null &&
          issue.repoFullName.toLowerCase() !=
              _selectedRepoFilter!.toLowerCase()) {
        return false;
      }
      if (_viewFilter == 'open_prs' ||
          _viewFilter == 'reviews' ||
          _viewFilter == 'merged') {
        return false;
      }
      return true;
    }).toList();
  }

  List<ContributionPullRequest> _filteredPullRequests(
    ContributionsDashboardResponse data,
  ) {
    return data.pullRequests.where((pr) {
      if (_selectedRepoFilter != null &&
          pr.repoFullName.toLowerCase() !=
              _selectedRepoFilter!.toLowerCase()) {
        return false;
      }
      return switch (_viewFilter) {
        'issues' => false,
        'open_prs' => pr.state == 'open',
        'reviews' =>
          pr.reviewStatus == 'changes_requested' ||
              pr.reviewStatus == 'review_required' ||
              pr.reviewStatus == 'approved',
        'merged' => pr.merged || pr.state == 'closed',
        _ => true,
      };
    }).toList();
  }

  @override
  Widget build(BuildContext context) {
    if (_loading) {
      return const Center(child: CircularProgressIndicator());
    }

    if (_errorMessage != null) {
      return Center(
        child: Padding(
          padding: const EdgeInsets.all(24),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              const Icon(Icons.error_outline, color: AppColors.rose, size: 36),
              const SizedBox(height: 10),
              Text(
                _errorMessage!,
                textAlign: TextAlign.center,
                style: const TextStyle(color: AppColors.textSecondary),
              ),
              const SizedBox(height: 14),
              FilledButton.icon(
                onPressed: _loadDashboard,
                icon: const Icon(Icons.refresh),
                label: const Text('Retry'),
              ),
            ],
          ),
        ),
      );
    }

    final data = _dashboard;
    if (data == null) {
      return const SizedBox.shrink();
    }

    final issues = _filteredIssues(data);
    final pullRequests = _filteredPullRequests(data);

    return RefreshIndicator(
      onRefresh: _loadDashboard,
      child: ListView(
        padding: const EdgeInsets.fromLTRB(16, 12, 16, 28),
        children: [
          Row(
            children: [
              const Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      'Contribution Tracker',
                      style: TextStyle(
                        fontSize: 20,
                        fontWeight: FontWeight.bold,
                      ),
                    ),
                    SizedBox(height: 2),
                    Text(
                      'Issues you are working on, PR review statuses & cross-repo history',
                      style: TextStyle(
                        fontSize: 12,
                        color: AppColors.textSecondary,
                      ),
                    ),
                  ],
                ),
              ),
              FilledButton.tonalIcon(
                onPressed: () => _showTrackIssueSheet(),
                icon: const Icon(Icons.add_task, size: 18),
                label: const Text('Track'),
              ),
            ],
          ),
          if (data.warnings.isNotEmpty) ...[
            const SizedBox(height: 12),
            Container(
              padding: const EdgeInsets.all(12),
              decoration: BoxDecoration(
                color: AppColors.amber.withValues(alpha: 0.12),
                borderRadius: BorderRadius.circular(12),
                border: Border.all(
                  color: AppColors.amber.withValues(alpha: 0.35),
                ),
              ),
              child: Text(
                data.warnings.join('\n'),
                style: const TextStyle(
                  fontSize: 12,
                  color: Color(0xFFFCD34D),
                ),
              ),
            ),
          ],
          const SizedBox(height: 14),
          Wrap(
            spacing: 10,
            runSpacing: 10,
            children: [
              _statTile(
                'Active Issues',
                data.summary.activeIssues,
                AppColors.indigo,
                Icons.adjust,
              ),
              _statTile(
                'Open PRs',
                data.summary.openPrs,
                AppColors.cyan,
                Icons.call_split,
              ),
              _statTile(
                'Changes Req.',
                data.summary.changesRequestedPrs,
                AppColors.rose,
                Icons.feedback_outlined,
              ),
              _statTile(
                'Approved',
                data.summary.approvedPrs,
                AppColors.emerald,
                Icons.verified_outlined,
              ),
              _statTile(
                'Merged PRs',
                data.summary.mergedPrs,
                const Color(0xFFA855F7),
                Icons.merge_type,
              ),
              _statTile(
                'Repos',
                data.summary.repositoriesContributed,
                AppColors.amber,
                Icons.folder_copy_outlined,
              ),
            ],
          ),
          const SizedBox(height: 16),
          SingleChildScrollView(
            scrollDirection: Axis.horizontal,
            child: Row(
              children: [
                _viewChip('All', 'all'),
                const SizedBox(width: 8),
                _viewChip('Issues (${data.issues.length})', 'issues'),
                const SizedBox(width: 8),
                _viewChip('Open PRs (${data.summary.openPrs})', 'open_prs'),
                const SizedBox(width: 8),
                _viewChip('Review Status', 'reviews'),
                const SizedBox(width: 8),
                _viewChip('Merged / Closed', 'merged'),
              ],
            ),
          ),
          if (data.repositories.isNotEmpty) ...[
            const SizedBox(height: 18),
            Row(
              children: [
                const Text(
                  'REPOSITORIES',
                  style: TextStyle(
                    fontSize: 11,
                    fontWeight: FontWeight.w700,
                    letterSpacing: 0.7,
                    color: AppColors.textSecondary,
                  ),
                ),
                const Spacer(),
                if (_selectedRepoFilter != null)
                  TextButton(
                    onPressed: () => setState(() => _selectedRepoFilter = null),
                    child: const Text('Clear repo filter'),
                  ),
              ],
            ),
            const SizedBox(height: 6),
            SizedBox(
              height: 108,
              child: ListView.separated(
                scrollDirection: Axis.horizontal,
                itemCount: data.repositories.length,
                separatorBuilder: (_, _) => const SizedBox(width: 10),
                itemBuilder: (_, index) {
                  final repoStats = data.repositories[index];
                  final selected = _selectedRepoFilter?.toLowerCase() ==
                      repoStats.repoFullName.toLowerCase();
                  final matchingConnected = widget.connectedRepos
                      .cast<ConnectedRepository?>()
                      .firstWhere(
                        (r) =>
                            r!.fullName.toLowerCase() ==
                            repoStats.repoFullName.toLowerCase(),
                        orElse: () => null,
                      );

                  return SizedBox(
                    width: 225,
                    child: Card(
                      color: selected
                          ? AppColors.indigo.withValues(alpha: 0.16)
                          : AppColors.surface,
                      shape: RoundedRectangleBorder(
                        borderRadius: BorderRadius.circular(14),
                        side: BorderSide(
                          color: selected ? AppColors.indigo : AppColors.border,
                        ),
                      ),
                      child: InkWell(
                        borderRadius: BorderRadius.circular(14),
                        onTap: () {
                          setState(() {
                            _selectedRepoFilter =
                                selected ? null : repoStats.repoFullName;
                          });
                        },
                        child: Padding(
                          padding: const EdgeInsets.all(12),
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              Row(
                                children: [
                                  Expanded(
                                    child: Text(
                                      repoStats.repoFullName,
                                      overflow: TextOverflow.ellipsis,
                                      style: const TextStyle(
                                        fontSize: 13,
                                        fontWeight: FontWeight.w600,
                                      ),
                                    ),
                                  ),
                                  if (matchingConnected != null)
                                    InkWell(
                                      onTap: () => widget.onOpenRepoWorkspace(
                                        matchingConnected,
                                      ),
                                      child: const Icon(
                                        Icons.arrow_forward,
                                        size: 16,
                                        color: AppColors.cyan,
                                      ),
                                    ),
                                ],
                              ),
                              const Spacer(),
                              Wrap(
                                spacing: 8,
                                runSpacing: 4,
                                children: [
                                  _miniBadge(
                                    '${repoStats.openPrsCount} open PR',
                                    AppColors.cyan,
                                  ),
                                  _miniBadge(
                                    '${repoStats.mergedPrsCount} merged',
                                    const Color(0xFFA855F7),
                                  ),
                                  _miniBadge(
                                    '${repoStats.assignedIssuesCount + repoStats.trackedIssuesCount} issues',
                                    AppColors.indigo,
                                  ),
                                ],
                              ),
                            ],
                          ),
                        ),
                      ),
                    ),
                  );
                },
              ),
            ),
          ],
          if (_viewFilter == 'all' || _viewFilter == 'issues') ...[
            const SizedBox(height: 20),
            Text(
              'ISSUES YOU ARE WORKING ON (${issues.length})',
              style: const TextStyle(
                fontSize: 11,
                fontWeight: FontWeight.w700,
                letterSpacing: 0.7,
                color: AppColors.textSecondary,
              ),
            ),
            const SizedBox(height: 8),
            if (issues.isEmpty)
              Card(
                child: Padding(
                  padding: const EdgeInsets.all(16),
                  child: Text(
                    'No assigned or manually tracked issues yet. Tap Track above or mark an issue from any repository Workspace.',
                    style: const TextStyle(
                      fontSize: 13,
                      color: AppColors.textSecondary,
                      height: 1.45,
                    ),
                  ),
                ),
              )
            else
              ...issues.map((issue) => Padding(
                    padding: const EdgeInsets.only(bottom: 10),
                    child: _buildIssueCard(issue),
                  )),
          ],
          if (_viewFilter != 'issues') ...[
            const SizedBox(height: 20),
            Text(
              'PULL REQUESTS & REVIEW STATUS (${pullRequests.length})',
              style: const TextStyle(
                fontSize: 11,
                fontWeight: FontWeight.w700,
                letterSpacing: 0.7,
                color: AppColors.textSecondary,
              ),
            ),
            const SizedBox(height: 8),
            if (pullRequests.isEmpty)
              const Card(
                child: Padding(
                  padding: EdgeInsets.all(16),
                  child: Text(
                    'No pull requests match this filter across your GitHub account.',
                    style: TextStyle(
                      fontSize: 13,
                      color: AppColors.textSecondary,
                    ),
                  ),
                ),
              )
            else
              ...pullRequests.map((pr) => Padding(
                    padding: const EdgeInsets.only(bottom: 10),
                    child: _buildPullRequestCard(pr),
                  )),
          ],
        ],
      ),
    );
  }

  Widget _statTile(String label, int value, Color color, IconData icon) {
    return LayoutBuilder(
      builder: (context, constraints) {
        final width = (MediaQuery.of(context).size.width - 52) / 3;
        return Container(
          width: width.clamp(96.0, 170.0),
          padding: const EdgeInsets.all(12),
          decoration: BoxDecoration(
            color: AppColors.surface,
            borderRadius: BorderRadius.circular(14),
            border: Border.all(color: AppColors.border),
          ),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Row(
                children: [
                  Icon(icon, size: 15, color: color),
                  const SizedBox(width: 6),
                  Expanded(
                    child: Text(
                      '$value',
                      style: TextStyle(
                        fontSize: 18,
                        fontWeight: FontWeight.bold,
                        color: color,
                      ),
                    ),
                  ),
                ],
              ),
              const SizedBox(height: 4),
              Text(
                label,
                maxLines: 1,
                overflow: TextOverflow.ellipsis,
                style: const TextStyle(
                  fontSize: 11,
                  color: AppColors.textSecondary,
                ),
              ),
            ],
          ),
        );
      },
    );
  }

  Widget _viewChip(String label, String value) {
    return ChoiceChip(
      label: Text(label),
      selected: _viewFilter == value,
      onSelected: (_) => setState(() => _viewFilter = value),
    );
  }

  Widget _miniBadge(String label, Color color) {
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 7, vertical: 3),
      decoration: BoxDecoration(
        color: color.withValues(alpha: 0.14),
        borderRadius: BorderRadius.circular(6),
      ),
      child: Text(
        label,
        style: TextStyle(
          fontSize: 10,
          fontWeight: FontWeight.w600,
          color: color,
        ),
      ),
    );
  }

  Widget _buildIssueCard(ContributionIssueItem issue) {
    final trackingColor = _trackingStatusColor(issue.trackingStatus);
    final sourceLabel = switch (issue.source) {
      'both' => 'Assigned + Tracked',
      'assigned' => 'GitHub Assigned',
      _ => 'Tracked',
    };

    return Card(
      child: Padding(
        padding: const EdgeInsets.all(14),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Row(
              children: [
                _miniBadge(
                  _trackingStatusLabel(issue.trackingStatus),
                  trackingColor,
                ),
                const SizedBox(width: 6),
                _miniBadge(sourceLabel, AppColors.textSecondary),
                const Spacer(),
                IconButton(
                  tooltip: 'Update progress',
                  visualDensity: VisualDensity.compact,
                  onPressed: () => _showTrackIssueSheet(existing: issue),
                  icon: const Icon(Icons.edit_outlined, size: 18),
                ),
                IconButton(
                  tooltip: 'Open issue on GitHub',
                  visualDensity: VisualDensity.compact,
                  onPressed: () => _openUrl(issue.htmlUrl),
                  icon: const Icon(Icons.open_in_new, size: 18),
                ),
              ],
            ),
            const SizedBox(height: 6),
            Text(
              '${issue.repoFullName} #${issue.issueNumber}',
              style: const TextStyle(
                fontSize: 12,
                fontFamily: 'monospace',
                color: AppColors.cyan,
              ),
            ),
            const SizedBox(height: 4),
            Text(
              issue.title,
              style: const TextStyle(
                fontSize: 14,
                fontWeight: FontWeight.w600,
              ),
            ),
            if (issue.notes != null && issue.notes!.isNotEmpty) ...[
              const SizedBox(height: 6),
              Text(
                issue.notes!,
                style: const TextStyle(
                  fontSize: 12,
                  color: AppColors.textSecondary,
                ),
              ),
            ],
            if (issue.linkedPrUrl != null) ...[
              const SizedBox(height: 8),
              ActionChip(
                avatar: const Icon(
                  Icons.call_split,
                  size: 15,
                  color: AppColors.emerald,
                ),
                label: Text(
                  issue.linkedPrNumber != null
                      ? 'Linked PR #${issue.linkedPrNumber}'
                      : 'Open Linked PR',
                  style: const TextStyle(fontSize: 12),
                ),
                onPressed: () => _openUrl(issue.linkedPrUrl!),
              ),
            ],
          ],
        ),
      ),
    );
  }

  Widget _buildPullRequestCard(ContributionPullRequest pr) {
    final statusColor = _prStatusColor(pr.reviewStatus);
    return Card(
      child: InkWell(
        borderRadius: BorderRadius.circular(16),
        onTap: () => _openUrl(pr.htmlUrl),
        child: Padding(
          padding: const EdgeInsets.all(14),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Row(
                children: [
                  _miniBadge(_prStatusLabel(pr.reviewStatus), statusColor),
                  const SizedBox(width: 8),
                  Expanded(
                    child: Text(
                      '${pr.repoFullName} #${pr.number}',
                      overflow: TextOverflow.ellipsis,
                      style: const TextStyle(
                        fontSize: 12,
                        fontFamily: 'monospace',
                        color: AppColors.textSecondary,
                      ),
                    ),
                  ),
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
                  if (pr.headRef != null && pr.baseRef != null)
                    Text(
                      '${pr.headRef} -> ${pr.baseRef}',
                      style: const TextStyle(
                        fontSize: 11,
                        fontFamily: 'monospace',
                        color: AppColors.cyan,
                      ),
                    ),
                  if (pr.additions != null && pr.deletions != null)
                    Text(
                      '+${pr.additions} / -${pr.deletions}${pr.changedFiles != null ? ' · ${pr.changedFiles} files' : ''}',
                      style: const TextStyle(
                        fontSize: 11,
                        color: AppColors.emerald,
                      ),
                    ),
                  if (pr.commentsCount > 0)
                    Text(
                      '${pr.commentsCount} comments',
                      style: const TextStyle(
                        fontSize: 11,
                        color: AppColors.textSecondary,
                      ),
                    ),
                ],
              ),
            ],
          ),
        ),
      ),
    );
  }
}
