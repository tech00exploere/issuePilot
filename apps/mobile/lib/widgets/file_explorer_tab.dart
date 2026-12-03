import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_markdown/flutter_markdown.dart';
import 'package:url_launcher/url_launcher.dart';

import '../models/models.dart';
import '../theme/app_theme.dart';
import '../utils/file_tree.dart';

class HighlightLineRange {
  const HighlightLineRange({
    required this.startLine,
    required this.endLine,
  });

  final int startLine;
  final int endLine;
}

class FileExplorerTab extends StatefulWidget {
  const FileExplorerTab({
    super.key,
    required this.entries,
    required this.truncated,
    required this.loadingTree,
    required this.selectedPath,
    required this.fileContent,
    required this.loadingFile,
    required this.fileError,
    required this.highlightRange,
    required this.onSelectFile,
    required this.onExpandTruncatedFolder,
  });

  final List<RepoTreeEntry> entries;
  final bool truncated;
  final bool loadingTree;
  final String? selectedPath;
  final RepoFileContent? fileContent;
  final bool loadingFile;
  final String? fileError;
  final HighlightLineRange? highlightRange;
  final ValueChanged<String> onSelectFile;
  final Future<List<RepoTreeEntry>> Function(String path) onExpandTruncatedFolder;

  @override
  State<FileExplorerTab> createState() => _FileExplorerTabState();
}

class _FileExplorerTabState extends State<FileExplorerTab> {
  final _searchController = TextEditingController();
  final _scrollController = ScrollController();
  final Set<String> _expandedPaths = {};
  final Map<String, List<FileTreeNode>> _lazyChildren = {};
  String? _loadingFolder;
  bool _rawMarkdown = false;
  bool _showingViewerOnCompact = false;

  @override
  void didUpdateWidget(covariant FileExplorerTab oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (widget.selectedPath != null &&
        (widget.selectedPath != oldWidget.selectedPath ||
            widget.highlightRange != oldWidget.highlightRange)) {
      _showingViewerOnCompact = true;
      if (widget.highlightRange != null &&
          widget.selectedPath!.toLowerCase().endsWith('.md')) {
        _rawMarkdown = true;
      }
      if (widget.highlightRange != null) {
        WidgetsBinding.instance.addPostFrameCallback((_) {
          if (_scrollController.hasClients) {
            final offset = ((widget.highlightRange!.startLine - 4).clamp(0, 100000)) * 20.0;
            _scrollController.animateTo(
              offset.clamp(0.0, _scrollController.position.maxScrollExtent),
              duration: const Duration(milliseconds: 280),
              curve: Curves.easeOut,
            );
          }
        });
      }
    }
  }

  @override
  void dispose() {
    _searchController.dispose();
    _scrollController.dispose();
    super.dispose();
  }

  Future<void> _toggleFolder(FileTreeNode node) async {
    if (_expandedPaths.contains(node.path)) {
      setState(() => _expandedPaths.remove(node.path));
      return;
    }

    setState(() => _expandedPaths.add(node.path));

    if (widget.truncated &&
        node.children.isEmpty &&
        !_lazyChildren.containsKey(node.path)) {
      setState(() => _loadingFolder = node.path);
      try {
        final entries = await widget.onExpandTruncatedFolder(node.path);
        final nodes = entries
            .map(
              (item) => FileTreeNode(
                path: item.path,
                name: item.name,
                type: item.type,
                size: item.size,
              ),
            )
            .toList()
          ..sort((a, b) {
            if (a.type != b.type) return a.isDirectory ? -1 : 1;
            return a.name.toLowerCase().compareTo(b.name.toLowerCase());
          });
        if (!mounted) return;
        setState(() => _lazyChildren[node.path] = nodes);
      } finally {
        if (mounted) setState(() => _loadingFolder = null);
      }
    }
  }

