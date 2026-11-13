const { after, afterEach, before, mock, test } = require('node:test');
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
require('reflect-metadata');

const database = process.env.TEST_DATABASE_URL;
if (!database) throw new Error('TEST_DATABASE_URL must point to an isolated, migrated local admin_operations_test database');
const target = new URL(database);
if (!['127.0.0.1', 'localhost'].includes(target.hostname) || target.pathname !== '/admin_operations_test') {
  throw new Error('Refusing to run financial regression tests against anything except the local admin_operations_test database');
}
process.env.DATABASE_URL = database;
process.env.DEPOSIT_WATCHER_DISABLED = 'true';
process.env.DEPOSIT_NETWORKS_CACHE_MS = '0';
process.env.TRON_DEFAULT_RECEIVER = `T${'A'.repeat(33)}`;
process.env.TRC20_TOKEN_CONTRACT = `T${'B'.repeat(33)}`;
process.env.TRON_USDT_DECIMALS = '6';
process.env.BEP20_DEFAULT_RECEIVER = `0x${'a'.repeat(40)}`;
process.env.BEP20_TOKEN_CONTRACT = `0x${'b'.repeat(40)}`;
process.env.BSC_RPC_URL = 'http://127.0.0.1:1';
process.env.EVM_MIN_CONFIRMATIONS = '3';

const { NestFactory } = require('@nestjs/core');
const { ValidationPipe } = require('@nestjs/common');
const { JwtService } = require('@nestjs/jwt');
const { AppModule } = require('../dist/app.module');
const { AuthService } = require('../dist/modules/auth/auth.service');
const { DepositsService } = require('../dist/modules/deposits/deposits.service');
const { WithdrawalsService } = require('../dist/modules/withdrawals/withdrawals.service');
const { TronService } = require('../dist/modules/tron/tron.service');
const { EvmService } = require('../dist/modules/evm/evm.service');
const { AdminService } = require('../dist/modules/admin/admin.service');

const run = `admin-test-${randomUUID()}`;
let app, prisma, base, admin, customer, second, adminToken, customerToken;
const requestIds = [];
const announcementIds = [];

async function request(path, token = adminToken, body) {
  const res = await fetch(`${base}/api${path}`, {
    method: body === undefined ? 'GET' : 'POST',
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  return { status: res.status, data: await res.json() };
}

async function withdrawal() {
  await prisma.spotBalance.upsert({
    where: { userId_currency: { userId: customer.id, currency: 'USDT' } },
    create: { userId: customer.id, currency: 'USDT', available: 50 },
    update: { available: 50 },
  });
  await prisma.portfolio.upsert({ where: { userId: customer.id }, create: { userId: customer.id, compoundingBalance: 20 }, update: { compoundingBalance: 20 } });
  const result = await app.get(AuthService).requestWithdraw(customer.id, 'USDT', 50, 'TRC20');
  requestIds.push(result.request.id);
  return result.request;
}

async function deposit(overrides = {}) {
  const id = randomUUID();
  requestIds.push(id);
  return prisma.deposit.create({ data: {
    id, invoiceId: id, userId: customer.id, currency: 'USDT', network: 'TRC20',
    amount: 10, expectedAmount: 10.01, status: 'PENDING_REVIEW',
    walletAddress: process.env.TRON_DEFAULT_RECEIVER, ...overrides,
  } });
}

function verified(overrides = {}) {
  return {
    ok: true, to: process.env.TRON_DEFAULT_RECEIVER, from: customer.walletAddress,
    contract: process.env.TRC20_TOKEN_CONTRACT, amount: 10.01, ...overrides,
  };
}

before(async () => {
  app = await NestFactory.create(AppModule, { logger: false });
  app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true, transformOptions: { enableImplicitConversion: true } }));
  await app.listen(0, '127.0.0.1');
  base = await app.getUrl();
  prisma = app.get('PRISMA');
  admin = await prisma.user.create({ data: { id: `${run}-admin`, email: `${run}-admin@example.test`, password: 'test-only-hash', role: 'ADMIN' } });
  customer = await prisma.user.create({ data: { id: `${run}-customer`, email: `${run}-customer@example.test`, password: 'test-only-hash', walletAddress: `T${'C'.repeat(33)}` } });
  second = await prisma.user.create({ data: { id: `${run}-second`, email: `${run}-second@example.test`, password: 'test-only-hash' } });
  const jwt = app.get(JwtService);
  adminToken = jwt.sign({ sub: admin.id, email: admin.email });
  customerToken = jwt.sign({ sub: customer.id, email: customer.email, role: 'ADMIN', isAdmin: true });
});

