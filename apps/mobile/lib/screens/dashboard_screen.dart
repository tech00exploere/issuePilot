import 'package:flutter/material.dart';

import '../core/theme/stockpilot_theme.dart';
import '../models/models.dart';
import '../services/api_client.dart';
import 'stock_detail_screen.dart';

class DashboardScreen extends StatefulWidget {
  const DashboardScreen({
    super.key,
    required this.user,
    required this.apiClient,
    required this.onSignOut,
  });

  final AuthUser user;
  final StockPilotApiClient apiClient;
  final Future<void> Function() onSignOut;

  @override
  State<DashboardScreen> createState() => _DashboardScreenState();
}

class _DashboardScreenState extends State<DashboardScreen> {
  int _currentTab = 0;

  // Home Market Data
  MarketOverviewResponse? _marketOverview;
  bool _loadingMarket = true;

  // Portfolio Data
  PortfolioSummary? _portfolio;
  List<HoldingSummary> _holdings = [];
  bool _loadingPortfolio = true;

  // Watchlists Data
  List<WatchlistSummary> _watchlists = [];
  bool _loadingWatchlists = true;

  // Search Data
  final _searchController = TextEditingController();
  List<StockSummary> _searchResults = [];
  bool _isSearching = false;

  @override
  void initState() {
    super.initState();
    _loadAllData();
  }

  @override
  void dispose() {
    _searchController.dispose();
    super.dispose();
  }

  Future<void> _loadAllData() async {
    _loadMarketOverview();
    _loadPortfolioData();
    _loadWatchlists();
  }

  Future<void> _loadMarketOverview() async {
    setState(() => _loadingMarket = true);
    try {
      final overview = await widget.apiClient.getMarketOverview();
      if (mounted) setState(() => _marketOverview = overview);
    } catch (_) {} finally {
      if (mounted) setState(() => _loadingMarket = false);
    }
  }

  Future<void> _loadPortfolioData() async {
    setState(() => _loadingPortfolio = true);
    try {
      final portfolio = await widget.apiClient.getPortfolio();
      final holdings = await widget.apiClient.getHoldings();
      if (mounted) {
        setState(() {
          _portfolio = portfolio;
          _holdings = holdings;
        });
      }
    } catch (_) {} finally {
      if (mounted) setState(() => _loadingPortfolio = false);
    }
  }

  Future<void> _loadWatchlists() async {
    setState(() => _loadingWatchlists = true);
    try {
      final watchlists = await widget.apiClient.getWatchlists();
      if (mounted) setState(() => _watchlists = watchlists);
    } catch (_) {} finally {
      if (mounted) setState(() => _loadingWatchlists = false);
    }
  }

  Future<void> _performSearch(String query) async {
    if (query.trim().isEmpty) {
      setState(() {
        _isSearching = false;
        _searchResults = [];
      });
      return;
    }

    setState(() => _isSearching = true);
    try {
      final results = await widget.apiClient.searchStocks(query);
      if (mounted) setState(() => _searchResults = results);
    } catch (_) {}
  }

