import 'dart:convert';
import 'package:http/http.dart' as http;
import '../models/models.dart';

class ApiException implements Exception {
  ApiException(this.statusCode, this.message);

  final int statusCode;
  final String message;

  @override
  String toString() => message;
}

class StockPilotApiClient {
  StockPilotApiClient({
    required String baseUrl,
    http.Client? httpClient,
    String? authToken,
  })  : _baseUrl = _normalizeBaseUrl(baseUrl),
        _httpClient = httpClient ?? http.Client() {
    _authToken = authToken;
  }

  String _baseUrl;
  final http.Client _httpClient;
  String? _authToken;

  String get baseUrl => _baseUrl;
  String? get authToken => _authToken;

  void setBaseUrl(String nextBaseUrl) {
    _baseUrl = _normalizeBaseUrl(nextBaseUrl);
  }

  void setAuthToken(String? token) {
    _authToken = token;
  }

  static String _normalizeBaseUrl(String url) {
    return url.trim().replaceAll(RegExp(r'/+$'), '');
  }

  Future<Map<String, dynamic>> _requestJson(
    String method,
    String path, {
    Map<String, String>? queryParameters,
    Object? body,
    bool requireAuth = true,
  }) async {
    var uri = Uri.parse('$_baseUrl$path');
    if (queryParameters != null && queryParameters.isNotEmpty) {
      uri = uri.replace(queryParameters: queryParameters);
    }

    final headers = <String, String>{
      'Content-Type': 'application/json',
      'Accept': 'application/json',
    };
    if (requireAuth && _authToken != null && _authToken!.isNotEmpty) {
      headers['Authorization'] = 'Bearer $_authToken';
    }

    final encodedBody = body != null ? jsonEncode(body) : null;

    late http.Response response;
    switch (method) {
      case 'GET':
        response = await _httpClient.get(uri, headers: headers);
        break;
      case 'POST':
        response = await _httpClient.post(uri, headers: headers, body: encodedBody);
        break;
      case 'DELETE':
        response = await _httpClient.delete(uri, headers: headers, body: encodedBody);
        break;
      default:
        throw ArgumentError('Unsupported HTTP method: $method');
    }

    Map<String, dynamic> decoded = const {};
    if (response.body.isNotEmpty) {
      final parsed = jsonDecode(response.body);
      if (parsed is Map<String, dynamic>) {
        decoded = parsed;
      }
    }

    if (response.statusCode < 200 || response.statusCode >= 300) {
      final message = decoded['message']?.toString() ??
          'Request failed with status ${response.statusCode}';
      throw ApiException(response.statusCode, message);
    }

    return decoded;
  }

  // Auth Methods
  Future<AuthUser?> getCurrentUser() async {
    if (_authToken == null || _authToken!.isEmpty) return null;
    try {
      final json = await _requestJson('GET', '/auth/me');
      return AuthUser.fromJson(json['user'] as Map<String, dynamic>);
    } on ApiException catch (e) {
      if (e.statusCode == 401) return null;
      rethrow;
    }
  }

  Future<({AuthUser user, String token})> login(String email, String password) async {
    final json = await _requestJson(
      'POST',
      '/auth/login',
      body: {'email': email, 'password': password},
      requireAuth: false,
    );
    final jwt = json['token'] as String;
    _authToken = jwt;
    return (
      user: AuthUser.fromJson(json['user'] as Map<String, dynamic>),
      token: jwt,
    );
  }

  Future<({AuthUser user, String token})> register(String email, String password, String displayName) async {
    final json = await _requestJson(
      'POST',
      '/auth/register',
      body: {'email': email, 'password': password, 'displayName': displayName},
      requireAuth: false,
    );
    final jwt = json['token'] as String;
    _authToken = jwt;
    return (
      user: AuthUser.fromJson(json['user'] as Map<String, dynamic>),
      token: jwt,
    );
  }

  // Market & Stocks Methods
  Future<MarketOverviewResponse> getMarketOverview() async {
    final json = await _requestJson('GET', '/market/overview');
    return MarketOverviewResponse.fromJson(json);
  }

  Future<List<StockSummary>> searchStocks(String query) async {
    final json = await _requestJson('GET', '/stocks/search', queryParameters: {'q': query});
    return (json['stocks'] as List<dynamic>? ?? const [])
        .map((e) => StockSummary.fromJson(e as Map<String, dynamic>))
        .toList();
  }

  Future<StockSummary> getStockBySymbol(String symbol) async {
    final json = await _requestJson('GET', '/stocks/$symbol');
    return StockSummary.fromJson(json['stock'] as Map<String, dynamic>);
  }

  Future<List<CandleDataPoint>> getStockHistory(String symbol, {String period = '1M'}) async {
    final json = await _requestJson('GET', '/stocks/$symbol/history', queryParameters: {'period': period});
    return (json['history'] as List<dynamic>? ?? const [])
        .map((e) => CandleDataPoint.fromJson(e as Map<String, dynamic>))
        .toList();
  }