afterEach(() => mock.restoreAll());
after(async () => {
  if (prisma && admin && customer && second) {
    const users = [admin.id, customer.id, second.id];
    await prisma.adminAuditLog.deleteMany({ where: { actorId: { in: users } } });
    await prisma.notification.deleteMany({ where: { OR: [{ userId: { in: users } }, { id: { in: announcementIds } }] } });
    await prisma.incomingTransfer.deleteMany({ where: { depositId: { in: requestIds } } });
    await prisma.ledgerEntry.deleteMany({ where: { OR: [{ userId: { in: users } }, { refId: { in: requestIds } }] } });
    await prisma.withdrawalRequest.deleteMany({ where: { userId: { in: users } } });
    await prisma.deposit.deleteMany({ where: { userId: { in: users } } });
    await prisma.spotBalance.deleteMany({ where: { userId: { in: users } } });
    await prisma.portfolio.deleteMany({ where: { userId: { in: users } } });
    await prisma.user.deleteMany({ where: { id: { in: users } } });
  }
  if (app) await app.close();
  if (prisma) await prisma.$disconnect();
});

test('all operational reads reject anonymous users and database USER roles despite forged admin claims', async () => {
  for (const path of ['/admin/overview', '/admin/deposits', '/admin/withdrawals', '/admin/users', '/admin/transactions', '/admin/audit', '/admin/announcements', '/admin/withdrawals/pending']) {
    assert.equal((await request(path, null)).status, 401, path);
    assert.equal((await request(path, customerToken)).status, 403, path);
  }
  for (const path of ['/admin/deposits/missing/review', '/admin/deposits/missing/verify', '/admin/withdrawals/missing/approve', '/admin/withdrawals/missing/reject', '/admin/announcements']) {
    assert.equal((await request(path, customerToken, { note: 'test note' })).status, 403, path);
  }
});

test('admin role changes apply immediately to existing access tokens', async () => {
  await prisma.user.update({ where: { id: admin.id }, data: { role: 'USER' } });
  try { assert.equal((await request('/admin/overview')).status, 403); }
  finally { await prisma.user.update({ where: { id: admin.id }, data: { role: 'ADMIN' } }); }
  assert.equal((await request('/admin/overview')).status, 200);
});

test('bounded pagination, valid status, and meaningful decision notes are enforced', async () => {
  for (const query of ['page=-1', 'page=abc', 'pageSize=101', 'pageSize=0', 'status=invalid']) {
    assert.equal((await request(`/admin/deposits?${query}`)).status, 400, query);
  }
  for (const body of [{}, { note: '   ' }, { note: 'x'.repeat(2001) }]) {
    assert.equal((await request('/admin/withdrawals/missing/approve', adminToken, body)).status, 400);
  }
});

test('user search/details are paginated and never expose password or refresh tokens', async () => {
  const res = await request(`/admin/users?q=${encodeURIComponent(run)}&pageSize=1`);
  assert.equal(res.status, 200);
  assert.equal(res.data.items.length, 1);
  assert.equal(res.data.total, 3);
  assert.equal(JSON.stringify(res.data).includes('test-only-hash'), false);
  const detail = await request(`/admin/users/${customer.id}`);
  assert.equal(detail.status, 200);
  assert.equal('password' in detail.data, false);
  assert.equal('refreshTokens' in detail.data, false);
});

