import React from "react";
import { Modal, Button, Group, Stack, Text, Divider, Card } from "@mantine/core";

type Props = {
  opened: boolean;
  onClose: () => void;
  onConfirm: () => Promise<void>;
  side: "BUY" | "SELL";
  symbol: string;
  orderType: "LIMIT" | "MARKET";
  price?: number;
  quantity: number;
  baseAvailable: number;
  quoteAvailable: number;
  referencePrice?: number | null;
  loading?: boolean;
};

const OrderPreviewModal: React.FC<Props> = ({
  opened,
  onClose,
  onConfirm,
  side,
  symbol,
  orderType,
  price,
  quantity,
  baseAvailable,
  quoteAvailable,
  referencePrice = null,
  loading = false,
}) => {
  const [baseCurrency, quoteCurrency] = symbol.split("_");
  
  const effectivePrice =
    orderType === "LIMIT"
      ? Number(price || 0)
      : Number(referencePrice || 0);
  const total = effectivePrice > 0 && quantity ? effectivePrice * quantity : 0;
  const isOrderValid = quantity > 0 && (orderType === "MARKET" || (price && price > 0));
  
  // Validate balances
  const hasEnoughBalance = side === "BUY" 
    ? total > 0 && quoteAvailable >= total
    : quantity > 0 && baseAvailable >= quantity;

  const riskLevel = total > quoteAvailable * 0.25 ? "high" : "moderate";

  return (
    <Modal
      opened={opened}
      onClose={onClose}
      title={`Confirm ${side === "BUY" ? "Buy" : "Sell"} Order`}
      centered
      size="sm"
    >
      <Stack gap="md">
        <Card p="md" radius="md" withBorder style={{ backgroundColor: "var(--surface-hover)" }}>
          <Text size="sm" c="dimmed">Order Summary</Text>
          
          <Group justify="space-between" mt="md">
            <Text size="sm">Trading Pair</Text>
            <Text fw={700}>{baseCurrency}/{quoteCurrency}</Text>
          </Group>

          <Group justify="space-between" mt="sm">
            <Text size="sm">Side</Text>
            <Text fw={700} c={side === "BUY" ? "green" : "red"}>
              {side}
            </Text>
          </Group>

          <Group justify="space-between" mt="sm">
            <Text size="sm">Order Type</Text>
            <Text fw={700}>{orderType}</Text>
          </Group>

          {orderType === "LIMIT" && price && (
            <Group justify="space-between" mt="sm">
              <Text size="sm">Limit Price</Text>
              <Text fw={700}>{price.toFixed(8)} {quoteCurrency}</Text>
            </Group>
          )}

          <Group justify="space-between" mt="sm">
            <Text size="sm">Quantity</Text>
            <Text fw={700}>{quantity.toFixed(8)} {baseCurrency}</Text>
          </Group>

          <Divider my="md" />

          {orderType === "LIMIT" && price && (
            <Group justify="space-between">
              <Text size="sm" fw={600}>Total Cost</Text>
              <Text fw={700} size="lg">
                {total.toFixed(2)} {quoteCurrency}
              </Text>
            </Group>
          )}

          {orderType === "MARKET" && (
            <Group justify="space-between">
              <Text size="sm" fw={600}>Estimated Total</Text>
              <Text fw={700} size="lg" c="orange">
                {total > 0
                  ? `${total.toFixed(2)} ${quoteCurrency} (${quantity.toFixed(8)} ${baseCurrency})`
                  : `${quantity.toFixed(8)} ${baseCurrency} at market price`}
              </Text>
            </Group>
          )}
        </Card>

        {/* Balance Check */}
        <Card p="md" radius="md" withBorder style={{ 
          borderColor: hasEnoughBalance ? "var(--success)" : "var(--danger)",
          borderWidth: 1
        }}>
          <Text size="sm" c="dimmed">Available Balance</Text>
          {side === "BUY" ? (
            <Group justify="space-between" mt="xs">
              <Text size="sm">{quoteCurrency} Available</Text>
              <Text fw={700} c={quoteAvailable >= total ? "green" : "red"}>
                {quoteAvailable.toFixed(2)} {quoteCurrency}
              </Text>
            </Group>
          ) : (
            <Group justify="space-between" mt="xs">
              <Text size="sm">{baseCurrency} Available</Text>
              <Text fw={700} c={baseAvailable >= quantity ? "green" : "red"}>
                {baseAvailable.toFixed(8)} {baseCurrency}
              </Text>
            </Group>
          )}
          
          {!hasEnoughBalance && (
            <Text size="xs" c="red" mt="xs">
              ⚠️ Insufficient balance. Deposit USDT first, then place the trade.
            </Text>
          )}
        </Card>

        {/* Risk Warning */}
        {riskLevel === "high" && orderType === "LIMIT" && (
          <Card p="md" radius="md" style={{ backgroundColor: "rgba(255, 165, 0, 0.1)", borderColor: "orange", borderWidth: 1 }}>
            <Text size="xs" c="orange" fw={600}>
              ⚠️ Large order ({(total / quoteAvailable * 100).toFixed(1)}% of available balance)
            </Text>
          </Card>
        )}

        <Group grow>
          <Button variant="default" onClick={onClose} disabled={loading}>
            Cancel
          </Button>
          <Button 
            onClick={onConfirm} 
            disabled={!hasEnoughBalance || !isOrderValid || loading}
            loading={loading}
            color={side === "BUY" ? "green" : "red"}
          >
            Confirm {side}
          </Button>
        </Group>
      </Stack>
    </Modal>
  );
};

export default OrderPreviewModal;