  @override
  Widget build(BuildContext context) {
    final rootTree = buildFileTree(widget.entries);
    final query = _searchController.text;
    final visibleTree = filterFileTree(rootTree, query);
    final isSearching = query.trim().isNotEmpty;

    return LayoutBuilder(
      builder: (context, constraints) {
        final isWide = constraints.maxWidth >= 820;

        if (isWide) {
          return Row(
            children: [
              SizedBox(
                width: 310,
                child: _buildTreePanel(visibleTree, isSearching),
              ),
              const VerticalDivider(width: 1),
              Expanded(child: _buildCodeViewer(showBackButton: false)),
            ],
          );
        }

        if (_showingViewerOnCompact && widget.selectedPath != null) {
          return _buildCodeViewer(showBackButton: true);
        }

        return _buildTreePanel(visibleTree, isSearching);
      },
    );
  }

  Widget _buildTreePanel(List<FileTreeNode> nodes, bool isSearching) {
    return Column(
      children: [
        Padding(
          padding: const EdgeInsets.all(12),
          child: Column(
            children: [
              TextField(
                controller: _searchController,
                onChanged: (_) => setState(() {}),
                style: const TextStyle(fontSize: 13),
                decoration: InputDecoration(
                  hintText: 'Filter files...',
                  prefixIcon: const Icon(Icons.search, size: 18),
                  suffixIcon: isSearching
                      ? IconButton(
                          icon: const Icon(Icons.close, size: 16),
                          onPressed: () {
                            _searchController.clear();
                            setState(() {});
                          },
                        )
                      : null,
                ),
              ),
              if (widget.truncated) ...[
                const SizedBox(height: 8),
                Container(
                  padding: const EdgeInsets.all(8),
                  decoration: BoxDecoration(
                    color: AppColors.amber.withValues(alpha: 0.12),
                    borderRadius: BorderRadius.circular(8),
                    border: Border.all(color: AppColors.amber.withValues(alpha: 0.35)),
                  ),
                  child: const Text(
                    'Large repository: GitHub truncated full recursive tree; folders load on demand.',
                    style: TextStyle(fontSize: 11, color: Color(0xFFFDE68A)),
                  ),
                ),
              ],
            ],
          ),
        ),
        const Divider(height: 1),
        Expanded(
          child: widget.loadingTree
              ? const Center(child: CircularProgressIndicator())
              : nodes.isEmpty
                  ? Center(
                      child: Text(
                        isSearching
                            ? 'No matching files found.'
                            : 'This repository tree is empty.',
                        style: const TextStyle(
                          fontSize: 13,
                          color: AppColors.textSecondary,
                        ),
                      ),
                    )
                  : ListView(
                      padding: const EdgeInsets.symmetric(vertical: 6),
                      children: _buildTreeWidgets(nodes, 0, isSearching),
                    ),
        ),
      ],
    );
  }

