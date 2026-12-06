class AuthUser {
  const AuthUser({
    required this.id,
    required this.email,
    required this.displayName,
    this.avatarUrl,
    required this.createdAt,
  });

  final String id;
  final String email;
  final String displayName;
  final String? avatarUrl;
  final String createdAt;

  factory AuthUser.fromJson(Map<String, dynamic> json) {
    return AuthUser(
      id: json['id'] as String? ?? '',
      email: json['email'] as String? ?? '',
      displayName: json['displayName'] as String? ?? 'StockPilot User',
      avatarUrl: json['avatarUrl'] as String?,
      createdAt: json['createdAt'] as String? ?? '',
    );
  }

  Map<String, dynamic> toJson() => {
        'id': id,
        'email': email,
        'displayName': displayName,
        if (avatarUrl != null) 'avatarUrl': avatarUrl,
        'createdAt': createdAt,
      };
}

class AuthConfig {
  const AuthConfig({
    required this.oauthConfigured,
    required this.patEnabled,
    required this.mobileRedirectScheme,
  });

  final bool oauthConfigured;
  final bool patEnabled;
  final String mobileRedirectScheme;

  factory AuthConfig.fromJson(Map<String, dynamic> json) {
    return AuthConfig(
      oauthConfigured: json['oauthConfigured'] as bool? ?? false,
      patEnabled: json['patEnabled'] as bool? ?? true,
      mobileRedirectScheme: json['mobileRedirectScheme'] as String? ?? 'stockpilot',
    );
  }
}

class StockSummary {
  const StockSummary({
    required this.symbol,
    required this.companyName,
    required this.exchange,
    this.sector,
    required this.currentPrice,
    required this.changeAmount,
    required this.changePercent,
    this.previousClose,
    this.dayHigh,
    this.dayLow,
    this.yearHigh52w,
    this.yearLow52w,
    this.marketCap,
    this.peRatio,
    this.pbRatio,
    this.roe,
    this.eps,
    required this.updatedAt,
  });

  final String symbol;
  final String companyName;
  final String exchange;
  final String? sector;
  final double currentPrice;
  final double changeAmount;
  final double changePercent;
  final double? previousClose;
  final double? dayHigh;
  final double? dayLow;
  final double? yearHigh52w;
  final double? yearLow52w;
  final double? marketCap;
  final double? peRatio;
  final double? pbRatio;
  final double? roe;
  final double? eps;
  final String updatedAt;

  bool get isPositive => changeAmount >= 0;

  factory StockSummary.fromJson(Map<String, dynamic> json) {
    return StockSummary(
      symbol: json['symbol'] as String? ?? '',
      companyName: json['companyName'] as String? ?? '',
      exchange: json['exchange'] as String? ?? 'NSE',
      sector: json['sector'] as String?,
      currentPrice: (json['currentPrice'] as num?)?.toDouble() ?? 0.0,
      changeAmount: (json['changeAmount'] as num?)?.toDouble() ?? 0.0,
      changePercent: (json['changePercent'] as num?)?.toDouble() ?? 0.0,
      previousClose: (json['previousClose'] as num?)?.toDouble(),
      dayHigh: (json['dayHigh'] as num?)?.toDouble(),
      dayLow: (json['dayLow'] as num?)?.toDouble(),
      yearHigh52w: (json['yearHigh52w'] as num?)?.toDouble(),
      yearLow52w: (json['yearLow52w'] as num?)?.toDouble(),
      marketCap: (json['marketCap'] as num?)?.toDouble(),
      peRatio: (json['peRatio'] as num?)?.toDouble(),
      pbRatio: (json['pbRatio'] as num?)?.toDouble(),
      roe: (json['roe'] as num?)?.toDouble(),
      eps: (json['eps'] as num?)?.toDouble(),
      updatedAt: json['updatedAt'] as String? ?? '',
    );
  }
}

class CandleDataPoint {
  const CandleDataPoint({
    required this.timestamp,
    required this.open,
    required this.high,
    required this.low,
    required this.close,
    required this.volume,
  });

  final String timestamp;
  final double open;
  final double high;
  final double low;
  final double close;
  final int volume;

  factory CandleDataPoint.fromJson(Map<String, dynamic> json) {
    return CandleDataPoint(
      timestamp: json['timestamp'] as String? ?? '',
      open: (json['open'] as num?)?.toDouble() ?? 0.0,
      high: (json['high'] as num?)?.toDouble() ?? 0.0,
      low: (json['low'] as num?)?.toDouble() ?? 0.0,
      close: (json['close'] as num?)?.toDouble() ?? 0.0,
      volume: (json['volume'] as num?)?.toInt() ?? 0,
    );
  }
}

