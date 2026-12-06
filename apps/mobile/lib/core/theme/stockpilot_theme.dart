import 'package:flutter/material.dart';

class StockPilotColors {
  // Backgrounds & Surface
  static const Color background = Color(0xFF0F172A); // Slate 900
  static const Color surface = Color(0xFF1E293B);    // Slate 800
  static const Color surfaceLight = Color(0xFF334155); // Slate 700
  static const Color border = Color(0xFF475569);      // Slate 600

  // Brand Accents
  static const Color primary = Color(0xFF6366F1);     // Indigo 500
  static const Color primaryDark = Color(0xFF4F46E5); // Indigo 600
  static const Color accent = Color(0xFF38BDF8);      // Sky 400

  // Financial Indicators
  static const Color positive = Color(0xFF10B981);    // Emerald 500
  static const Color positiveBg = Color(0xFF064E3B);  // Emerald 900
  static const Color negative = Color(0xFFEF4444);    // Red 500
  static const Color negativeBg = Color(0xFF7F1D1D);  // Red 900

  // Typography
  static const Color textPrimary = Color(0xFFF8FAFC);   // Slate 50
  static const Color textSecondary = Color(0xFF94A3B8); // Slate 400
  static const Color textMuted = Color(0xFF64748B);     // Slate 500
}

ThemeData buildStockPilotDarkTheme() {
  final base = ThemeData.dark(useMaterial3: true);
  return base.copyWith(
    scaffoldBackgroundColor: StockPilotColors.background,
    colorScheme: const ColorScheme.dark(
      primary: StockPilotColors.primary,
      secondary: StockPilotColors.accent,
      surface: StockPilotColors.surface,
      error: StockPilotColors.negative,
    ),
    appBarTheme: const AppBarTheme(
      backgroundColor: StockPilotColors.background,
      elevation: 0,
      centerTitle: false,
      titleTextStyle: TextStyle(
        color: StockPilotColors.textPrimary,
        fontSize: 18,
        fontWeight: FontWeight.bold,
      ),
      iconTheme: IconThemeData(color: StockPilotColors.textPrimary),
    ),
    cardTheme: CardThemeData(
      color: StockPilotColors.surface,
      elevation: 0,
      margin: EdgeInsets.zero,
      shape: RoundedRectangleBorder(
        borderRadius: BorderRadius.circular(12),
        side: const BorderSide(color: StockPilotColors.surfaceLight, width: 1),
      ),
    ),
    bottomNavigationBarTheme: const BottomNavigationBarThemeData(
      backgroundColor: StockPilotColors.surface,
      selectedItemColor: StockPilotColors.primary,
      unselectedItemColor: StockPilotColors.textMuted,
      type: BottomNavigationBarType.fixed,
      elevation: 8,
    ),
    chipTheme: ChipThemeData(
      backgroundColor: StockPilotColors.surfaceLight,
      labelStyle: const TextStyle(color: StockPilotColors.textPrimary, fontSize: 12),
      padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 2),
      shape: RoundedRectangleBorder(
        borderRadius: BorderRadius.circular(8),
        side: const BorderSide(color: StockPilotColors.border, width: 0.5),
      ),
    ),
    inputDecorationTheme: InputDecorationTheme(
      filled: true,
      fillColor: StockPilotColors.surface,
      contentPadding: const EdgeInsets.symmetric(horizontal: 16, vertical: 12),
      border: OutlineInputBorder(
        borderRadius: BorderRadius.circular(10),
        borderSide: const BorderSide(color: StockPilotColors.border),
      ),
      enabledBorder: OutlineInputBorder(
        borderRadius: BorderRadius.circular(10),
        borderSide: const BorderSide(color: StockPilotColors.border),
      ),
      focusedBorder: OutlineInputBorder(
        borderRadius: BorderRadius.circular(10),
        borderSide: const BorderSide(color: StockPilotColors.primary, width: 1.5),
      ),
      labelStyle: const TextStyle(color: StockPilotColors.textSecondary),
      hintStyle: const TextStyle(color: StockPilotColors.textMuted),
    ),
  );
}