  // Paper Trading Methods
  Future<PortfolioSummary> getPortfolio() async {
    final json = await _requestJson('GET', '/portfolio');
    return PortfolioSummary.fromJson(json['portfolio'] as Map<String, dynamic>);
  }

  Future<List<HoldingSummary>> getHoldings() async {
    final json = await _requestJson('GET', '/portfolio/holdings');
    return (json['holdings'] as List<dynamic>? ?? const [])
        .map((e) => HoldingSummary.fromJson(e as Map<String, dynamic>))
        .toList();
  }

  Future<({PaperOrder order, PortfolioSummary portfolio})> executeOrder(
    String symbol,
    String orderType,
    int quantity,
  ) async {
    final json = await _requestJson(
      'POST',
      '/paper-trading/orders',
      body: {
        'symbol': symbol,
        'orderType': orderType,
        'quantity': quantity,
      },
    );
    return (
      order: PaperOrder.fromJson(json['order'] as Map<String, dynamic>),
      portfolio: PortfolioSummary.fromJson(json['portfolio'] as Map<String, dynamic>),
    );
  }

  Future<List<PaperOrder>> getOrders() async {
    final json = await _requestJson('GET', '/paper-trading/orders');
    return (json['orders'] as List<dynamic>? ?? const [])
        .map((e) => PaperOrder.fromJson(e as Map<String, dynamic>))
        .toList();
  }

  Future<PortfolioSummary> resetPortfolio() async {
    final json = await _requestJson('POST', '/paper-trading/reset');
    return PortfolioSummary.fromJson(json['portfolio'] as Map<String, dynamic>);
  }

  // Watchlist Methods
  Future<List<WatchlistSummary>> getWatchlists() async {
    final json = await _requestJson('GET', '/watchlists');
    return (json['watchlists'] as List<dynamic>? ?? const [])
        .map((e) => WatchlistSummary.fromJson(e as Map<String, dynamic>))
        .toList();
  }

  Future<WatchlistSummary> createWatchlist(String name) async {
    final json = await _requestJson('POST', '/watchlists', body: {'name': name});
    return WatchlistSummary.fromJson(json['watchlist'] as Map<String, dynamic>);
  }

  Future<WatchlistSummary> addStockToWatchlist(String watchlistId, String symbol) async {
    final json = await _requestJson('POST', '/watchlists/$watchlistId/stocks', body: {'symbol': symbol});
    return WatchlistSummary.fromJson(json['watchlist'] as Map<String, dynamic>);
  }

  Future<WatchlistSummary> removeStockFromWatchlist(String watchlistId, String symbol) async {
    final json = await _requestJson('DELETE', '/watchlists/$watchlistId/stocks/$symbol');
    return WatchlistSummary.fromJson(json['watchlist'] as Map<String, dynamic>);
  }

  // Price Alert Methods
  Future<List<PriceAlert>> getAlerts() async {
    final json = await _requestJson('GET', '/alerts');
    return (json['alerts'] as List<dynamic>? ?? const [])
        .map((e) => PriceAlert.fromJson(e as Map<String, dynamic>))
        .toList();
  }

  Future<PriceAlert> createAlert(String symbol, String alertType, double targetValue) async {
    final json = await _requestJson(
      'POST',
      '/alerts',
      body: {
        'symbol': symbol,
        'alertType': alertType,
        'targetValue': targetValue,
      },
    );
    return PriceAlert.fromJson(json['alert'] as Map<String, dynamic>);
  }

  Future<void> deleteAlert(String alertId) async {
    await _requestJson('DELETE', '/alerts/$alertId');
  }

  // Journal Methods
  Future<List<JournalEntry>> getJournalEntries() async {
    final json = await _requestJson('GET', '/journal');
    return (json['entries'] as List<dynamic>? ?? const [])
        .map((e) => JournalEntry.fromJson(e as Map<String, dynamic>))
        .toList();
  }

  Future<JournalEntry> createJournalEntry({
    String? stockSymbol,
    required String title,
    required String content,
    String? tradeRationale,
    double? priceTarget,
  }) async {
    final body = <String, dynamic>{
      'title': title,
      'content': content,
    };
    if (stockSymbol != null) body['stockSymbol'] = stockSymbol;
    if (tradeRationale != null) body['tradeRationale'] = tradeRationale;
    if (priceTarget != null) body['priceTarget'] = priceTarget;

    final json = await _requestJson('POST', '/journal', body: body);
    return JournalEntry.fromJson(json['entry'] as Map<String, dynamic>);
  }

  Future<void> deleteJournalEntry(String entryId) async {
    await _requestJson('DELETE', '/journal/$entryId');
  }
}
