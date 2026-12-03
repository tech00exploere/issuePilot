import 'package:flutter/material.dart';
import 'package:flutter_web_auth_2/flutter_web_auth_2.dart';

import '../models/models.dart';
import '../services/api_client.dart';
import '../services/auth_session_store.dart';
import '../theme/app_theme.dart';

class AuthScreen extends StatefulWidget {
  const AuthScreen({
    super.key,
    required this.apiClient,
    required this.sessionStore,
    required this.onAuthenticated,
  });

  final IssuePilotApiClient apiClient;
  final AuthSessionStore sessionStore;
  final ValueChanged<AuthUser> onAuthenticated;

  @override
  State<AuthScreen> createState() => _AuthScreenState();
}

class _AuthScreenState extends State<AuthScreen> {
  final _patController = TextEditingController();
  AuthConfig? _authConfig;
  bool _loadingConfig = true;
  bool _includePrivate = false;
  bool _showPatCard = false;
  bool _submitting = false;
  String? _errorMessage;

  @override
  void initState() {
    super.initState();
    _loadConfig();
  }

  @override
  void dispose() {
    _patController.dispose();
    super.dispose();
  }

  Future<void> _loadConfig() async {
    setState(() {
      _loadingConfig = true;
      _errorMessage = null;
    });
    try {
      final cfg = await widget.apiClient.getAuthConfig();
      if (!mounted) return;
      setState(() {
        _authConfig = cfg;
        if (!cfg.oauthConfigured) {
          _showPatCard = true;
        }
      });
    } catch (e) {
      if (!mounted) return;
      setState(() {
        _showPatCard = true;
        _errorMessage =
            'Cannot reach Express backend at ${widget.apiClient.baseUrl}. Tap the server URL badge to configure it.';
      });
    } finally {
      if (mounted) {
        setState(() => _loadingConfig = false);
      }
    }
  }

  Future<void> _startOAuth() async {
    final scheme = _authConfig?.mobileRedirectScheme ?? 'issuepilot';
    final redirectUri = '$scheme://auth/callback';
    final url = widget.apiClient.buildGitHubOAuthStartUrl(
      includePrivate: _includePrivate,
      redirectUri: redirectUri,
    );

    setState(() {
      _submitting = true;
      _errorMessage = null;
    });

    try {
      final callbackResult = await FlutterWebAuth2.authenticate(
        url: url,
        callbackUrlScheme: scheme,
      );
      final uri = Uri.parse(callbackResult);
      final error = uri.queryParameters['error'];
      if (error != null && error.isNotEmpty) {
        throw Exception('GitHub OAuth returned error: $error');
      }
      final token = uri.queryParameters['token'];
      if (token == null || token.isEmpty) {
        throw Exception('OAuth callback did not return a session token.');
      }

      widget.apiClient.setAuthToken(token);
      await widget.sessionStore.saveToken(token);
      final user = await widget.apiClient.getCurrentUser();
      if (user == null) {
        throw Exception('Failed to load authenticated user profile.');
      }
      if (!mounted) return;
      widget.onAuthenticated(user);
    } catch (e) {
      if (!mounted) return;
      setState(() => _errorMessage = e.toString());
    } finally {
      if (mounted) {
        setState(() => _submitting = false);
      }
    }
  }

  Future<void> _submitPat() async {
    final token = _patController.text.trim();
    if (token.isEmpty) return;

    setState(() {
      _submitting = true;
      _errorMessage = null;
    });

    try {
      final result = await widget.apiClient.loginWithPat(token);
      await widget.sessionStore.saveToken(result.token);
      if (!mounted) return;
      widget.onAuthenticated(result.user);
    } catch (e) {
      if (!mounted) return;
      setState(() => _errorMessage = e.toString());
    } finally {
      if (mounted) {
        setState(() => _submitting = false);
      }
    }
  }

