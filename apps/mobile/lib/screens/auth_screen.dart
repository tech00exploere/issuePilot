import 'package:flutter/material.dart';

import '../core/theme/stockpilot_theme.dart';
import '../models/models.dart';
import '../services/api_client.dart';
import '../services/auth_session_store.dart';

class AuthScreen extends StatefulWidget {
  const AuthScreen({
    super.key,
    required this.apiClient,
    required this.sessionStore,
    required this.onAuthenticated,
  });

  final StockPilotApiClient apiClient;
  final AuthSessionStore sessionStore;
  final ValueChanged<AuthUser> onAuthenticated;

  @override
  State<AuthScreen> createState() => _AuthScreenState();
}

class _AuthScreenState extends State<AuthScreen> {
  final _emailController = TextEditingController(text: 'demo@stockpilot.com');
  final _passwordController = TextEditingController(text: 'demo123456');
  final _displayNameController = TextEditingController(text: 'Demo Trader');

  bool _isRegister = false;
  bool _submitting = false;
  String? _error;

  @override
  void dispose() {
    _emailController.dispose();
    _passwordController.dispose();
    _displayNameController.dispose();
    super.dispose();
  }

  Future<void> _submitAuth() async {
    setState(() {
      _submitting = true;
      _error = null;
    });

    try {
      final email = _emailController.text.trim();
      final password = _passwordController.text.trim();

      if (email.isEmpty || password.isEmpty) {
        throw Exception('Please fill in email and password.');
      }

      late final ({AuthUser user, String token}) authResult;
      if (_isRegister) {
        final name = _displayNameController.text.trim();
        authResult = await widget.apiClient.register(email, password, name.isEmpty ? 'StockTrader' : name);
      } else {
        authResult = await widget.apiClient.login(email, password);
      }

      await widget.sessionStore.saveToken(authResult.token);
      if (!mounted) return;
      widget.onAuthenticated(authResult.user);
    } catch (e) {
      if (mounted) {
        setState(() => _error = e.toString());
      }
    } finally {
      if (mounted) setState(() => _submitting = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: StockPilotColors.background,
      body: Center(
        child: SingleChildScrollView(
          padding: const EdgeInsets.all(24),
          child: Column(
            mainAxisAlignment: MainAxisAlignment.center,
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              const Icon(
                Icons.candlestick_chart,
                color: StockPilotColors.primary,
                size: 64,
              ),
              const SizedBox(height: 12),
              const Text(
                'StockPilot',
                textAlign: TextAlign.center,
                style: TextStyle(
                  color: StockPilotColors.textPrimary,
                  fontSize: 28,
                  fontWeight: FontWeight.bold,
                ),
              ),
              const SizedBox(height: 6),
              const Text(
                'Smart Stock Research, Portfolio Tracking & Paper Trading',
                textAlign: TextAlign.center,
                style: TextStyle(
                  color: StockPilotColors.textSecondary,
                  fontSize: 13,
                ),
              ),
              const SizedBox(height: 32),

              Card(
                child: Padding(
                  padding: const EdgeInsets.all(20),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.stretch,
                    children: [
                      Text(
                        _isRegister ? 'Create Account' : 'Welcome Back',
                        style: const TextStyle(
                          color: StockPilotColors.textPrimary,
                          fontSize: 18,
                          fontWeight: FontWeight.bold,
                        ),
                      ),
                      const SizedBox(height: 16),
                      if (_isRegister) ...[
                        TextField(
                          controller: _displayNameController,
                          decoration: const InputDecoration(
                            labelText: 'Full Name',
                            prefixIcon: Icon(Icons.person_outline),
                          ),
                        ),
                        const SizedBox(height: 12),
                      ],
                      TextField(
                        controller: _emailController,
                        keyboardType: TextInputType.emailAddress,
                        decoration: const InputDecoration(
                          labelText: 'Email Address',
                          prefixIcon: Icon(Icons.email_outlined),
                        ),
                      ),
                      const SizedBox(height: 12),
                      TextField(
                        controller: _passwordController,
                        obscureText: true,
                        decoration: const InputDecoration(
                          labelText: 'Password',
                          prefixIcon: Icon(Icons.lock_outline),
                        ),
                      ),
                      if (_error != null) ...[
                        const SizedBox(height: 12),
                        Text(
                          _error!,
                          style: const TextStyle(color: StockPilotColors.negative, fontSize: 13),
                        ),
                      ],
                      const SizedBox(height: 20),
                      ElevatedButton(
                        style: ElevatedButton.styleFrom(
                          backgroundColor: StockPilotColors.primary,
                          padding: const EdgeInsets.vertical(14),
                          shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(10)),
                        ),
                        onPressed: _submitting ? null : _submitAuth,
                        child: _submitting
                            ? const SizedBox(
                                height: 20,
                                width: 20,
                                child: CircularProgressIndicator(strokeWidth: 2, color: Colors.white),
                              )
                            : Text(
                                _isRegister ? 'SIGN UP' : 'SIGN IN',
                                style: const TextStyle(color: Colors.white, fontWeight: FontWeight.bold),
                              ),
                      ),
                      const SizedBox(height: 12),
                      TextButton(
                        onPressed: () => setState(() => _isRegister = !_isRegister),
                        child: Text(
                          _isRegister ? 'Already have an account? Sign In' : 'New to StockPilot? Create Account',
                          style: const TextStyle(color: StockPilotColors.accent),
                        ),
                      ),
                    ],
                  ),
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}
