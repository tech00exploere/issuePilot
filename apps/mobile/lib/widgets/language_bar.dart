import 'package:flutter/material.dart';

import '../models/models.dart';
import '../theme/app_theme.dart';
import '../utils/file_tree.dart';

class LanguageBar extends StatelessWidget {
  const LanguageBar({super.key, required this.stats});

  final List<RepoLanguageStat> stats;

  @override
  Widget build(BuildContext context) {
    if (stats.isEmpty) {
      return const Text(
        'No language breakdown available.',
        style: TextStyle(fontSize: 12, color: AppColors.textSecondary),
      );
    }

    final topStats = stats.take(6).toList();
    final otherPct = stats
        .skip(6)
        .fold<double>(0, (sum, item) => sum + item.percentage);

    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        ClipRRect(
          borderRadius: BorderRadius.circular(99),
          child: SizedBox(
            height: 10,
            child: Row(
              children: [
                for (final stat in topStats)
                  Expanded(
                    flex: (stat.percentage * 10).round().clamp(1, 1000),
                    child: Container(color: languageColor(stat.language)),
                  ),
                if (otherPct > 0)
                  Expanded(
                    flex: (otherPct * 10).round().clamp(1, 1000),
                    child: Container(color: const Color(0xFF475569)),
                  ),
              ],
            ),
          ),
        ),
        const SizedBox(height: 10),
        Wrap(
          spacing: 12,
          runSpacing: 6,
          children: [
            for (final stat in topStats)
              Row(
                mainAxisSize: MainAxisSize.min,
                children: [
                  Container(
                    width: 9,
                    height: 9,
                    decoration: BoxDecoration(
                      color: languageColor(stat.language),
                      shape: BoxShape.circle,
                    ),
                  ),
                  const SizedBox(width: 5),
                  Text(
                    '${stat.language} ${stat.percentage.toStringAsFixed(1)}%',
                    style: const TextStyle(fontSize: 12, color: AppColors.textPrimary),
                  ),
                ],
              ),
            if (otherPct > 0)
              Row(
                mainAxisSize: MainAxisSize.min,
                children: [
                  Container(
                    width: 9,
                    height: 9,
                    decoration: const BoxDecoration(
                      color: Color(0xFF475569),
                      shape: BoxShape.circle,
                    ),
                  ),
                  const SizedBox(width: 5),
                  Text(
                    'Other ${otherPct.toStringAsFixed(1)}%',
                    style: const TextStyle(
                      fontSize: 12,
                      color: AppColors.textSecondary,
                    ),
                  ),
                ],
              ),
          ],
        ),
      ],
    );
  }
}
