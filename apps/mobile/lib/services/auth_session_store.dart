import 'package:flutter/foundation.dart';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import 'package:shared_preferences/shared_preferences.dart';

class AuthSessionStore {
  static const _tokenKey = 'issuepilot_jwt_token';
  static const _apiUrlKey = 'issuepilot_api_base_url';
  static const _compiledApiBaseUrl = String.fromEnvironment('API_BASE_URL');

  final FlutterSecureStorage _secureStorage = const FlutterSecureStorage();

  static String defaultApiBaseUrl() {
    if (_compiledApiBaseUrl.trim().isNotEmpty) {
      return _compiledApiBaseUrl.trim();
    }
    if (!kIsWeb && defaultTargetPlatform == TargetPlatform.android) {
      return 'http://10.0.2.2:4000/api';
    }
    return 'http://localhost:4000/api';
  }

  Future<String?> loadToken() {
    return _secureStorage.read(key: _tokenKey);
  }

  Future<void> saveToken(String token) {
    return _secureStorage.write(key: _tokenKey, value: token);
  }

  Future<void> clearToken() {
    return _secureStorage.delete(key: _tokenKey);
  }

  Future<String> loadApiBaseUrl() async {
    final prefs = await SharedPreferences.getInstance();
    final saved = prefs.getString(_apiUrlKey);
    if (saved != null && saved.trim().isNotEmpty) {
      return saved.trim();
    }
    return defaultApiBaseUrl();
  }

  Future<void> saveApiBaseUrl(String url) async {
    final prefs = await SharedPreferences.getInstance();
    await prefs.setString(_apiUrlKey, url.trim());
  }
}