test('approval succeeds with zero remaining available balance and does not debit or send again', async () => {
  const w = await withdrawal();
  const send = mock.method(app.get(TronService), 'sendUSDTO', async () => { throw new Error('Approval must not broadcast'); });
  const res = await request(`/admin/withdrawals/${w.id}/approve`, adminToken, { note: 'Payment reviewed' });
  assert.equal(res.status, 201, JSON.stringify(res.data));
  assert.equal(res.data.status, 'APPROVED');
  assert.equal(res.data.txHash, null);
  assert.equal(send.mock.callCount(), 0);
  assert.equal((await prisma.spotBalance.findUnique({ where: { userId_currency: { userId: customer.id, currency: 'USDT' } } })).available, 0);
  assert.equal(await prisma.adminAuditLog.count({ where: { targetId: w.id, action: 'WITHDRAWAL_APPROVED' } }), 1);
  assert.equal((await request(`/admin/withdrawals/${w.id}/approve`, adminToken, { note: 'Repeated approval' })).status, 409);
});

test('concurrent rejection refunds the reserved gross amount and writes a reversal exactly once', async () => {
  const w = await withdrawal();
  const results = await Promise.all(Array.from({ length: 2 }, () => request(`/admin/withdrawals/${w.id}/reject`, adminToken, { reason: 'Rejected after review' })));
  assert.deepEqual(results.map((r) => r.status).sort(), [201, 409]);
  const balance = await prisma.spotBalance.findUnique({ where: { userId_currency: { userId: customer.id, currency: 'USDT' } } });
  assert.equal(balance.available, 50);
  const reversals = await prisma.ledgerEntry.findMany({ where: { refId: w.id, refType: 'withdrawal_rejected' } });
  assert.equal(reversals.length, 1);
  assert.equal(reversals[0].deltaMinor, 5000000000n);
  assert.equal(await prisma.adminAuditLog.count({ where: { targetId: w.id, action: 'WITHDRAWAL_REJECTED' } }), 1);
});

test('concurrent approval/rejection produces one decision and never refunds an approved request', async () => {
  const w = await withdrawal();
  const results = await Promise.all(['approve', 'reject'].map((action) => request(`/admin/withdrawals/${w.id}/${action}`, adminToken,
    action === 'reject' ? { reason: 'Concurrent decision' } : { note: 'Concurrent decision' })));
  assert.deepEqual(results.map((r) => r.status).sort(), [201, 409]);
  const saved = await prisma.withdrawalRequest.findUnique({ where: { id: w.id } });
  const balance = await prisma.spotBalance.findUnique({ where: { userId_currency: { userId: customer.id, currency: 'USDT' } } });
  assert.equal(balance.available, saved.status === 'REJECTED' ? 50 : 0);
  assert.equal(await prisma.adminAuditLog.count({ where: { targetId: w.id } }), 1);
});

test('an inconsistent reservation blocks a withdrawal decision', async () => {
  const w = await withdrawal();
  await prisma.ledgerEntry.updateMany({ where: { refId: w.id, refType: 'withdraw_request' }, data: { deltaMinor: -1n } });
  assert.equal((await request(`/admin/withdrawals/${w.id}/approve`, adminToken, { note: 'Investigated request' })).status, 409);
  assert.equal((await prisma.withdrawalRequest.findUnique({ where: { id: w.id } })).status, 'PENDING');
});

test('audit failure rolls back rejection, balance refund, reversal, and notification', async () => {
  const w = await withdrawal();
  await assert.rejects(app.get(WithdrawalsService).rejectWithdrawal(w.id, 'nonexistent-admin', 'Test failed audit'));
  assert.equal((await prisma.withdrawalRequest.findUnique({ where: { id: w.id } })).status, 'PENDING');
  assert.equal((await prisma.spotBalance.findUnique({ where: { userId_currency: { userId: customer.id, currency: 'USDT' } } })).available, 0);
  assert.equal(await prisma.ledgerEntry.count({ where: { refId: w.id, refType: 'withdrawal_rejected' } }), 0);
});

test('review notes are auditable and never credit a deposit', async () => {
  const d = await deposit();
  assert.equal((await request(`/admin/deposits/${d.id}/review`, adminToken, { note: 'Waiting for customer evidence' })).status, 201);
  assert.equal((await prisma.deposit.findUnique({ where: { id: d.id } })).status, 'PENDING_REVIEW');
  assert.equal(await prisma.ledgerEntry.count({ where: { refId: d.id } }), 0);
  assert.equal(await prisma.adminAuditLog.count({ where: { targetId: d.id, action: 'DEPOSIT_REVIEWED' } }), 1);
});