  List<Widget> _buildTreeWidgets(
    List<FileTreeNode> nodes,
    int depth,
    bool isSearching,
  ) {
    final widgets = <Widget>[];
    for (final node in nodes) {
      final leftPadding = 12.0 + depth * 16.0;
      if (node.isDirectory) {
        final isOpen = isSearching || _expandedPaths.contains(node.path);
        final children =
            node.children.isNotEmpty ? node.children : (_lazyChildren[node.path] ?? []);
        widgets.add(
          InkWell(
            onTap: () => _toggleFolder(node),
            child: Padding(
              padding: EdgeInsets.only(
                left: leftPadding,
                right: 12,
                top: 8,
                bottom: 8,
              ),
              child: Row(
                children: [
                  Icon(
                    isOpen ? Icons.expand_more : Icons.chevron_right,
                    size: 16,
                    color: AppColors.textSecondary,
                  ),
                  const SizedBox(width: 4),
                  Icon(
                    isOpen ? Icons.folder_open : Icons.folder,
                    size: 16,
                    color: AppColors.indigo,
                  ),
                  const SizedBox(width: 8),
                  Expanded(
                    child: Text(
                      node.name,
                      overflow: TextOverflow.ellipsis,
                      style: const TextStyle(
                        fontSize: 13,
                        fontWeight: FontWeight.w500,
                      ),
                    ),
                  ),
                  if (_loadingFolder == node.path)
                    const SizedBox(
                      width: 12,
                      height: 12,
                      child: CircularProgressIndicator(strokeWidth: 1.5),
                    ),
                ],
              ),
            ),
          ),
        );
        if (isOpen && children.isNotEmpty) {
          widgets.addAll(_buildTreeWidgets(children, depth + 1, isSearching));
        }
      } else {
        final isSelected = widget.selectedPath == node.path;
        widgets.add(
          InkWell(
            onTap: () {
              setState(() => _showingViewerOnCompact = true);
              widget.onSelectFile(node.path);
            },
            child: Container(
              color: isSelected
                  ? AppColors.indigo.withValues(alpha: 0.16)
                  : Colors.transparent,
              padding: EdgeInsets.only(
                left: leftPadding + 20,
                right: 12,
                top: 8,
                bottom: 8,
              ),
              child: Row(
                children: [
                  Icon(
                    Icons.description_outlined,
                    size: 15,
                    color: isSelected ? AppColors.indigo : AppColors.textSecondary,
                  ),
                  const SizedBox(width: 8),
                  Expanded(
                    child: Text(
                      node.name,
                      overflow: TextOverflow.ellipsis,
                      style: TextStyle(
                        fontSize: 13,
                        color: isSelected
                            ? Colors.white
                            : AppColors.textPrimary.withValues(alpha: 0.9),
                      ),
                    ),
                  ),
                  if (node.size != null)
                    Text(
                      formatFileSize(node.size),
                      style: const TextStyle(
                        fontSize: 10,
                        fontFamily: 'monospace',
                        color: AppColors.textSecondary,
                      ),
                    ),
                ],
              ),
            ),
          ),
        );
      }
    }
    return widgets;
  }

