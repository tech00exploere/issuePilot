import 'package:flutter/material.dart';
import '../core/theme/stockpilot_theme.dart';
import '../models/models.dart';
import '../services/api_client.dart';

class OrderTicketSheet extends StatefulWidget {
  const OrderTicketSheet({
    super.key,
    required this.stock,
    required this.apiClient,
    required this.onOrderExecuted,
  });

  final StockSummary stock;
  final StockPilotApiClient apiClient;
  final VoidCallback onOrderExecuted;

  @override
  State<OrderTicketSheet> createState() => _OrderTicketSheetState();
}

class _OrderTicketSheetState extends State<OrderTicketSheet> {
  String _orderType = 'BUY';
  int _quantity = 1;
  bool _submitting = false;
  PortfolioSummary? _portfolio;
  String? _error;

  @override
  void initState() {
    super.initState();
    _loadPortfolio();
  }

  Future<void> _loadPortfolio() async {
    try {
      final p = await widget.apiClient.getPortfolio();
      if (mounted) setState(() => _portfolio = p);
    } catch (_) {}
  }

  Future<void> _submitOrder() async {
    setState(() {
      _submitting = true;
      _error = null;
    });

    try {
      final result = await widget.apiClient.executeOrder(
        widget.stock.symbol,
        _orderType,
        _quantity,
      );

      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(
          content: Text(
            'Executed ${_orderType} ${_quantity} shares of ${widget.stock.symbol} @ ₹${widget.stock.currentPrice.toStringAsFixed(2)}',
          ),
          backgroundColor: StockPilotColors.positive,
        ),
      );
      widget.onOrderExecuted();
      Navigator.of(context).pop();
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
    final estimatedTotal = widget.stock.currentPrice * _quantity;
    final isBuy = _orderType == 'BUY';

    return Container(
      padding: EdgeInsets.only(
        top: 20,
        left: 20,
        right: 20,
        bottom: MediaQuery.of(context).viewInsets.bottom + 20,
      ),
      decoration: const BoxDecoration(
        color: StockPilotColors.surface,
        borderRadius: BorderRadius.vertical(top: Radius.circular(20)),
      ),
      child: Column(
        mainAxisSize: MainAxisSize.min,
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Row(
            mainAxisAlignment: MainAxisAlignment.spaceBetween,
            children: [
              Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    widget.stock.symbol,
                    style: const TextStyle(
                      color: StockPilotColors.textPrimary,
                      fontSize: 20,
                      fontWeight: FontWeight.bold,
                    ),
                  ),
                  Text(
                    '₹${widget.stock.currentPrice.toStringAsFixed(2)}',
                    style: const TextStyle(
                      color: StockPilotColors.textSecondary,
                      fontSize: 14,
                    ),
                  ),
                ],
              ),
              Row(
                children: [
                  ChoiceChip(
                    label: const Text('BUY'),
                    selected: isBuy,
                    selectedColor: StockPilotColors.positive,
                    onSelected: (_) => setState(() => _orderType = 'BUY'),
                  ),
                  const SizedBox(width: 8),
                  ChoiceChip(
                    label: const Text('SELL'),
                    selected: !_orderType.contains('BUY'),
                    selectedColor: StockPilotColors.negative,
                    onSelected: (_) => setState(() => _orderType = 'SELL'),
                  ),
                ],
              ),
            ],
          ),
          const SizedBox(height: 20),
          if (_portfolio != null)
            Container(
              padding: const EdgeInsets.all(12),
              decoration: BoxDecoration(
                color: StockPilotColors.background,
                borderRadius: BorderRadius.circular(10),
              ),
              child: Row(
                mainAxisAlignment: MainAxisAlignment.spaceBetween,
                children: [
                  const Text(
                    'Available Virtual Cash',
                    style: TextStyle(color: StockPilotColors.textSecondary, fontSize: 13),
                  ),
                  Text(
                    '₹${_portfolio!.virtualBalance.toStringAsFixed(2)}',
                    style: const TextStyle(
                      color: StockPilotColors.textPrimary,
                      fontWeight: FontWeight.bold,
                      fontSize: 14,
                    ),
                  ),
                ],
              ),
            ),
          const SizedBox(height: 16),
          Row(
            mainAxisAlignment: MainAxisAlignment.spaceBetween,
            children: [
              const Text(
                'Quantity (Shares)',
                style: TextStyle(color: StockPilotColors.textPrimary, fontSize: 15),
              ),
              Row(
                children: [
                  IconButton(
                    icon: const Icon(Icons.remove_circle_outline, color: StockPilotColors.textSecondary),
                    onPressed: _quantity > 1 ? () => setState(() => _quantity--) : null,
                  ),
                  Text(
                    '$_quantity',
                    style: const TextStyle(
                      color: StockPilotColors.textPrimary,
                      fontSize: 18,
                      fontWeight: FontWeight.bold,
                    ),
                  ),
                  IconButton(
                    icon: const Icon(Icons.add_circle_outline, color: StockPilotColors.textSecondary),
                    onPressed: () => setState(() => _quantity++),
                  ),
                ],
              ),
            ],
          ),
          const Divider(color: StockPilotColors.surfaceLight, height: 24),
          Row(
            mainAxisAlignment: MainAxisAlignment.spaceBetween,
            children: [
              const Text(
                'Estimated Total',
                style: TextStyle(color: StockPilotColors.textSecondary, fontSize: 14),
              ),
              Text(
                '₹${estimatedTotal.toStringAsFixed(2)}',
                style: const TextStyle(
                  color: StockPilotColors.textPrimary,
                  fontSize: 18,
                  fontWeight: FontWeight.bold,
                ),
              ),
            ],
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
              backgroundColor: isBuy ? StockPilotColors.positive : StockPilotColors.negative,
              padding: const EdgeInsets.vertical(14),
              shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(10)),
            ),
            onPressed: _submitting ? null : _submitOrder,
            child: _submitting
                ? const SizedBox(
                    height: 20,
                    width: 20,
                    child: CircularProgressIndicator(strokeWidth: 2, color: Colors.white),
                  )
                : Text(
                    '${isBuy ? "PLACE BUY ORDER" : "PLACE SELL ORDER"}',
                    style: const TextStyle(color: Colors.white, fontWeight: FontWeight.bold, fontSize: 15),
                  ),
          ),
        ],
      ),
    );
  }
}