  Future<void> _openServerSettingsDialog() async {
    final controller = TextEditingController(text: widget.apiClient.baseUrl);
    String? testStatus;
    bool testing = false;

    await showModalBottomSheet<void>(
      context: context,
      isScrollControlled: true,
      backgroundColor: AppColors.surface,
      shape: const RoundedRectangleBorder(
        borderRadius: BorderRadius.vertical(top: Radius.circular(20)),
      ),
      builder: (ctx) {
        return StatefulBuilder(
          builder: (ctx, setModalState) {
            return Padding(
              padding: EdgeInsets.only(
                left: 20,
                right: 20,
                top: 20,
                bottom: MediaQuery.of(ctx).viewInsets.bottom + 24,
              ),
              child: Column(
                mainAxisSize: MainAxisSize.min,
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  const Text(
                    'Express API Server URL',
                    style: TextStyle(fontSize: 16, fontWeight: FontWeight.bold),
                  ),
                  const SizedBox(height: 6),
                  const Text(
                    'Use http://10.0.2.2:4000/api on Android Emulator, http://localhost:4000/api on iOS Simulator, or your PC LAN IP on a physical phone.',
                    style: TextStyle(fontSize: 12, color: AppColors.textSecondary),
                  ),
                  const SizedBox(height: 14),
                  TextField(
                    controller: controller,
                    keyboardType: TextInputType.url,
                    style: const TextStyle(fontSize: 13, fontFamily: 'monospace'),
                    decoration: const InputDecoration(
                      labelText: 'Base API URL',
                      hintText: 'http://10.0.2.2:4000/api',
                    ),
                  ),
                  if (testStatus != null) ...[
                    const SizedBox(height: 10),
                    Text(
                      testStatus!,
                      style: const TextStyle(fontSize: 12, color: AppColors.cyan),
                    ),
                  ],
                  const SizedBox(height: 16),
                  Row(
                    children: [
                      OutlinedButton(
                        onPressed: testing
                            ? null
                            : () async {
                                setModalState(() {
                                  testing = true;
                                  testStatus = null;
                                });
                                widget.apiClient.setBaseUrl(controller.text);
                                try {
                                  final health = await widget.apiClient.checkHealth();
                                  setModalState(() {
                                    testStatus =
                                        'Connected (${health['service']} · status: ${health['status']})';
                                  });
                                } catch (e) {
                                  setModalState(() => testStatus = 'Failed: $e');
                                } finally {
                                  setModalState(() => testing = false);
                                }
                              },
                        child: Text(testing ? 'Testing...' : 'Ping /health'),
                      ),
                      const Spacer(),
                      FilledButton(
                        onPressed: () async {
                          final nextUrl = controller.text.trim();
                          widget.apiClient.setBaseUrl(nextUrl);
                          await widget.sessionStore.saveApiBaseUrl(nextUrl);
                          if (ctx.mounted) Navigator.pop(ctx);
                          await _loadConfig();
                        },
                        child: const Text('Save & Reconnect'),
                      ),
                    ],
                  ),
                ],
              ),
            );
          },
        );
      },
    );
  }

  @override
  Widget build(BuildContext context) {
    final oauthConfigured = _authConfig?.oauthConfigured ?? false;

    return Scaffold(
      body: SafeArea(
        child: SingleChildScrollView(
          padding: const EdgeInsets.all(20),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Row(
                children: [
                  Container(
                    padding: const EdgeInsets.all(10),
                    decoration: BoxDecoration(
                      color: AppColors.indigo.withValues(alpha: 0.16),
                      borderRadius: BorderRadius.circular(12),
                      border: Border.all(
                        color: AppColors.indigo.withValues(alpha: 0.4),
                      ),
                    ),
                    child: const Icon(Icons.explore, color: AppColors.indigo),
                  ),
                  const SizedBox(width: 12),
                  const Text(
                    'IssuePilot',
                    style: TextStyle(fontSize: 22, fontWeight: FontWeight.bold),
                  ),
                  const Spacer(),
                  ActionChip(
                    avatar: const Icon(Icons.dns_outlined, size: 16),
                    label: const Text('Server', style: TextStyle(fontSize: 12)),
                    onPressed: _openServerSettingsDialog,
                  ),
                ],
              ),
              const SizedBox(height: 24),
              const Text(
                'Contribute to open-source repositories from anywhere.',
                style: TextStyle(
                  fontSize: 26,
                  fontWeight: FontWeight.bold,
                  height: 1.2,
                ),
              ),
              const SizedBox(height: 10),
              const Text(
                'Explore unfamiliar codebases, inspect module structure, and ask RAG-grounded architectural questions backed by Gemini & pgvector.',
                style: TextStyle(
                  fontSize: 14,
                  color: AppColors.textSecondary,
                  height: 1.5,
                ),
              ),
              const SizedBox(height: 20),
              Card(
                child: Padding(
                  padding: const EdgeInsets.all(18),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.stretch,
                    children: [
                      const Text(
                        'Connect GitHub',
                        style: TextStyle(fontSize: 16, fontWeight: FontWeight.w600),
                      ),
                      const SizedBox(height: 4),
                      Text(
                        'API: ${widget.apiClient.baseUrl}',
                        style: const TextStyle(
                          fontSize: 11,
                          fontFamily: 'monospace',
                          color: AppColors.textSecondary,
                        ),
                      ),
                      if (_errorMessage != null) ...[
                        const SizedBox(height: 12),
                        Container(
                          padding: const EdgeInsets.all(12),
                          decoration: BoxDecoration(
                            color: AppColors.rose.withValues(alpha: 0.12),
                            borderRadius: BorderRadius.circular(10),
                            border: Border.all(
                              color: AppColors.rose.withValues(alpha: 0.35),
                            ),
                          ),
                          child: Text(
                            _errorMessage!,
                            style: const TextStyle(fontSize: 12, color: Color(0xFFFDA4AF)),
                          ),
                        ),
                      ],
                      const SizedBox(height: 14),
                      SwitchListTile(
                        contentPadding: EdgeInsets.zero,
                        value: _includePrivate,
                        onChanged: (val) => setState(() => _includePrivate = val),
                        title: const Text(
                          'Authorize private repositories',
                          style: TextStyle(fontSize: 13, fontWeight: FontWeight.w500),
                        ),
                        subtitle: const Text(
                          'Requests GitHub repo scope instead of public_repo only',
                          style: TextStyle(fontSize: 11, color: AppColors.textSecondary),
                        ),
                      ),
                      const SizedBox(height: 8),
                      if (_loadingConfig)
                        const Center(
                          child: Padding(
                            padding: EdgeInsets.symmetric(vertical: 12),
                            child: CircularProgressIndicator(strokeWidth: 2),
                          ),
                        )
                      else if (oauthConfigured)
                        FilledButton.icon(
                          onPressed: _submitting ? null : _startOAuth,
                          icon: const Icon(Icons.code),
                          label: Text(
                            _submitting ? 'Signing in...' : 'Continue with GitHub OAuth',
                          ),
                          style: FilledButton.styleFrom(
                            backgroundColor: Colors.white,
                            foregroundColor: Colors.black,
                            padding: const EdgeInsets.symmetric(vertical: 14),
                          ),
                        )
                      else
                        Container(
                          padding: const EdgeInsets.all(12),
                          decoration: BoxDecoration(
                            color: AppColors.amber.withValues(alpha: 0.12),
                            borderRadius: BorderRadius.circular(10),
                            border: Border.all(
                              color: AppColors.amber.withValues(alpha: 0.35),
                            ),
                          ),
                          child: const Text(
                            'GitHub OAuth credentials are not configured in .env yet. Use a Personal Access Token below for instant local testing.',
                            style: TextStyle(fontSize: 12, color: Color(0xFFFDE68A)),
                          ),
                        ),
                      const SizedBox(height: 12),
                      OutlinedButton.icon(
                        onPressed: () => setState(() => _showPatCard = !_showPatCard),
                        icon: const Icon(Icons.vpn_key_outlined, size: 16),
                        label: Text(
                          _showPatCard
                              ? 'Hide Personal Access Token'
                              : 'Sign in with Personal Access Token',
                        ),
                      ),
                      if (_showPatCard) ...[
                        const SizedBox(height: 12),
                        TextField(
                          controller: _patController,
                          obscureText: true,
                          style: const TextStyle(fontSize: 13, fontFamily: 'monospace'),
                          decoration: const InputDecoration(
                            labelText: 'GitHub PAT',
                            hintText: 'ghp_... or github_pat_...',
                          ),
                        ),
                        const SizedBox(height: 10),
                        FilledButton(
                          onPressed: _submitting ? null : _submitPat,
                          style: FilledButton.styleFrom(
                            backgroundColor: AppColors.indigo,
                            padding: const EdgeInsets.symmetric(vertical: 13),
                          ),
                          child: Text(
                            _submitting ? 'Verifying with GitHub...' : 'Verify & Connect',
                          ),
                        ),
                      ],
                    ],
                  ),
                ),
              ),
              const SizedBox(height: 18),
              _FeatureTile(
                icon: Icons.account_tree_outlined,
                title: 'Codebase Explorer',
                subtitle: 'Browse directory trees, branches, languages, and source files.',
              ),
              const SizedBox(height: 10),
              _FeatureTile(
                icon: Icons.auto_awesome_outlined,
                title: 'RAG Codebase Q&A',
                subtitle:
                    'Index repositories with Gemini + pgvector and jump directly to cited lines.',
              ),
            ],
          ),
        ),
      ),
    );
  }
}

class _FeatureTile extends StatelessWidget {
  const _FeatureTile({
    required this.icon,
    required this.title,
    required this.subtitle,
  });

  final IconData icon;
  final String title;
  final String subtitle;

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.all(14),
      decoration: BoxDecoration(
        color: AppColors.surface.withValues(alpha: 0.7),
        borderRadius: BorderRadius.circular(14),
        border: Border.all(color: AppColors.border),
      ),
      child: Row(
        children: [
          Icon(icon, color: AppColors.indigo, size: 22),
          const SizedBox(width: 12),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  title,
                  style: const TextStyle(fontSize: 13, fontWeight: FontWeight.w600),
                ),
                const SizedBox(height: 2),
                Text(
                  subtitle,
                  style: const TextStyle(fontSize: 12, color: AppColors.textSecondary),
                ),
              ],
            ),
          ),
        ],
      ),
    );
  }
}