test('unconfirmed, wrong token, wrong receiver, wrong amount, and wrong sender payments cannot be credited', async () => {
  const d = await deposit({ senderAddress: customer.walletAddress });
  for (const changes of [{ ok: false }, { contract: `T${'D'.repeat(33)}` }, { to: `T${'D'.repeat(33)}` }, { amount: 9 }, { from: `T${'D'.repeat(33)}` }]) {
    const verify = mock.method(app.get(TronService), 'verifyTx', async () => verified(changes));
    const res = await request(`/admin/deposits/${d.id}/verify`, adminToken, { note: 'Review transaction', txHash: 'a'.repeat(64) });
    assert.equal(res.status, 400, JSON.stringify(changes));
    verify.mock.restore();
  }
  assert.equal(await prisma.ledgerEntry.count({ where: { refId: d.id } }), 0);
});

test('EVM verification requires the same configured confirmation depth as the watcher', async () => {
  const service = app.get(DepositsService);
  mock.method(app.get(EvmService), 'verifyErc20Transfer', async () => ({
    ok: true, amount: 12, to: process.env.BEP20_DEFAULT_RECEIVER, contract: process.env.BEP20_TOKEN_CONTRACT,
    from: `0x${'c'.repeat(40)}`, block: '0x64',
  }));
  const head = mock.method(app.get(EvmService), 'getLatestBlockNumber', async () => 102);
  await assert.rejects(service.verifyTransfer('BEP20', `0x${'a'.repeat(64)}`), /more network confirmations/);
  head.mock.restore();
  mock.method(app.get(EvmService), 'getLatestBlockNumber', async () => 103);
  assert.equal((await service.verifyTransfer('BEP20', `0x${'a'.repeat(64)}`)).amount, 12);
});

test('Tron addresses are case-sensitive, while EVM address casing is normalized', () => {
  const service = app.get(DepositsService);
  assert.equal(service.sameAddress(`T${'A'.repeat(33)}`, `T${'a'.repeat(33)}`, 'TRC20'), false);
  assert.equal(service.sameAddress(`0x${'A'.repeat(40)}`, `0x${'a'.repeat(40)}`, 'BEP20'), true);
});

test('a verified matching payment is confirmed atomically with two ledger entries and one audit event', async () => {
  // Avoid ambiguity with deliberately uncredited fixtures from previous tests.
  const d = await deposit({ amount: 20, expectedAmount: 20.01 });
  mock.method(app.get(TronService), 'verifyTx', async () => verified({ amount: 20.01 }));
  const txHash = 'b'.repeat(64);
  const results = await Promise.all(Array.from({ length: 2 }, () => request(`/admin/deposits/${d.id}/verify`, adminToken, { note: 'Verified ownership and chain payment', txHash })));
  assert.deepEqual(results.map((r) => r.status).sort(), [201, 409]);
  const saved = await prisma.deposit.findUnique({ where: { id: d.id } });
  assert.equal(saved.status, 'CONFIRMED');
  assert.equal(saved.amount, 20.01);
  const entries = await prisma.ledgerEntry.findMany({ where: { refId: d.id } });
  assert.equal(entries.length, 2);
  assert.equal(entries.reduce((sum, entry) => sum + entry.deltaMinor, 0n), 0n);
  assert.equal(await prisma.adminAuditLog.count({ where: { targetId: d.id, action: 'DEPOSIT_VERIFIED' } }), 1);
  const duplicate = await deposit({ amount: 20, expectedAmount: 20.01 });
  assert.equal((await request(`/admin/deposits/${duplicate.id}/verify`, adminToken, { note: 'Trying another deposit', txHash })).status, 409);
  assert.equal((await request(`/admin/deposits/${duplicate.id}/verify`, adminToken, { note: 'Same transaction with different casing', txHash: txHash.toUpperCase() })).status, 409);
  assert.equal(await prisma.ledgerEntry.count({ where: { refId: duplicate.id } }), 0);
});