  Widget _buildCodeViewer({required bool showBackButton}) {
    final file = widget.fileContent;

    if (widget.loadingFile) {
      return const Center(child: CircularProgressIndicator());
    }

    if (widget.fileError != null) {
      return Center(
        child: Padding(
          padding: const EdgeInsets.all(24),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              if (showBackButton)
                TextButton.icon(
                  onPressed: () => setState(() => _showingViewerOnCompact = false),
                  icon: const Icon(Icons.arrow_back),
                  label: const Text('Back to files'),
                ),
              Text(
                widget.fileError!,
                textAlign: TextAlign.center,
                style: const TextStyle(color: AppColors.rose),
              ),
            ],
          ),
        ),
      );
    }

    if (file == null) {
      return const Center(
        child: Padding(
          padding: EdgeInsets.all(24),
          child: Text(
            'Select a file from the tree to inspect its source.',
            textAlign: TextAlign.center,
            style: TextStyle(color: AppColors.textSecondary),
          ),
        ),
      );
    }

    final isMarkdown = RegExp(r'\.(md|mdx)$', caseSensitive: false).hasMatch(file.name);
    final lines = file.content?.split('\n') ?? const <String>[];

    return Column(
      children: [
        Container(
          padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 8),
          decoration: const BoxDecoration(
            color: AppColors.surface,
            border: Border(bottom: BorderSide(color: AppColors.border)),
          ),
          child: Row(
            children: [
              if (showBackButton)
                IconButton(
                  tooltip: 'Files',
                  icon: const Icon(Icons.arrow_back, size: 18),
                  onPressed: () => setState(() => _showingViewerOnCompact = false),
                ),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      file.path,
                      overflow: TextOverflow.ellipsis,
                      style: const TextStyle(
                        fontSize: 12,
                        fontFamily: 'monospace',
                        fontWeight: FontWeight.w600,
                      ),
                    ),
                    const SizedBox(height: 2),
                    Text(
                      '${formatFileSize(file.size)}${file.content != null ? ' · ${lines.length} lines' : ''}${widget.highlightRange != null ? ' · Cited L${widget.highlightRange!.startLine}-${widget.highlightRange!.endLine}' : ''}',
                      style: const TextStyle(
                        fontSize: 10,
                        color: AppColors.textSecondary,
                      ),
                    ),
                  ],
                ),
              ),
              if (isMarkdown && file.content != null)
                TextButton(
                  onPressed: () => setState(() => _rawMarkdown = !_rawMarkdown),
                  child: Text(_rawMarkdown ? 'Rendered' : 'Raw'),
                ),
              if (file.content != null)
                IconButton(
                  tooltip: 'Copy file contents',
                  icon: const Icon(Icons.copy, size: 17),
                  onPressed: () async {
                    await Clipboard.setData(ClipboardData(text: file.content!));
                    if (mounted) {
                      ScaffoldMessenger.of(context).showSnackBar(
                        const SnackBar(content: Text('Copied file to clipboard')),
                      );
                    }
                  },
                ),
              IconButton(
                tooltip: 'Open on GitHub',
                icon: const Icon(Icons.open_in_new, size: 17),
                onPressed: () => launchUrl(
                  Uri.parse(file.htmlUrl),
                  mode: LaunchMode.externalApplication,
                ),
              ),
            ],
          ),
        ),
        Expanded(
          child: file.isTooLarge
              ? Center(
                  child: Padding(
                    padding: const EdgeInsets.all(24),
                    child: Column(
                      mainAxisSize: MainAxisSize.min,
                      children: [
                        Text(
                          'File exceeds inline viewer limit (${formatFileSize(file.size)})',
                          style: const TextStyle(fontWeight: FontWeight.w600),
                        ),
                        const SizedBox(height: 12),
                        FilledButton.icon(
                          onPressed: () => launchUrl(
                            Uri.parse(file.htmlUrl),
                            mode: LaunchMode.externalApplication,
                          ),
                          icon: const Icon(Icons.open_in_new, size: 16),
                          label: const Text('Open on GitHub'),
                        ),
                      ],
                    ),
                  ),
                )
              : (file.isBinary || file.content == null)
                  ? Center(
                      child: Text(
                        'Binary file preview unavailable (${formatFileSize(file.size)}).',
                        style: const TextStyle(color: AppColors.textSecondary),
                      ),
                    )
                  : (isMarkdown && !_rawMarkdown)
                      ? Markdown(
                          data: file.content!,
                          selectable: true,
                          onTapLink: (_, href, _) {
                            if (href != null) {
                              launchUrl(
                                Uri.parse(href),
                                mode: LaunchMode.externalApplication,
                              );
                            }
                          },
                        )
                      : SingleChildScrollView(
                          controller: _scrollController,
                          child: SingleChildScrollView(
                            scrollDirection: Axis.horizontal,
                            padding: const EdgeInsets.symmetric(vertical: 8),
                            child: Column(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              children: [
                                for (var i = 0; i < lines.length; i++)
                                  _buildCodeLine(i + 1, lines[i]),
                              ],
                            ),
                          ),
                        ),
        ),
      ],
    );
  }

  Widget _buildCodeLine(int lineNumber, String lineText) {
    final range = widget.highlightRange;
    final highlighted =
        range != null && lineNumber >= range.startLine && lineNumber <= range.endLine;

    return Container(
      color: highlighted
          ? AppColors.indigo.withValues(alpha: 0.22)
          : Colors.transparent,
      padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 1),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          SizedBox(
            width: 44,
            child: Text(
              '$lineNumber',
              textAlign: TextAlign.right,
              style: TextStyle(
                fontFamily: 'monospace',
                fontSize: 11.5,
                height: 1.5,
                color: highlighted ? AppColors.cyan : AppColors.textSecondary,
              ),
            ),
          ),
          const SizedBox(width: 12),
          SelectableText(
            lineText.isEmpty ? ' ' : lineText,
            style: const TextStyle(
              fontFamily: 'monospace',
              fontSize: 12,
              height: 1.5,
              color: AppColors.textPrimary,
            ),
          ),
        ],
      ),
    );
  }
}
