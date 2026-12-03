import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_markdown/flutter_markdown.dart';

import '../models/models.dart';
import '../services/api_client.dart';
import '../theme/app_theme.dart';

const List<String> _suggestedPrompts = [
  'How is this codebase structured and where is the entry point?',
  'How does authentication or request handling work?',
  'Where are database models or core domain services defined?',
  'How are tests organized and how can I verify changes?',
];

class CodebaseQaTab extends StatefulWidget {
  const CodebaseQaTab({
    super.key,
    required this.repositoryId,
    required this.repoFullName,
    required this.activeBranch,
    required this.apiClient,
    required this.initialStatus,
    required this.onStatusChange,
    required this.onOpenCitation,
  });

  final String repositoryId;
  final String repoFullName;
  final String activeBranch;
  final IssuePilotApiClient apiClient;
  final RepositoryIndexStatusResponse? initialStatus;
  final ValueChanged<RepositoryIndexStatusResponse> onStatusChange;
  final ValueChanged<CodeCitation> onOpenCitation;

  @override
  State<CodebaseQaTab> createState() => _CodebaseQaTabState();
}

class _CodebaseQaTabState extends State<CodebaseQaTab> {
  final _questionController = TextEditingController();
  final _scrollController = ScrollController();

  RepositoryIndexStatusResponse? _status;
  List<QaMessage> _messages = [];
  bool _loadingMessages = true;
  bool _startingIndex = false;
  bool _asking = false;
  String? _errorMessage;
  Timer? _pollTimer;

  @override
  void initState() {
    super.initState();
    _status = widget.initialStatus;
    _loadQaData();
  }

  @override
  void didUpdateWidget(covariant CodebaseQaTab oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (widget.initialStatus != oldWidget.initialStatus &&
        widget.initialStatus != null) {
      _status = widget.initialStatus;
      _syncPolling();
    }
  }

  @override
  void dispose() {
    _pollTimer?.cancel();
    _questionController.dispose();
    _scrollController.dispose();
    super.dispose();
  }

  Future<void> _loadQaData() async {
    setState(() => _loadingMessages = true);
    try {
      final results = await Future.wait([
        widget.apiClient.listQaMessages(widget.repositoryId),
        widget.apiClient.getRepositoryIndexStatus(widget.repositoryId),
      ]);
      if (!mounted) return;
      setState(() {
        _messages = results[0] as List<QaMessage>;
        _status = results[1] as RepositoryIndexStatusResponse;
      });
      widget.onStatusChange(_status!);
      _syncPolling();
      _scrollToBottom();
    } catch (e) {
      if (mounted) {
        setState(() => _errorMessage = e.toString());
      }
    } finally {
      if (mounted) setState(() => _loadingMessages = false);
    }
  }

  void _syncPolling() {
    final isIndexing = _status?.indexStatus == 'indexing';
    if (!isIndexing) {
      _pollTimer?.cancel();
      _pollTimer = null;
      return;
    }

    _pollTimer ??= Timer.periodic(const Duration(seconds: 2), (_) async {
      try {
        final next =
            await widget.apiClient.getRepositoryIndexStatus(widget.repositoryId);
        if (!mounted) return;
        setState(() => _status = next);
        widget.onStatusChange(next);
        if (next.indexStatus != 'indexing') {
          _pollTimer?.cancel();
          _pollTimer = null;
        }
      } catch (_) {}
    });
  }