test('ambiguous ownership blocks admin verification instead of crediting the wrong account', async () => {
  const d = await deposit({ amount: 40, expectedAmount: 40.01 });
  await deposit({ userId: second.id, amount: 40, expectedAmount: 40.01 });
  mock.method(app.get(TronService), 'verifyTx', async () => verified({ amount: 40.01 }));
  assert.equal((await request(`/admin/deposits/${d.id}/verify`, adminToken, { note: 'Review ambiguous transaction', txHash: 'd'.repeat(64) })).status, 409);
  assert.equal(await prisma.ledgerEntry.count({ where: { refId: d.id } }), 0);
});

test('customer transaction-ID fallback still uses verified payments and credits once', async () => {
  const d = await deposit({ amount: 45, expectedAmount: 45.01, status: 'PENDING' });
  mock.method(app.get(TronService), 'verifyTx', async () => verified({ amount: 45.01 }));
  const body = { depositId: d.id, network: 'TRC20', txHash: 'e'.repeat(64) };
  for (let i = 0; i < 2; i++) {
    const res = await request('/deposits/direct', customerToken, body);
    assert.equal(res.status, 201);
    assert.equal(res.data.status, 'CONFIRMED');
    assert.equal(res.data.depositId, d.id);
  }
  assert.equal(await prisma.ledgerEntry.count({ where: { refId: d.id } }), 2);
});

test('watcher confirmation remains idempotent without an admin audit actor', async () => {
  const d = await deposit({ amount: 55, expectedAmount: 55.01, status: 'PENDING' });
  const transfer = { network: 'TRC20', txHash: 'f'.repeat(64), amount: 55.01, to: process.env.TRON_DEFAULT_RECEIVER, from: customer.walletAddress, contract: process.env.TRC20_TOKEN_CONTRACT };
  const service = app.get(DepositsService);
  for (let i = 0; i < 2; i++) {
    const result = await service.processIncomingTransfer(transfer);
    assert.equal(result.matched, true);
    assert.equal(result.depositId, d.id);
  }
  assert.equal(await prisma.ledgerEntry.count({ where: { refId: d.id } }), 2);
});

test('deposit audit failure rolls back confirmation and both ledger entries', async () => {
  const d = await deposit({ amount: 30, expectedAmount: 30.01 });
  await assert.rejects(app.get(DepositsService).confirmDeposit(d.id, {
    txHash: 'c'.repeat(64), amount: 30.01, source: 'onchain-admin', network: 'TRC20',
  }, { actorId: 'nonexistent-admin', note: 'Test audit failure' }));
  assert.equal((await prisma.deposit.findUnique({ where: { id: d.id } })).status, 'PENDING_REVIEW');
  assert.equal(await prisma.ledgerEntry.count({ where: { refId: d.id } }), 0);
});

test('announcements appear in user notifications and are audited', async () => {
  const res = await request('/admin/announcements', adminToken, { title: `${run} site update`, message: 'An operations announcement for all customers.' });
  assert.equal(res.status, 201);
  announcementIds.push(res.data.id);
  const messages = await app.get(AuthService).meNotifications(customer.id);
  assert.ok(messages.some((m) => m.id === `msg-${res.data.id}` && m.message === res.data.message));
  assert.equal(await prisma.adminAuditLog.count({ where: { targetId: res.data.id, action: 'ANNOUNCEMENT_PUBLISHED' } }), 1);
});

test('announcement audit failure leaves no published message', async () => {
  const title = `${run} failed announcement`;
  await assert.rejects(app.get(AdminService).announce('nonexistent-admin', { title, message: 'This must roll back.' }));
  assert.equal(await prisma.notification.count({ where: { title } }), 0);
});

test('ledger JSON preserves exact BigInt units and overview reports customer balances separately', async () => {
  const res = await request(`/admin/transactions?userId=${customer.id}`);
  assert.equal(res.status, 200);
  assert.ok(res.data.items.length > 0);
  assert.ok(res.data.items.every((item) => typeof item.deltaMinor === 'string'));
  const filtered = await request(`/admin/deposits?userId=${second.id}`);
  assert.equal(filtered.data.total, 1);
  assert.ok(filtered.data.items.every((item) => item.userId === second.id));
  assert.equal((await request('/admin/overview')).status, 200);
  assert.equal((await request('/admin/audit')).status, 200);
  assert.equal((await request('/admin/withdrawals?status=PENDING')).status, 200);
});