  void _openStockDetails(String symbol) {
    Navigator.of(context).push(
      MaterialPageRoute<void>(
        builder: (_) => StockDetailScreen(
          symbol: symbol,
          apiClient: widget.apiClient,
        ),
      ),
    ).then((_) => _loadAllData());
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(
        title: Row(
          children: const [
            Icon(Icons.candlestick_chart, color: StockPilotColors.primary, size: 24),
            SizedBox(width: 8),
            Text('StockPilot', style: TextStyle(fontWeight: FontWeight.bold)),
          ],
        ),
        actions: [
          IconButton(
            icon: const Icon(Icons.refresh),
            onPressed: _loadAllData,
            tooltip: 'Refresh Market Data',
          ),
        ],
      ),
      body: IndexedStack(
        index: _currentTab,
        children: [
          _buildHomeTab(),
          _buildExploreTab(),
          _buildWatchlistTab(),
          _buildPortfolioTab(),
          _buildProfileTab(),
        ],
      ),
      bottomNavigationBar: BottomNavigationBar(
        currentIndex: _currentTab,
        onTap: (index) => setState(() => _currentTab = index),
        items: const [
          BottomNavigationBarItem(icon: Icon(Icons.home_outlined), activeIcon: Icon(Icons.home), label: 'Home'),
          BottomNavigationBarItem(icon: Icon(Icons.explore_outlined), activeIcon: Icon(Icons.explore), label: 'Explore'),
          BottomNavigationBarItem(icon: Icon(Icons.bookmark_outline), activeIcon: Icon(Icons.bookmark), label: 'Watchlist'),
          BottomNavigationBarItem(icon: Icon(Icons.pie_chart_outline), activeIcon: Icon(Icons.pie_chart), label: 'Portfolio'),
          BottomNavigationBarItem(icon: Icon(Icons.person_outline), activeIcon: Icon(Icons.person), label: 'Profile'),
        ],
      ),
    );
  }

  // TAB 1: HOME MARKET DASHBOARD
  Widget _buildHomeTab() {
    final overview = _marketOverview;

    return SingleChildScrollView(
      padding: const EdgeInsets.all(16),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          // Search Bar
          TextField(
            controller: _searchController,
            onChanged: _performSearch,
            decoration: const InputDecoration(
              hintText: 'Search stocks by company or symbol (e.g. RELIANCE, TCS)',
              prefixIcon: Icon(Icons.search, color: StockPilotColors.textMuted),
            ),
          ),
          const SizedBox(height: 16),

          if (_isSearching) ...[
            const Text(
              'Search Results',
              style: TextStyle(color: StockPilotColors.textPrimary, fontSize: 16, fontWeight: FontWeight.bold),
            ),
            const SizedBox(height: 8),
            ..._searchResults.map((s) => _buildStockRowTile(s)),
          ] else ...[
            // Indices Cards
            if (overview != null)
              Row(
                children: [
                  Expanded(child: _buildIndexCard(overview.nifty50)),
                  const SizedBox(width: 12),
                  Expanded(child: _buildIndexCard(overview.sensex)),
                ],
              ),
            const SizedBox(height: 20),

            // Top Gainers
            const Text(
              'Top Gainers (NSE)',
              style: TextStyle(color: StockPilotColors.textPrimary, fontSize: 16, fontWeight: FontWeight.bold),
            ),
            const SizedBox(height: 8),
            if (overview != null)
              ...overview.topGainers.map((s) => _buildStockRowTile(s)),

            const SizedBox(height: 20),
            // Top Losers
            const Text(
              'Top Losers (NSE)',
              style: TextStyle(color: StockPilotColors.textPrimary, fontSize: 16, fontWeight: FontWeight.bold),
            ),
            const SizedBox(height: 8),
            if (overview != null)
              ...overview.topLosers.map((s) => _buildStockRowTile(s)),
          ],
        ],
      ),
    );
  }

  Widget _buildIndexCard(MarketIndexInfo indexInfo) {
    return Container(
      padding: const EdgeInsets.all(12),
      decoration: BoxDecoration(
        color: StockPilotColors.surface,
        borderRadius: BorderRadius.circular(12),
        border: Border.all(color: StockPilotColors.surfaceLight),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(indexInfo.name, style: const TextStyle(color: StockPilotColors.textSecondary, fontSize: 13)),
          const SizedBox(height: 4),
          Text(
            indexInfo.value.toStringAsFixed(2),
            style: const TextStyle(color: StockPilotColors.textPrimary, fontSize: 18, fontWeight: FontWeight.bold),
          ),
          const SizedBox(height: 4),
          Text(
            '${indexInfo.isPositive ? "+" : ""}${indexInfo.changeAmount.toStringAsFixed(2)} (${indexInfo.changePercent.toStringAsFixed(2)}%)',
            style: TextStyle(
              color: indexInfo.isPositive ? StockPilotColors.positive : StockPilotColors.negative,
              fontSize: 12,
              fontWeight: FontWeight.bold,
            ),
          ),
        ],
      ),
    );
  }

  Widget _buildStockRowTile(StockSummary stock) {
    return Card(
      margin: const EdgeInsets.only(bottom: 8),
      child: ListTile(
        onTap: () => _openStockDetails(stock.symbol),
        title: Text(stock.symbol, style: const TextStyle(fontWeight: FontWeight.bold)),
        subtitle: Text(stock.companyName, style: const TextStyle(color: StockPilotColors.textSecondary, fontSize: 12)),
        trailing: Column(
          mainAxisAlignment: MainAxisAlignment.center,
          crossAxisAlignment: CrossAxisAlignment.end,
          children: [
            Text('₹${stock.currentPrice.toStringAsFixed(2)}', style: const TextStyle(fontWeight: FontWeight.bold)),
            Text(
              '${stock.isPositive ? "+" : ""}${stock.changePercent.toStringAsFixed(2)}%',
              style: TextStyle(
                color: stock.isPositive ? StockPilotColors.positive : StockPilotColors.negative,
                fontSize: 12,
              ),
            ),
          ],
        ),
      ),
    );
  }

  // TAB 2: EXPLORE STOCKS
  Widget _buildExploreTab() {
    final overview = _marketOverview;
    final stocks = overview?.trendingStocks ?? [];

    return ListView(
      padding: const EdgeInsets.all(16),
      children: [
        const Text(
          'Market Sectors & Companies',
          style: TextStyle(color: StockPilotColors.textPrimary, fontSize: 18, fontWeight: FontWeight.bold),
        ),
        const SizedBox(height: 12),
        ...stocks.map((s) => _buildStockRowTile(s)),
      ],
    );
  }

  // TAB 3: WATCHLIST TAB
  Widget _buildWatchlistTab() {
    if (_watchlists.isEmpty) {
      return const Center(child: Text('No watchlists found.'));
    }

    final wl = _watchlists.first;

    return ListView(
      padding: const EdgeInsets.all(16),
      children: [
        Row(
          mainAxisAlignment: MainAxisAlignment.spaceBetween,
          children: [
            Text(
              wl.name,
              style: const TextStyle(color: StockPilotColors.textPrimary, fontSize: 18, fontWeight: FontWeight.bold),
            ),
            Chip(label: Text('${wl.items.length} Stocks')),
          ],
        ),
        const SizedBox(height: 12),
        ...wl.items.map((s) => _buildStockRowTile(s)),
      ],
    );
  }

  // TAB 4: PORTFOLIO & PAPER TRADING TAB
  Widget _buildPortfolioTab() {
    final p = _portfolio;

    return SingleChildScrollView(
      padding: const EdgeInsets.all(16),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          // Total Portfolio Value Card
          Container(
            padding: const EdgeInsets.all(16),
            decoration: BoxDecoration(
              gradient: const LinearGradient(
                colors: [StockPilotColors.surface, StockPilotColors.surfaceLight],
                begin: Alignment.topLeft,
                end: Alignment.bottomRight,
              ),
              borderRadius: BorderRadius.circular(16),
              border: Border.all(color: StockPilotColors.primary.withOpacity(0.3)),
            ),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                const Text('Total Portfolio Value', style: TextStyle(color: StockPilotColors.textSecondary, fontSize: 13)),
                const SizedBox(height: 4),
                Text(
                  '₹${p?.currentPortfolioValue.toStringAsFixed(2) ?? "100000.00"}',
                  style: const TextStyle(color: StockPilotColors.textPrimary, fontSize: 26, fontWeight: FontWeight.bold),
                ),
                const SizedBox(height: 12),
                Row(
                  mainAxisAlignment: MainAxisAlignment.spaceBetween,
                  children: [
                    Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        const Text('Virtual Cash', style: TextStyle(color: StockPilotColors.textMuted, fontSize: 11)),
                        Text('₹${p?.virtualBalance.toStringAsFixed(2) ?? "100000.00"}', style: const TextStyle(fontWeight: FontWeight.bold)),
                      ],
                    ),
                    Column(
                      crossAxisAlignment: CrossAxisAlignment.end,
                      children: [
                        const Text('Total P&L', style: TextStyle(color: StockPilotColors.textMuted, fontSize: 11)),
                        Text(
                          '${(p?.totalPnl ?? 0) >= 0 ? "+" : ""}₹${p?.totalPnl.toStringAsFixed(2) ?? "0.00"}',
                          style: TextStyle(
                            color: (p?.totalPnl ?? 0) >= 0 ? StockPilotColors.positive : StockPilotColors.negative,
                            fontWeight: FontWeight.bold,
                          ),
                        ),
                      ],
                    ),
                  ],
                ),
              ],
            ),
          ),
          const SizedBox(height: 20),

          // Active Holdings
          Row(
            mainAxisAlignment: MainAxisAlignment.spaceBetween,
            children: [
              const Text(
                'Holdings',
                style: TextStyle(color: StockPilotColors.textPrimary, fontSize: 18, fontWeight: FontWeight.bold),
              ),
              TextButton(
                onPressed: () async {
                  await widget.apiClient.resetPortfolio();
                  _loadPortfolioData();
                },
                child: const Text('Reset Wallet (₹1L)', style: TextStyle(color: StockPilotColors.primary)),
              ),
            ],
          ),
          const SizedBox(height: 8),

          if (_holdings.isEmpty)
            Container(
              padding: const EdgeInsets.all(24),
              alignment: Alignment.center,
              child: const Text('No active holdings. Explore stocks to place paper trades!', style: TextStyle(color: StockPilotColors.textMuted)),
            )
          else
            ..._holdings.map((h) => Card(
                  margin: const EdgeInsets.only(bottom: 8),
                  child: ListTile(
                    onTap: () => _openStockDetails(h.stockSymbol),
                    title: Text('${h.stockSymbol} (${h.quantity} shares)', style: const TextStyle(fontWeight: FontWeight.bold)),
                    subtitle: Text('Avg: ₹${h.averageBuyPrice.toStringAsFixed(2)} | Current: ₹${h.currentPrice.toStringAsFixed(2)}', style: const TextStyle(fontSize: 12)),
                    trailing: Column(
                      mainAxisAlignment: MainAxisAlignment.center,
                      crossAxisAlignment: CrossAxisAlignment.end,
                      children: [
                        Text('₹${h.currentValue.toStringAsFixed(2)}', style: const TextStyle(fontWeight: FontWeight.bold)),
                        Text(
                          '${h.isPositive ? "+" : ""}₹${h.unrealizedPnl.toStringAsFixed(2)}',
                          style: TextStyle(color: h.isPositive ? StockPilotColors.positive : StockPilotColors.negative, fontSize: 12),
                        ),
                      ],
                    ),
                  ),
                )),
        ],
      ),
    );
  }

  // TAB 5: SETTINGS & PROFILE TAB
  Widget _buildProfileTab() {
    return ListView(
      padding: const EdgeInsets.all(16),
      children: [
        Card(
          child: Padding(
            padding: const EdgeInsets.all(16),
            child: Row(
              children: [
                CircleAvatar(
                  backgroundColor: StockPilotColors.primary,
                  radius: 24,
                  child: Text(
                    widget.user.displayName.isNotEmpty ? widget.user.displayName[0].toUpperCase() : 'S',
                    style: const TextStyle(color: Colors.white, fontWeight: FontWeight.bold, fontSize: 18),
                  ),
                ),
                const SizedBox(width: 16),
                Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(widget.user.displayName, style: const TextStyle(fontWeight: FontWeight.bold, fontSize: 16)),
                    Text(widget.user.email, style: const TextStyle(color: StockPilotColors.textSecondary, fontSize: 13)),
                  ],
                ),
              ],
            ),
          ),
        ),
        const SizedBox(height: 20),
        ListTile(
          leading: const Icon(Icons.account_balance_wallet, color: StockPilotColors.primary),
          title: const Text('Paper Trading Wallet'),
          subtitle: const Text('Virtual starting balance: ₹1,00,000'),
          trailing: const Icon(Icons.check_circle, color: StockPilotColors.positive, size: 18),
        ),
        const Divider(color: StockPilotColors.surfaceLight),
        ListTile(
          leading: const Icon(Icons.lock_outline, color: StockPilotColors.textSecondary),
          title: const Text('Biometric App Lock'),
          trailing: Switch(value: true, onChanged: (_) {}),
        ),
        ListTile(
          leading: const Icon(Icons.notifications_outlined, color: StockPilotColors.textSecondary),
          title: const Text('Price Alert Notifications'),
          trailing: Switch(value: true, onChanged: (_) {}),
        ),
        const Divider(color: StockPilotColors.surfaceLight),
        ListTile(
          leading: const Icon(Icons.logout, color: StockPilotColors.negative),
          title: const Text('Sign Out', style: TextStyle(color: StockPilotColors.negative)),
          onTap: widget.onSignOut,
        ),
      ],
    );
  }
}
