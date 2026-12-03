import 'package:flutter/material.dart';

import 'models/models.dart';
import 'screens/auth_screen.dart';
import 'screens/dashboard_screen.dart';
import 'services/api_client.dart';
import 'services/auth_session_store.dart';
import 'theme/app_theme.dart';

void main() {
  WidgetsFlutterBinding.ensureInitialized();
  runApp(const IssuePilotApp());
}

class IssuePilotApp extends StatefulWidget {
  const IssuePilotApp({super.key});

  @override
  State<IssuePilotApp> createState() => _IssuePilotAppState();
}

class _IssuePilotAppState extends State<IssuePilotApp> {
  final _sessionStore = AuthSessionStore();
  late final IssuePilotApiClient _apiClient;

  bool _initializing = true;
  AuthUser? _currentUser;

  @override
  void initState() {
    super.initState();
    _apiClient = IssuePilotApiClient(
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
      // Fall back to login screen if saved session cannot be restored.
    } finally {
      if (mounted) {
        setState(() => _initializing = false);
      }
    }
  }

  Future<void> _handleSignOut() async {
    await _apiClient.logout();
    await _sessionStore.clearToken();
    if (mounted) {
      setState(() => _currentUser = null);
    }
  }

  @override
  Widget build(BuildContext context) {
    return MaterialApp(
      title: 'IssuePilot',
      debugShowCheckedModeBanner: false,
      theme: buildIssuePilotTheme(),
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
