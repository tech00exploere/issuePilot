import 'package:flutter/material.dart';
import 'package:flutter_markdown/flutter_markdown.dart';
import 'package:url_launcher/url_launcher.dart';

import '../models/models.dart';
import '../services/api_client.dart';
import '../theme/app_theme.dart';

class IssueDetailScreen extends StatefulWidget {
  const IssueDetailScreen({
    super.key,
    required this.repositoryId,
    required this.repoFullName,
    required this.initialIssue,
    required this.apiClient,
    required this.onOpenCitation,
  });

  final String repositoryId;
  final String repoFullName;
  final GitHubIssueItem initialIssue;
  final IssuePilotApiClient apiClient;
  final ValueChanged<CodeCitation> onOpenCitation;

  @override
  State<IssueDetailScreen> createState() => _IssueDetailScreenState();
}

class _IssueDetailScreenState extends State<IssueDetailScreen> {
  IssueDetailResponse? _detail;
  IssueBreakdown? _analysis;
  final Set<int> _checkedSteps = {};
  bool _loading = true;
  bool _analyzing = false;
  bool _tracking = false;
  bool _tracked = false;
  String? _errorMessage;

  @override
  void initState() {
    super.initState();
    _loadDetail();
  }

  Future<void> _loadDetail() async {
    setState(() {
      _loading = true;
      _errorMessage = null;
    });

    try {
      final detail = await widget.apiClient.getRepositoryIssueDetail(
        widget.repositoryId,
        widget.initialIssue.number,
      );
      if (!mounted) return;
      setState(() {
        _detail = detail;
        _analysis = detail.analysis;
      });
    } catch (e) {
      if (mounted) setState(() => _errorMessage = e.toString());
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  Future<void> _generateBreakdown({bool refresh = false}) async {
    setState(() {
      _analyzing = true;
      _errorMessage = null;
    });

    try {
      final breakdown = await widget.apiClient.analyzeRepositoryIssue(
        widget.repositoryId,
        widget.initialIssue.number,
        refresh: refresh,
      );
      if (!mounted) return;
      setState(() {
        _analysis = breakdown;
        _checkedSteps.clear();
      });
    } catch (e) {
      if (mounted) setState(() => _errorMessage = e.toString());
    } finally {
      if (mounted) setState(() => _analyzing = false);
    }
  }

  Future<void> _trackThisIssue(GitHubIssueItem issue) async {
    setState(() => _tracking = true);
    try {
      await widget.apiClient.trackIssue(
        repositoryId: widget.repositoryId,
        repoFullName: widget.repoFullName,
        issueNumber: issue.number,
        issueTitle: issue.title,
        issueUrl: issue.htmlUrl,
        status: 'working_on',
      );
      if (!mounted) return;
      setState(() => _tracked = true);
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(
          content: Text('Tracked #${issue.number} in Contributions dashboard'),
        ),
      );
    } catch (e) {
      if (mounted) setState(() => _errorMessage = e.toString());
    } finally {
      if (mounted) setState(() => _tracking = false);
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
    final issue = _detail?.issue ?? widget.initialIssue;

    return Scaffold(
      appBar: AppBar(
        title: Text(
          '#${issue.number} · ${widget.repoFullName}',
          overflow: TextOverflow.ellipsis,
          style: const TextStyle(fontSize: 15, fontWeight: FontWeight.bold),
        ),
        actions: [
          IconButton(
            tooltip: _tracked ? 'Tracked in Contributions' : 'Mark as Working On',
            icon: Icon(
              _tracked ? Icons.bookmark_added : Icons.bookmark_add_outlined,
              color: _tracked ? AppColors.emerald : null,
            ),
            onPressed: _tracking ? null : () => _trackThisIssue(issue),
          ),
          IconButton(
            tooltip: 'Open issue on GitHub',
            icon: const Icon(Icons.open_in_new),
            onPressed: () => launchUrl(
              Uri.parse(issue.htmlUrl),
              mode: LaunchMode.externalApplication,
            ),
          ),
        ],
      ),
      body: _loading
          ? const Center(child: CircularProgressIndicator())
          : ListView(
              padding: const EdgeInsets.all(16),
              children: [
                Text(
                  issue.title,
                  style: const TextStyle(
                    fontSize: 19,
                    fontWeight: FontWeight.bold,
                    height: 1.3,
                  ),
                ),
                const SizedBox(height: 10),
                Wrap(
                  spacing: 8,
                  runSpacing: 6,
                  children: [
                    _pill(
                      _analysis?.difficulty ?? issue.difficultyHint,
                      _difficultyColor(_analysis?.difficulty ?? issue.difficultyHint),
                    ),
                    _pill(
                      'Starter score ${issue.beginnerScore}/100',
                      AppColors.indigo,
                    ),
                    for (final label in issue.labels.take(5))
                      _pill(label.name, AppColors.textSecondary),
                  ],
                ),
                if (_errorMessage != null) ...[
                  const SizedBox(height: 12),
                  Container(
                    padding: const EdgeInsets.all(12),
                    decoration: BoxDecoration(
                      color: AppColors.rose.withValues(alpha: 0.12),
                      borderRadius: BorderRadius.circular(12),
                      border: Border.all(
                        color: AppColors.rose.withValues(alpha: 0.35),
                      ),
                    ),
                    child: Text(
                      _errorMessage!,
                      style: const TextStyle(
                        fontSize: 12,
                        color: Color(0xFFFDA4AF),
                      ),
                    ),
                  ),
                ],
                const SizedBox(height: 16),
                Card(
                  child: Padding(
                    padding: const EdgeInsets.all(16),
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Row(
                          children: [
                            const Icon(
                              Icons.auto_awesome,
                              size: 18,
                              color: AppColors.indigo,
                            ),
                            const SizedBox(width: 8),
                            const Expanded(
                              child: Text(
                                'AI Issue Breakdown',
                                style: TextStyle(
                                  fontSize: 15,
                                  fontWeight: FontWeight.bold,
                                ),
                              ),
                            ),
                            FilledButton.icon(
                              onPressed: _analyzing
                                  ? null
                                  : () => _generateBreakdown(
                                        refresh: _analysis != null,
                                      ),
                              icon: _analyzing
                                  ? const SizedBox(
                                      width: 14,
                                      height: 14,
                                      child: CircularProgressIndicator(
                                        strokeWidth: 2,
                                      ),
                                    )
                                  : Icon(
                                      _analysis == null
                                          ? Icons.auto_awesome
                                          : Icons.refresh,
                                      size: 15,
                                    ),
                              label: Text(
                                _analyzing
                                    ? 'Analyzing...'
                                    : _analysis == null
                                        ? 'Analyze Issue'
                                        : 'Regenerate',
                                style: const TextStyle(fontSize: 12),
                              ),
                              style: FilledButton.styleFrom(
                                backgroundColor: AppColors.indigo,
                              ),
                            ),
                          ],
                        ),
                        const SizedBox(height: 10),
                        if (_analysis == null)
                          const Text(
                            'Generate a structured contributor breakdown: plain-language problem explanation, files to investigate, step-by-step plan, and validation steps.',
                            style: TextStyle(
                              fontSize: 12.5,
                              color: AppColors.textSecondary,
                              height: 1.5,
                            ),
                          )
                        else
                          _buildBreakdownContent(_analysis!),
                      ],
                    ),
                  ),
                ),
                const SizedBox(height: 14),
                Card(
                  child: Padding(
                    padding: const EdgeInsets.all(16),
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(
                          'Issue Description · by @${issue.authorLogin}',
                          style: const TextStyle(
                            fontSize: 13,
                            fontWeight: FontWeight.w600,
                            color: AppColors.textSecondary,
                          ),
                        ),
                        const SizedBox(height: 10),
                        if (issue.body != null && issue.body!.trim().isNotEmpty)
                          MarkdownBody(
                            data: issue.body!,
                            selectable: true,
                          )
                        else
                          const Text(
                            'No description provided.',
                            style: TextStyle(
                              fontSize: 12.5,
                              color: AppColors.textSecondary,
                            ),
                          ),
                      ],
                    ),
                  ),
                ),
                if (_detail != null && _detail!.comments.isNotEmpty) ...[
                  const SizedBox(height: 14),
                  Text(
                    'Discussion (${_detail!.comments.length})',
                    style: const TextStyle(
                      fontSize: 14,
                      fontWeight: FontWeight.w600,
                    ),
                  ),
                  const SizedBox(height: 8),
                  for (final comment in _detail!.comments)
                    Card(
                      margin: const EdgeInsets.only(bottom: 10),
                      child: Padding(
                        padding: const EdgeInsets.all(14),
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Text(
                              '@${comment.authorLogin}',
                              style: const TextStyle(
                                fontSize: 12,
                                fontWeight: FontWeight.w600,
                                color: AppColors.cyan,
                              ),
                            ),
                            const SizedBox(height: 6),
                            MarkdownBody(
                              data: comment.body,
                              selectable: true,
                            ),
                          ],
                        ),
                      ),
                    ),
                ],
              ],
            ),
    );
  }

  Widget _buildBreakdownContent(IssueBreakdown analysis) {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        _sectionHeader('Difficulty Assessment'),
        Text(
          '${analysis.difficulty.toUpperCase()} — ${analysis.difficultyReason}',
          style: const TextStyle(fontSize: 12.5, height: 1.45),
        ),
        const SizedBox(height: 12),
        _sectionHeader('Problem'),
        Text(
          analysis.problemSummary,
          style: const TextStyle(fontSize: 12.5, height: 1.5),
        ),
        const SizedBox(height: 12),
        _sectionHeader('Likely Area'),
        Text(
          analysis.likelyArea,
          style: const TextStyle(
            fontSize: 12.5,
            color: AppColors.cyan,
            fontWeight: FontWeight.w500,
          ),
        ),
        const SizedBox(height: 12),
        _sectionHeader('What to Investigate'),
        for (final item in analysis.whatToInvestigate)
          Padding(
            padding: const EdgeInsets.only(bottom: 5),
            child: Row(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                const Text('• ', style: TextStyle(color: AppColors.indigo)),
                Expanded(
                  child: Text(
                    item,
                    style: const TextStyle(fontSize: 12.5, height: 1.4),
                  ),
                ),
              ],
            ),
          ),
        const SizedBox(height: 12),
        _sectionHeader('Implementation Plan'),
        for (var i = 0; i < analysis.implementationPlan.length; i++)
          CheckboxListTile(
            dense: true,
            contentPadding: EdgeInsets.zero,
            controlAffinity: ListTileControlAffinity.leading,
            value: _checkedSteps.contains(i),
            onChanged: (checked) {
              setState(() {
                if (checked == true) {
                  _checkedSteps.add(i);
                } else {
                  _checkedSteps.remove(i);
                }
              });
            },
            title: Text(
              analysis.implementationPlan[i],
              style: TextStyle(
                fontSize: 12.5,
                decoration:
                    _checkedSteps.contains(i) ? TextDecoration.lineThrough : null,
                color: _checkedSteps.contains(i)
                    ? AppColors.textSecondary
                    : AppColors.textPrimary,
              ),
            ),
          ),
        const SizedBox(height: 10),
        _sectionHeader('Validation'),
        for (final step in analysis.validationSteps)
          Padding(
            padding: const EdgeInsets.only(bottom: 5),
            child: Row(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                const Icon(
                  Icons.check_circle_outline,
                  size: 15,
                  color: AppColors.emerald,
                ),
                const SizedBox(width: 6),
                Expanded(
                  child: Text(
                    step,
                    style: const TextStyle(fontSize: 12.5, height: 1.4),
                  ),
                ),
              ],
            ),
          ),
        if (analysis.citations.isNotEmpty) ...[
          const SizedBox(height: 12),
          _sectionHeader('Suggested Code Locations'),
          Wrap(
            spacing: 6,
            runSpacing: 6,
            children: [
              for (final citation in analysis.citations)
                ActionChip(
                  avatar: const Icon(Icons.code, size: 14, color: AppColors.cyan),
                  label: Text(
                    '${citation.filePath}:${citation.startLine}-${citation.endLine}',
                    style: const TextStyle(fontSize: 11, fontFamily: 'monospace'),
                  ),
                  onPressed: () {
                    Navigator.of(context).pop();
                    widget.onOpenCitation(citation);
                  },
                ),
            ],
          ),
        ],
      ],
    );
  }

  Widget _sectionHeader(String title) {
    return Padding(
      padding: const EdgeInsets.only(bottom: 4),
      child: Text(
        title.toUpperCase(),
        style: const TextStyle(
          fontSize: 11,
          letterSpacing: 0.7,
          fontWeight: FontWeight.w700,
          color: AppColors.textSecondary,
        ),
      ),
    );
  }

  Widget _pill(String label, Color color) {
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 4),
      decoration: BoxDecoration(
        color: color.withValues(alpha: 0.14),
        borderRadius: BorderRadius.circular(99),
        border: Border.all(color: color.withValues(alpha: 0.35)),
      ),
      child: Text(
        label,
        style: TextStyle(
          fontSize: 11,
          fontWeight: FontWeight.w600,
          color: color,
        ),
      ),
    );
  }
}
