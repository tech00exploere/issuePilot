import 'dart:ui';

import '../models/models.dart';

class FileTreeNode {
  FileTreeNode({
    required this.path,
    required this.name,
    required this.type,
    required this.size,
    List<FileTreeNode>? children,
  }) : children = children ?? [];

  final String path;
  final String name;
  final String type; // 'tree' | 'blob'
  final int? size;
  final List<FileTreeNode> children;

  bool get isDirectory => type == 'tree';
}

const Map<String, int> _languageColorMap = {
  'Dart': 0xFF00B4AB,
  'TypeScript': 0xFF3178C6,
  'JavaScript': 0xFFF1E05A,
  'Python': 0xFF3572A5,
  'Go': 0xFF00ADD8,
  'Rust': 0xFFDEA584,
  'Java': 0xFFB07219,
  'C++': 0xFFF34B7D,
  'C': 0xFF555555,
  'C#': 0xFF178600,
  'Ruby': 0xFF701516,
  'PHP': 0xFF4F5D95,
  'Swift': 0xFFF05138,
  'Kotlin': 0xFFA97BFF,
  'HTML': 0xFFE34C26,
  'CSS': 0xFF563D7C,
  'Shell': 0xFF89E051,
  'Dockerfile': 0xFF384D54,
  'Svelte': 0xFFFF3E00,
  'Vue': 0xFF41B883,
};

Color languageColor(String? language) {
  if (language == null) return const Color(0xFF64748B);
  return Color(_languageColorMap[language] ?? 0xFF6366F1);
}

String formatFileSize(int? bytes) {
  if (bytes == null) return '';
  if (bytes < 1024) return '$bytes B';
  if (bytes < 1024 * 1024) return '${(bytes / 1024).toStringAsFixed(1)} KB';
  return '${(bytes / (1024 * 1024)).toStringAsFixed(2)} MB';
}

List<FileTreeNode> _sortNodes(List<FileTreeNode> nodes) {
  nodes.sort((a, b) {
    if (a.type != b.type) {
      return a.isDirectory ? -1 : 1;
    }
    return a.name.toLowerCase().compareTo(b.name.toLowerCase());
  });
  for (final node in nodes) {
    if (node.isDirectory && node.children.isNotEmpty) {
      _sortNodes(node.children);
    }
  }
  return nodes;
}

List<FileTreeNode> buildFileTree(List<RepoTreeEntry> entries) {
  final roots = <FileTreeNode>[];
  final nodeMap = <String, FileTreeNode>{};

  FileTreeNode ensureFolder(String folderPath) {
    final existing = nodeMap[folderPath];
    if (existing != null) return existing;

    final segments = folderPath.split('/');
    final folderNode = FileTreeNode(
      path: folderPath,
      name: segments.last,
      type: 'tree',
      size: null,
    );
    nodeMap[folderPath] = folderNode;

    if (segments.length == 1) {
      roots.add(folderNode);
    } else {
      final parentPath = segments.sublist(0, segments.length - 1).join('/');
      ensureFolder(parentPath).children.add(folderNode);
    }
    return folderNode;
  }

  for (final entry in entries) {
    if (entry.type == 'tree') {
      ensureFolder(entry.path);
      continue;
    }
    if (nodeMap.containsKey(entry.path)) continue;

    final fileNode = FileTreeNode(
      path: entry.path,
      name: entry.name,
      type: 'blob',
      size: entry.size,
    );
    nodeMap[entry.path] = fileNode;

    final lastSlash = entry.path.lastIndexOf('/');
    if (lastSlash == -1) {
      roots.add(fileNode);
    } else {
      final parentPath = entry.path.substring(0, lastSlash);
      ensureFolder(parentPath).children.add(fileNode);
    }
  }

  return _sortNodes(roots);
}

List<FileTreeNode> filterFileTree(List<FileTreeNode> nodes, String query) {
  final normalized = query.trim().toLowerCase();
  if (normalized.isEmpty) return nodes;

  final filtered = <FileTreeNode>[];
  for (final node in nodes) {
    if (!node.isDirectory) {
      if (node.path.toLowerCase().contains(normalized)) {
        filtered.add(node);
      }
      continue;
    }

    final matchingChildren = filterFileTree(node.children, normalized);
    if (matchingChildren.isNotEmpty || node.path.toLowerCase().contains(normalized)) {
      filtered.add(
        FileTreeNode(
          path: node.path,
          name: node.name,
          type: node.type,
          size: node.size,
          children: matchingChildren.isNotEmpty ? matchingChildren : node.children,
        ),
      );
    }
  }
  return filtered;
}