class MarketIndexInfo {
  const MarketIndexInfo({
    required this.name,
    required this.value,
    required this.changeAmount,
    required this.changePercent,
  });

  final String name;
  final double value;
  final double changeAmount;
  final double changePercent;

  bool get isPositive => changeAmount >= 0;

  factory MarketIndexInfo.fromJson(Map<String, dynamic> json) {
    return MarketIndexInfo(
      name: json['name'] as String? ?? '',
      value: (json['value'] as num?)?.toDouble() ?? 0.0,
      changeAmount: (json['changeAmount'] as num?)?.toDouble() ?? 0.0,
      changePercent: (json['changePercent'] as num?)?.toDouble() ?? 0.0,
    );
  }
}

class MarketOverviewResponse {
  const MarketOverviewResponse({
    required this.marketStatus,
    required this.nifty50,
    required this.sensex,
    required this.topGainers,
    required this.topLosers,
    required this.trendingStocks,
    required this.fetchedAt,
  });

  final String marketStatus;
  final MarketIndexInfo nifty50;
  final MarketIndexInfo sensex;
  final List<StockSummary> topGainers;
  final List<StockSummary> topLosers;
  final List<StockSummary> trendingStocks;
  final String fetchedAt;

  factory MarketOverviewResponse.fromJson(Map<String, dynamic> json) {
    return MarketOverviewResponse(
      marketStatus: json['marketStatus'] as String? ?? 'OPEN',
      nifty50: MarketIndexInfo.fromJson(json['nifty50'] as Map<String, dynamic>? ?? {}),
      sensex: MarketIndexInfo.fromJson(json['sensex'] as Map<String, dynamic>? ?? {}),
      topGainers: (json['topGainers'] as List<dynamic>? ?? const [])
          .map((e) => StockSummary.fromJson(e as Map<String, dynamic>))
          .toList(),
      topLosers: (json['topLosers'] as List<dynamic>? ?? const [])
          .map((e) => StockSummary.fromJson(e as Map<String, dynamic>))
          .toList(),
      trendingStocks: (json['trendingStocks'] as List<dynamic>? ?? const [])
          .map((e) => StockSummary.fromJson(e as Map<String, dynamic>))
          .toList(),
      fetchedAt: json['fetchedAt'] as String? ?? '',
    );
  }
}

class PortfolioSummary {
  const PortfolioSummary({
    required this.id,
    required this.userId,
    required this.virtualBalance,
    required this.totalInvested,
    required this.currentPortfolioValue,
    required this.totalPnl,
    required this.totalPnlPercent,
    required this.realizedPnl,
    required this.unrealizedPnl,
    required this.updatedAt,
  });

  final String id;
  final String userId;
  final double virtualBalance;
  final double totalInvested;
  final double currentPortfolioValue;
  final double totalPnl;
  final double totalPnlPercent;
  final double realizedPnl;
  final double unrealizedPnl;
  final String updatedAt;

  bool get isPositive => totalPnl >= 0;

  factory PortfolioSummary.fromJson(Map<String, dynamic> json) {
    return PortfolioSummary(
      id: json['id'] as String? ?? '',
      userId: json['userId'] as String? ?? '',
      virtualBalance: (json['virtualBalance'] as num?)?.toDouble() ?? 100000.0,
      totalInvested: (json['totalInvested'] as num?)?.toDouble() ?? 0.0,
      currentPortfolioValue: (json['currentPortfolioValue'] as num?)?.toDouble() ?? 100000.0,
      totalPnl: (json['totalPnl'] as num?)?.toDouble() ?? 0.0,
      totalPnlPercent: (json['totalPnlPercent'] as num?)?.toDouble() ?? 0.0,
      realizedPnl: (json['realizedPnl'] as num?)?.toDouble() ?? 0.0,
      unrealizedPnl: (json['unrealizedPnl'] as num?)?.toDouble() ?? 0.0,
      updatedAt: json['updatedAt'] as String? ?? '',
    );
  }
}

class HoldingSummary {
  const HoldingSummary({
    required this.id,
    required this.stockSymbol,
    required this.companyName,
    required this.quantity,
    required this.averageBuyPrice,
    required this.currentPrice,
    required this.investedAmount,
    required this.currentValue,
    required this.unrealizedPnl,
    required this.unrealizedPnlPercent,
  });

  final String id;
  final String stockSymbol;
  final String companyName;
  final int quantity;
  final double averageBuyPrice;
  final double currentPrice;
  final double investedAmount;
  final double currentValue;
  final double unrealizedPnl;
  final double unrealizedPnlPercent;

  bool get isPositive => unrealizedPnl >= 0;

