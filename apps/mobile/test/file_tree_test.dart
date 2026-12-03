import 'package:flutter_test/flutter_test.dart';
import 'package:issuepilot_mobile/models/models.dart';
import 'package:issuepilot_mobile/utils/file_tree.dart';

void main() {
  const entries = [
    RepoTreeEntry(
      path: 'README.md',
      name: 'README.md',
      type: 'blob',
      sha: '1',
      size: 128,
    ),
    RepoTreeEntry(
      path: 'lib/main.dart',
      name: 'main.dart',
      type: 'blob',
      sha: '2',
      size: 512,
    ),
    RepoTreeEntry(
      path: 'lib/auth/login.dart',
      name: 'login.dart',
      type: 'blob',
      sha: '3',
      size: 256,
    ),
    RepoTreeEntry(
      path: 'android',
      name: 'android',
      type: 'tree',
      sha: '4',
      size: null,
    ),
  ];

  test('buildFileTree sorts folders before files alphabetically', () {
    final tree = buildFileTree(entries);
    expect(tree.map((n) => '${n.type}:${n.name}').toList(), [
      'tree:android',
      'tree:lib',
      'blob:README.md',
    ]);

    final libNode = tree.firstWhere((n) => n.name == 'lib');
    expect(libNode.children.map((n) => '${n.type}:${n.name}').toList(), [
      'tree:auth',
      'blob:main.dart',
    ]);
  });

  test('filterFileTree keeps ancestor folders for matching leaf files', () {
    final tree = buildFileTree(entries);
    final filtered = filterFileTree(tree, 'login');
    expect(filtered, hasLength(1));
    expect(filtered.first.name, 'lib');
    expect(filtered.first.children.first.name, 'auth');
    expect(filtered.first.children.first.children.first.path, 'lib/auth/login.dart');
  });

  test('formatFileSize formats bytes, KB, and MB', () {
    expect(formatFileSize(512), '512 B');
    expect(formatFileSize(2048), '2.0 KB');
    expect(formatFileSize(2 * 1024 * 1024), '2.00 MB');
  });
}