  void _scrollToBottom() {
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (_scrollController.hasClients) {
        _scrollController.animateTo(
          _scrollController.position.maxScrollExtent,
          duration: const Duration(milliseconds: 240),
          curve: Curves.easeOut,
        );
      }
    });
  }

  Future<void> _startIndexing() async {
    setState(() {
      _startingIndex = true;
      _errorMessage = null;
    });

    try {
      final next = await widget.apiClient.startRepositoryIndexing(
        widget.repositoryId,
        branch: widget.activeBranch,
      );
      if (!mounted) return;
      setState(() => _status = next);
      widget.onStatusChange(next);
      _syncPolling();
    } catch (e) {
      if (mounted) setState(() => _errorMessage = e.toString());
    } finally {
      if (mounted) setState(() => _startingIndex = false);
    }
  }

  Future<void> _ask([String? preset]) async {
    final question = (preset ?? _questionController.text).trim();
    if (question.isEmpty || _asking) return;

    setState(() {
      _asking = true;
      _errorMessage = null;
      if (preset == null) _questionController.clear();
    });

    try {
      final res =
          await widget.apiClient.askCodebaseQuestion(widget.repositoryId, question);
      if (!mounted) return;
      setState(() {
        _messages = [..._messages, res.userMessage, res.assistantMessage];
      });
      _scrollToBottom();
    } catch (e) {
      if (!mounted) return;
      if (preset == null) _questionController.text = question;
      setState(() => _errorMessage = e.toString());
    } finally {
      if (mounted) setState(() => _asking = false);
    }
  }

  Future<void> _clearHistory() async {
    try {
      await widget.apiClient.clearQaMessages(widget.repositoryId);
      if (mounted) setState(() => _messages = []);
    } catch (e) {
      if (mounted) setState(() => _errorMessage = e.toString());
    }
  }

  @override
  Widget build(BuildContext context) {
    final statusStr = _status?.indexStatus ?? 'pending';
    final isIndexing = statusStr == 'indexing';
    final isReady =
        statusStr == 'ready' && (_status?.indexedChunksCount ?? 0) > 0;
    final latestJob = _status?.latestJob;

    final progress = (latestJob != null && latestJob.totalFiles > 0)
        ? (latestJob.processedFiles / latestJob.totalFiles).clamp(0.05, 1.0)
        : null;

    return Column(
      children: [
        Padding(
          padding: const EdgeInsets.fromLTRB(12, 12, 12, 6),
          child: Card(
            child: Padding(
              padding: const EdgeInsets.all(14),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Row(
                    children: [
                      const Icon(Icons.storage_outlined,
                          size: 18, color: AppColors.indigo),
                      const SizedBox(width: 8),
                      Expanded(
                        child: Text(
                          isReady
                              ? 'AI Ready · ${_status!.indexedChunksCount} chunks (${_status!.indexedBranch ?? widget.activeBranch})'
                              : isIndexing
                                  ? 'Indexing ${widget.repoFullName}...'
                                  : statusStr == 'failed'
                                      ? 'Indexing Failed'
                                      : 'Not Indexed for AI Q&A',
                          style: const TextStyle(
                            fontSize: 13,
                            fontWeight: FontWeight.w600,
                          ),
                        ),
                      ),
                      FilledButton.icon(
                        onPressed:
                            (_startingIndex || isIndexing) ? null : _startIndexing,
                        icon: Icon(
                          isReady ? Icons.refresh : Icons.auto_awesome,
                          size: 15,
                        ),
                        label: Text(
                          isIndexing
                              ? 'Indexing'
                              : isReady
                                  ? 'Re-index'
                                  : 'Index',
                          style: const TextStyle(fontSize: 12),
                        ),
                        style: FilledButton.styleFrom(
                          backgroundColor: AppColors.indigo,
                          padding: const EdgeInsets.symmetric(
                            horizontal: 12,
                            vertical: 8,
                          ),
                        ),
                      ),
                    ],
                  ),
                  if (isIndexing) ...[
                    const SizedBox(height: 10),
                    LinearProgressIndicator(value: progress),
                    if (latestJob != null) ...[
                      const SizedBox(height: 4),
                      Text(
                        '${latestJob.status} · ${latestJob.processedFiles}/${latestJob.totalFiles} files · ${latestJob.totalChunks} chunks',
                        style: const TextStyle(
                          fontSize: 11,
                          color: AppColors.textSecondary,
                        ),
                      ),
                    ],
                  ],
                  if (statusStr == 'failed' && _status?.indexError != null) ...[
                    const SizedBox(height: 8),
                    Text(
                      _status!.indexError!,
                      style: const TextStyle(fontSize: 11, color: AppColors.rose),
                    ),
                  ],
                ],
              ),
            ),
          ),
        ),
        if (_errorMessage != null)
          Padding(
            padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 4),
            child: Container(
              width: double.infinity,
              padding: const EdgeInsets.all(10),
              decoration: BoxDecoration(
                color: AppColors.rose.withValues(alpha: 0.12),
                borderRadius: BorderRadius.circular(10),
                border: Border.all(color: AppColors.rose.withValues(alpha: 0.35)),
              ),
              child: Text(
                _errorMessage!,
                style: const TextStyle(fontSize: 12, color: Color(0xFFFDA4AF)),
              ),
            ),
          ),
        Expanded(
          child: _loadingMessages
              ? const Center(child: CircularProgressIndicator())
              : _messages.isEmpty
                  ? ListView(
                      padding: const EdgeInsets.all(16),
                      children: [
                        const SizedBox(height: 12),
                        const Icon(Icons.auto_awesome,
                            size: 36, color: AppColors.indigo),
                        const SizedBox(height: 10),
                        Text(
                          'Ask anything about ${widget.repoFullName}',
                          textAlign: TextAlign.center,
                          style: const TextStyle(
                            fontSize: 16,
                            fontWeight: FontWeight.bold,
                          ),
                        ),
                        const SizedBox(height: 6),
                        Text(
                          isReady
                              ? 'Tap a prompt below or type your own architectural question. Answers cite exact files and line ranges.'
                              : 'Tap Index above first to embed the repository into pgvector.',
                          textAlign: TextAlign.center,
                          style: const TextStyle(
                            fontSize: 12,
                            color: AppColors.textSecondary,
                          ),
                        ),
                        const SizedBox(height: 18),
                        for (final prompt in _suggestedPrompts)
                          Padding(
                            padding: const EdgeInsets.only(bottom: 8),
                            child: OutlinedButton(
                              onPressed: (isReady && !_asking)
                                  ? () => _ask(prompt)
                                  : null,
                              style: OutlinedButton.styleFrom(
                                alignment: Alignment.centerLeft,
                                padding: const EdgeInsets.all(14),
                                side: const BorderSide(color: AppColors.border),
                              ),
                              child: Text(
                                prompt,
                                style: const TextStyle(
                                  fontSize: 12.5,
                                  color: AppColors.textPrimary,
                                ),
                              ),
                            ),
                          ),
                      ],
                    )
                  : ListView.builder(
                      controller: _scrollController,
                      padding: const EdgeInsets.all(12),
                      itemCount: _messages.length + (_asking ? 1 : 0),
                      itemBuilder: (context, index) {
                        if (index >= _messages.length) {
                          return const Padding(
                            padding: EdgeInsets.symmetric(vertical: 12),
                            child: Row(
                              children: [
                                SizedBox(
                                  width: 18,
                                  height: 18,
                                  child: CircularProgressIndicator(strokeWidth: 2),
                                ),
                                SizedBox(width: 10),
                                Text(
                                  'Searching pgvector and generating grounded answer...',
                                  style: TextStyle(
                                    fontSize: 12,
                                    color: AppColors.textSecondary,
                                  ),
                                ),
                              ],
                            ),
                          );
                        }

                        final msg = _messages[index];
                        final isUser = msg.role == 'user';
                        return Align(
                          alignment: isUser
                              ? Alignment.centerRight
                              : Alignment.centerLeft,
                          child: Container(
                            margin: const EdgeInsets.only(bottom: 12),
                            padding: const EdgeInsets.all(14),
                            constraints: BoxConstraints(
                              maxWidth: MediaQuery.of(context).size.width * 0.88,
                            ),
                            decoration: BoxDecoration(
                              color: isUser ? AppColors.indigo : AppColors.surface,
                              borderRadius: BorderRadius.circular(16),
                              border: isUser
                                  ? null
                                  : Border.all(color: AppColors.border),
                            ),
                            child: Column(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              children: [
                                if (isUser)
                                  Text(
                                    msg.content,
                                    style: const TextStyle(
                                      fontSize: 13.5,
                                      color: Colors.white,
                                    ),
                                  )
                                else
                                  MarkdownBody(
                                    data: msg.content,
                                    selectable: true,
                                  ),
                                if (!isUser && msg.citations.isNotEmpty) ...[
                                  const Divider(height: 18),
                                  Text(
                                    'Referenced Code (${msg.citations.length})',
                                    style: const TextStyle(
                                      fontSize: 11,
                                      fontWeight: FontWeight.w600,
                                      color: AppColors.textSecondary,
                                    ),
                                  ),
                                  const SizedBox(height: 8),
                                  Wrap(
                                    spacing: 6,
                                    runSpacing: 6,
                                    children: [
                                      for (final c in msg.citations)
                                        ActionChip(
                                          avatar: const Icon(
                                            Icons.code,
                                            size: 14,
                                            color: AppColors.cyan,
                                          ),
                                          label: Text(
                                            '${c.filePath}:${c.startLine}-${c.endLine}',
                                            style: const TextStyle(
                                              fontSize: 11,
                                              fontFamily: 'monospace',
                                            ),
                                          ),
                                          onPressed: () => widget.onOpenCitation(c),
                                        ),
                                    ],
                                  ),
                                ],
                              ],
                            ),
                          ),
                        );
                      },
                    ),
        ),
        Container(
          padding: const EdgeInsets.fromLTRB(12, 8, 12, 12),
          decoration: const BoxDecoration(
            color: AppColors.surface,
            border: Border(top: BorderSide(color: AppColors.border)),
          ),
          child: Row(
            children: [
              if (_messages.isNotEmpty)
                IconButton(
                  tooltip: 'Clear chat history',
                  icon: const Icon(Icons.delete_outline, size: 20),
                  onPressed: _clearHistory,
                ),
              Expanded(
                child: TextField(
                  controller: _questionController,
                  enabled: isReady && !_asking,
                  maxLines: 3,
                  minLines: 1,
                  style: const TextStyle(fontSize: 13),
                  decoration: InputDecoration(
                    hintText: isReady
                        ? 'Ask about modules, flows, or files...'
                        : 'Index repository above to enable Q&A',
                  ),
                  onSubmitted: (_) => _ask(),
                ),
              ),
              const SizedBox(width: 8),
              IconButton.filled(
                onPressed: (isReady && !_asking) ? () => _ask() : null,
                style: IconButton.styleFrom(backgroundColor: AppColors.indigo),
                icon: const Icon(Icons.send, size: 18),
              ),
            ],
          ),
        ),
      ],
    );
  }
}