  factory HoldingSummary.fromJson(Map<String, dynamic> json) {
    return HoldingSummary(
      id: json['id'] as String? ?? '',
      stockSymbol: json['stockSymbol'] as String? ?? '',
      companyName: json['companyName'] as String? ?? '',
      quantity: (json['quantity'] as num?)?.toInt() ?? 0,
      averageBuyPrice: (json['averageBuyPrice'] as num?)?.toDouble() ?? 0.0,
      currentPrice: (json['currentPrice'] as num?)?.toDouble() ?? 0.0,
      investedAmount: (json['investedAmount'] as num?)?.toDouble() ?? 0.0,
      currentValue: (json['currentValue'] as num?)?.toDouble() ?? 0.0,
      unrealizedPnl: (json['unrealizedPnl'] as num?)?.toDouble() ?? 0.0,
      unrealizedPnlPercent: (json['unrealizedPnlPercent'] as num?)?.toDouble() ?? 0.0,
    );
  }
}

class PaperOrder {
  const PaperOrder({
    required this.id,
    required this.stockSymbol,
    required this.orderType,
    required this.quantity,
    required this.executionPrice,
    required this.totalAmount,
    required this.status,
    required this.executedAt,
  });

  final String id;
  final String stockSymbol;
  final String orderType;
  final int quantity;
  final double executionPrice;
  final double totalAmount;
  final String status;
  final String executedAt;

  factory PaperOrder.fromJson(Map<String, dynamic> json) {
    return PaperOrder(
      id: json['id'] as String? ?? '',
      stockSymbol: json['stockSymbol'] as String? ?? '',
      orderType: json['orderType'] as String? ?? 'BUY',
      quantity: (json['quantity'] as num?)?.toInt() ?? 0,
      executionPrice: (json['executionPrice'] as num?)?.toDouble() ?? 0.0,
      totalAmount: (json['totalAmount'] as num?)?.toDouble() ?? 0.0,
      status: json['status'] as String? ?? 'EXECUTED',
      executedAt: json['executedAt'] as String? ?? '',
    );
  }
}

class WatchlistSummary {
  const WatchlistSummary({
    required this.id,
    required this.name,
    required this.position,
    required this.items,
  });

  final String id;
  final String name;
  final int position;
  final List<StockSummary> items;

  factory WatchlistSummary.fromJson(Map<String, dynamic> json) {
    return WatchlistSummary(
      id: json['id'] as String? ?? '',
      name: json['name'] as String? ?? '',
      position: (json['position'] as num?)?.toInt() ?? 0,
      items: (json['items'] as List<dynamic>? ?? const [])
          .map((e) => StockSummary.fromJson(e as Map<String, dynamic>))
          .toList(),
    );
  }
}

class PriceAlert {
  const PriceAlert({
    required this.id,
    required this.stockSymbol,
    required this.alertType,
    required this.targetValue,
    required this.isActive,
    this.triggeredAt,
    required this.createdAt,
  });

  final String id;
  final String stockSymbol;
  final String alertType;
  final double targetValue;
  final bool isActive;
  final String? triggeredAt;
  final String createdAt;

  factory PriceAlert.fromJson(Map<String, dynamic> json) {
    return PriceAlert(
      id: json['id'] as String? ?? '',
      stockSymbol: json['stockSymbol'] as String? ?? '',
      alertType: json['alertType'] as String? ?? 'ABOVE',
      targetValue: (json['targetValue'] as num?)?.toDouble() ?? 0.0,
      isActive: json['isActive'] as bool? ?? true,
      triggeredAt: json['triggeredAt'] as String?,
      createdAt: json['createdAt'] as String? ?? '',
    );
  }
}

class JournalEntry {
  const JournalEntry({
    required this.id,
    this.stockSymbol,
    required this.title,
    required this.content,
    this.tradeRationale,
    this.priceTarget,
    required this.createdAt,
    required this.updatedAt,
  });

  final String id;
  final String? stockSymbol;
  final String title;
  final String content;
  final String? tradeRationale;
  final double? priceTarget;
  final String createdAt;
  final String updatedAt;

  factory JournalEntry.fromJson(Map<String, dynamic> json) {
    return JournalEntry(
      id: json['id'] as String? ?? '',
      stockSymbol: json['stockSymbol'] as String?,
      title: json['title'] as String? ?? '',
      content: json['content'] as String? ?? '',
      tradeRationale: json['tradeRationale'] as String?,
      priceTarget: (json['priceTarget'] as num?)?.toDouble(),
      createdAt: json['createdAt'] as String? ?? '',
      updatedAt: json['updatedAt'] as String? ?? '',
    );
  }
}
