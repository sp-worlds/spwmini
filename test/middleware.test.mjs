import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash, createHmac } from 'node:crypto';
import { checkUser } from '../dist/middleware.mjs';

const TOKEN = 'test-token';

// The way SPWorlds backend signs the user (utils/crypto.ts, generateHmac)
const sign = (payload, token = TOKEN) =>
  createHmac('sha256', createHash('sha256').update(token).digest())
    .update(
      Object.keys(payload)
        .sort()
        .map(key => `${key}=${payload[key]}`)
        .join('\n')
    )
    .digest('hex');

// The user travels as JSON: backend -> site -> miniapp -> miniapp backend
const received = payload => JSON.parse(JSON.stringify({ hash: sign(payload), ...payload }));

const player = {
  accountId: '6f1c1f0e-0f0a-4d5e-9f43-1f2f6a2b3c4d',
  username: 'Alex',
  minecraftUUID: '0123456789abcdef0123456789abcdef',
  roles: [],
  isAdmin: false,
  isNotificationsEnabled: false,
  timestamp: 1765700000
};

test('accepts a regular player: false flags and empty roles', () => {
  assert.equal(checkUser(received(player), TOKEN), true);
});

test('accepts an admin with roles and notifications enabled', () => {
  const admin = {
    ...player,
    roles: ['mayor', 'banker'],
    isAdmin: true,
    isNotificationsEnabled: true
  };
  assert.equal(checkUser(received(admin), TOKEN), true);
});

test('accepts every combination of the boolean flags', () => {
  for (const isAdmin of [true, false])
    for (const isNotificationsEnabled of [true, false])
      assert.equal(
        checkUser(received({ ...player, isAdmin, isNotificationsEnabled }), TOKEN),
        true
      );
});

test('rejects a changed field', () => {
  assert.equal(checkUser({ ...received(player), username: 'Steve' }, TOKEN), false);
  assert.equal(checkUser({ ...received(player), isAdmin: true }, TOKEN), false);
  assert.equal(checkUser({ ...received(player), roles: ['mayor'] }, TOKEN), false);
});

test('rejects a removed or an added field', () => {
  const { isAdmin, ...withoutFlag } = received(player);
  assert.equal(checkUser(withoutFlag, TOKEN), false);
  assert.equal(checkUser({ ...received(player), extra: '' }, TOKEN), false);
});

test('does not include hash in the signed string', () => {
  // signed without `hash`, as the backend does
  const hash = sign(player);
  assert.equal(checkUser({ ...player, hash }, TOKEN), true);

  // a signature that also covers the `hash` field must not match
  const coveringHash = sign({ ...player, hash });
  assert.equal(checkUser({ ...player, hash: coveringHash }, TOKEN), false);
});

test('rejects another token and a broken hash', () => {
  assert.equal(checkUser(received(player), 'another-token'), false);
  assert.equal(checkUser({ ...received(player), hash: '' }, TOKEN), false);
});
