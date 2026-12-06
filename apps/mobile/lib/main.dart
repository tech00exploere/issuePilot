import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import 'core/theme/stockpilot_theme.dart';
import 'models/models.dart';
import 'screens/auth_screen.dart';
import 'screens/dashboard_screen.dart';
import 'services/api_client.dart';
import 'services/auth_session_store.dart';

void main() {
  WidgetsFlutterBinding.ensureInitialized();
  runApp(const ProviderScope(child: StockPilotApp()));
}

class StockPilotApp extends StatefulWidget {
  const StockPilotApp({super.key});

  @override
  State<StockPilotApp> createState() => _StockPilotAppState();
}

class _StockPilotAppState extends State<StockPilotApp> {
  final _sessionStore = AuthSessionStore();
  late final StockPilotApiClient _apiClient;

  bool _initializing = true;
  AuthUser? _currentUser;

  @override
  void initState() {
    super.initState();
    _apiClient = StockPilotApiClient(
      baseUrl: AuthSessionStore.defaultApiBaseUrl(),
    );
    _restoreSession();
  }

  Future<void> _restoreSession() async {
    try {
      final savedUrl = await _sessionStore.loadApiBaseUrl();
      _apiClient.setBaseUrl(savedUrl);

      final savedToken = await _sessionStore.loadToken();
      if (savedToken != null && savedToken.isNotEmpty) {
        _apiClient.setAuthToken(savedToken);
        final user = await _apiClient.getCurrentUser();
        if (mounted) {
          setState(() => _currentUser = user);
        }
      }
    } catch (_) {
      // Fall back to login screen if session cannot be restored
    } finally {
      if (mounted) {
        setState(() => _initializing = false);
      }
    }
  }

  Future<void> _handleSignOut() async {
    await _sessionStore.clearToken();
    _apiClient.setAuthToken(null);
    if (mounted) {
      setState(() => _currentUser = null);
    }
  }

  @override
  Widget build(BuildContext context) {
    return MaterialApp(
      title: 'StockPilot',
      debugShowCheckedModeBanner: false,
      theme: buildStockPilotDarkTheme(),
      home: _initializing
          ? const Scaffold(
              body: Center(child: CircularProgressIndicator()),
            )
          : _currentUser == null
              ? AuthScreen(
                  apiClient: _apiClient,
                  sessionStore: _sessionStore,
                  onAuthenticated: (user) => setState(() => _currentUser = user),
                )
              : DashboardScreen(
                  user: _currentUser!,
                  apiClient: _apiClient,
                  onSignOut: _handleSignOut,
                ),
    );
  }
}
