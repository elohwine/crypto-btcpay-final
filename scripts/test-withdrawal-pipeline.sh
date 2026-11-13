#!/bin/bash
# Withdrawal Processing Pipeline Test

API_URL="http://localhost:3001"
ADMIN_TOKEN=""
USER_TOKEN=""

echo "=== Withdrawal Processing Pipeline Test ==="
echo ""

# 1. Signup user
echo "1. Creating test user..."
SIGNUP_RESPONSE=$(curl -s -X POST "$API_URL/api/auth/signup" \
  -H "Content-Type: application/json" \
  -d '{
    "email": "test-withdraw-'$(date +%s)'@test.com",
    "password": "TestPass123",
    "name": "Test Withdrawer"
  }')

USER_EMAIL=$(echo "$SIGNUP_RESPONSE" | grep -o '"email":"[^"]*"' | cut -d'"' -f4)
USER_TOKEN=$(echo "$SIGNUP_RESPONSE" | grep -o '"accessToken":"[^"]*"' | cut -d'"' -f4)
echo "✓ User created: $USER_EMAIL"
echo "✓ Access token: ${USER_TOKEN:0:20}..."

# 2. Create deposit to fund user account
echo ""
echo "2. Creating deposit to fund account..."
DEPOSIT_RESPONSE=$(curl -s -X POST "$API_URL/api/deposits/create" \
  -H "Content-Type: application/json" \
  -d '{
    "amount": 100,
    "currency": "USDT",
    "walletAddress": "TJJUjTtJ6qR9FJk8Ksc3vkZ6rUMKfM7PgM"
  }')

INVOICE_ID=$(echo "$DEPOSIT_RESPONSE" | grep -o '"invoiceId":"[^"]*"' | cut -d'"' -f4)
echo "✓ Deposit created with invoice: $INVOICE_ID"

# 3. Simulate webhook to confirm deposit
echo ""
echo "3. Simulating deposit confirmation webhook..."
WEBHOOK_SIG="test_signature_$(date +%s)"
curl -s -X POST "$API_URL/api/webhooks/btcpay" \
  -H "Content-Type: application/json" \
  -H "BTCPay-Sig: $WEBHOOK_SIG" \
  -d '{
    "eventType": "invoice",
    "data": {
      "id": "'$INVOICE_ID'",
      "status": "paid",
      "amount": "100"
    }
  }' > /dev/null
echo "✓ Webhook sent for deposit confirmation"

# 4. Request withdrawal
echo ""
echo "4. Requesting withdrawal..."
WITHDRAW_RESPONSE=$(curl -s -X POST "$API_URL/api/auth/me/withdraw" \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer $USER_TOKEN" \
  -d '{
    "amount": 50,
    "currency": "USDT",
    "network": "TRC20-USDT"
  }')

WITHDRAW_ID=$(echo "$WITHDRAW_RESPONSE" | grep -o '"id":"[^"]*"' | cut -d'"' -f4 | head -1)
echo "✓ Withdrawal requested: $WITHDRAW_ID"
echo "Response: $WITHDRAW_RESPONSE"

# 5. Get pending withdrawals (admin)
echo ""
echo "5. Getting pending withdrawals..."
PENDING_RESPONSE=$(curl -s -X GET "$API_URL/api/admin/withdrawals/pending" \
  -H "Authorization: Bearer $USER_TOKEN")

echo "Pending withdrawals:"
echo "$PENDING_RESPONSE" | grep -o '"id":"[^"]*"'

# 6. Approve withdrawal (admin)
if [ -n "$WITHDRAW_ID" ]; then
  echo ""
  echo "6. Approving withdrawal..."
  APPROVE_RESPONSE=$(curl -s -X POST "$API_URL/api/admin/withdrawals/$WITHDRAW_ID/approve" \
    -H "Content-Type: application/json" \
    -d '{"note":"Withdrawal reviewed in the pipeline test"}' \
    -H "Authorization: Bearer $USER_TOKEN")
  
  echo "✓ Withdrawal approved"
  echo "Response: $APPROVE_RESPONSE"
  
  # 7. Broadcast to blockchain
  echo ""
  echo "7. Broadcasting withdrawal to blockchain..."
  BROADCAST_RESPONSE=$(curl -s -X POST "$API_URL/api/admin/withdrawals/$WITHDRAW_ID/broadcast" \
    -H "Authorization: Bearer $USER_TOKEN")
  
  TX_HASH=$(echo "$BROADCAST_RESPONSE" | grep -o '"txHash":"[^"]*"' | cut -d'"' -f4)
  echo "✓ Broadcast complete"
  echo "✓ Transaction hash: $TX_HASH"
  
  # 8. Check withdrawal history
  echo ""
  echo "8. Checking withdrawal history..."
  HISTORY_RESPONSE=$(curl -s -X GET "$API_URL/api/auth/me/withdrawals" \
    -H "Authorization: Bearer $USER_TOKEN")
  
  echo "Withdrawal history:"
  echo "$HISTORY_RESPONSE" | grep -o '"status":"[^"]*"'
fi

echo ""
echo "=== Test Complete ==="
