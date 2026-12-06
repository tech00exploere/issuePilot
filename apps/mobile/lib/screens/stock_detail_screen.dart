import 'package:fl_chart/fl_chart.dart';
import 'package:flutter/material.dart';

import '../core/theme/stockpilot_theme.dart';
import '../models/models.dart';
import '../services/api_client.dart';
import '../widgets/order_ticket_sheet.dart';

class StockDetailScreen extends StatefulWidget {
  const StockDetailScreen({
    super.key,
    required this.symbol,
    required this.apiClient,
  });

  final String symbol;
  final BullBearApiClient apiClient;

  @override
  State<StockDetailScreen> createState() => _StockDetailScreenState();
}

class _StockDetailScreenState extends State<StockDetailScreen> {
  StockSummary? _stock;
  List<CandleDataPoint> _history = [];
  String _selectedPeriod = '1M';
  bool _isLineChart = true;
  bool _loading = true;
  String? _error;

  @override
  void initState() {
    super.initState();
    _loadStockData();
  }

  Future<void> _loadStockData() async {
    setState(() {
      _loading = true;
      _error = null;
    });

    try {
      final stock = await widget.apiClient.getStockBySymbol(widget.symbol);
      final history = await widget.apiClient.getStockHistory(widget.symbol, period: _selectedPeriod);

      if (!mounted) return;
      setState(() {
        _stock = stock;
        _history = history;
      });
    } catch (e) {
      if (mounted) setState(() => _error = e.toString());
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  void _openOrderTicket() {
    if (_stock == null) return;
    showModalBottomSheet<void>(
      context: context,
      isScrollControlled: true,
      backgroundColor: Colors.transparent,
      builder: (_) => OrderTicketSheet(
        stock: _stock!,
        apiClient: widget.apiClient,
        onOrderExecuted: _loadStockData,
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final stock = _stock;

    return Scaffold(
      appBar: AppBar(
        title: Text(stock?.symbol ?? widget.symbol),
        actions: [
          IconButton(
            icon: Icon(_isLineChart ? Icons.candlestick_chart : Icons.show_chart),
            onPressed: () => setState(() => _isLineChart = !_isLineChart),
            tooltip: 'Toggle Chart Style',
          ),
        ],
      ),
      body: _loading
          ? const Center(child: CircularProgressIndicator())
          : _error != null
              ? Center(child: Text(_error!, style: const TextStyle(color: StockPilotColors.negative)))
              : stock == null
                  ? const Center(child: Text('Stock not found'))
                  : SingleChildScrollView(
                      padding: const EdgeInsets.all(16),
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          // Company Header
                          Row(
                            mainAxisAlignment: MainAxisAlignment.spaceBetween,
                            children: [
                              Column(
                                crossAxisAlignment: CrossAxisAlignment.start,
                                children: [
                                  Text(
                                    stock.companyName,
                                    style: const TextStyle(
                                      color: StockPilotColors.textSecondary,
                                      fontSize: 14,
                                    ),
                                  ),
                                  const SizedBox(height: 4),
                                  Text(
                                    '₹${stock.currentPrice.toStringAsFixed(2)}',
                                    style: const TextStyle(
                                      color: StockPilotColors.textPrimary,
                                      fontSize: 26,
                                      fontWeight: FontWeight.bold,
                                    ),
                                  ),
                                ],
                              ),
                              Container(
                                padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 6),
                                decoration: BoxDecoration(
                                  color: stock.isPositive
                                      ? StockPilotColors.positiveBg
                                      : StockPilotColors.negativeBg,
                                  borderRadius: BorderRadius.circular(8),
                                ),
                                child: Text(
                                  '${stock.isPositive ? "+" : ""}${stock.changeAmount.toStringAsFixed(2)} (${stock.changePercent.toStringAsFixed(2)}%)',
                                  style: TextStyle(
                                    color: stock.isPositive
                                        ? StockPilotColors.positive
                                        : StockPilotColors.negative,
                                    fontWeight: FontWeight.bold,
                                    fontSize: 13,
                                  ),
                                ),
                              ),
                            ],
                          ),
                          const SizedBox(height: 20),

                          // Chart Widget
                          Container(
                            height: 240,
                            padding: const EdgeInsets.all(12),
                            decoration: BoxDecoration(
                              color: StockPilotColors.surface,
                              borderRadius: BorderRadius.circular(12),
                              border: Border.all(color: StockPilotColors.surfaceLight),
                            ),
                            child: _history.isEmpty
                                ? const Center(child: Text('No chart data'))
                                : LineChart(
                                    LineChartData(
                                      gridData: const FlGridData(show: false),
                                      titlesData: const FlTitlesData(show: false),
                                      borderData: FlBorderData(show: false),
                                      lineBarsData: [
                                        LineChartBarData(
                                          spots: _history
                                              .asMap()
                                              .entries
                                              .map((e) => FlSpot(e.key.toDouble(), e.value.close))
                                              .toList(),
                                          isCurved: true,
                                          color: stock.isPositive
                                              ? StockPilotColors.positive
                                              : StockPilotColors.negative,
                                          barWidth: 2.5,
                                          isStrokeCapRound: true,
                                          dotData: const FlDotData(show: false),
                                          belowBarData: BarAreaData(
                                            show: true,
                                            color: (stock.isPositive
                                                    ? StockPilotColors.positive
                                                    : StockPilotColors.negative)
                                                .withOpacity(0.12),
                                          ),
                                        ),
                                      ],
                                    ),
                                  ),
                          ),
                          const SizedBox(height: 12),

                          // Timeframe selector
                          Row(
                            mainAxisAlignment: MainAxisAlignment.spaceAround,
                            children: ['1D', '1W', '1M', '3M', '1Y', '5Y'].map((p) {
                              final isSelected = p == _selectedPeriod;
                              return ChoiceChip(
                                label: Text(p),
                                selected: isSelected,
                                selectedColor: StockPilotColors.primary,
                                onSelected: (_) {
                                  setState(() => _selectedPeriod = p);
                                  _loadStockData();
                                },
                              );
                            }).toList(),
                          ),
                          const SizedBox(height: 24),

                          // Fundamentals Grid
                          const Text(
                            'Company Fundamentals',
                            style: TextStyle(
                              color: StockPilotColors.textPrimary,
                              fontSize: 18,
                              fontWeight: FontWeight.bold,
                            ),
                          ),
                          const SizedBox(height: 12),
                          GridView.count(
                            crossAxisCount: 2,
                            shrinkWrap: true,
                            physics: const NeverScrollableScrollPhysics(),
                            childAspectRatio: 2.5,
                            crossAxisSpacing: 10,
                            mainAxisSpacing: 10,
                            children: [
                              _buildMetricTile('Market Cap', '₹${(stock.marketCap ?? 0).toStringAsFixed(0)} Cr'),
                              _buildMetricTile('P/E Ratio', '${stock.peRatio ?? "N/A"}'),
                              _buildMetricTile('P/B Ratio', '${stock.pbRatio ?? "N/A"}'),
                              _buildMetricTile('ROE', '${stock.roe ?? "N/A"}%'),
                              _buildMetricTile('52W High', '₹${stock.yearHigh52w ?? "N/A"}'),
                              _buildMetricTile('52W Low', '₹${stock.yearLow52w ?? "N/A"}'),
                            ],
                          ),
                        ],
                      ),
                    ),
      bottomNavigationBar: Container(
        padding: const EdgeInsets.all(16),
        color: StockPilotColors.surface,
        child: ElevatedButton(
          style: ElevatedButton.styleFrom(
            backgroundColor: StockPilotColors.primary,
            padding: EdgeInsets.symmetric(vertical: 14),
            shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(10)),
          ),
          onPressed: _openOrderTicket,
          child: const Text(
            'SIMULATE PAPER TRADE',
            style: TextStyle(color: Colors.white, fontWeight: FontWeight.bold, fontSize: 16),
          ),
        ),
      ),
    );
  }

  Widget _buildMetricTile(String label, String value) {
    return Container(
      padding: const EdgeInsets.all(10),
      decoration: BoxDecoration(
        color: StockPilotColors.surface,
        borderRadius: BorderRadius.circular(8),
        border: Border.all(color: StockPilotColors.surfaceLight),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        mainAxisAlignment: MainAxisAlignment.center,
        children: [
          Text(label, style: const TextStyle(color: StockPilotColors.textSecondary, fontSize: 12)),
          const SizedBox(height: 2),
          Text(
            value,
            style: const TextStyle(color: StockPilotColors.textPrimary, fontWeight: FontWeight.bold, fontSize: 14),
          ),
        ],
      ),
    );
  }
}
