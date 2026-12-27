#!/usr/bin/env node
/* global process, console, TextEncoder */
/**
 * Generates idempotent SQL to seed QA test accounts into a LOCAL or PREVIEW D1 database.
 * NEVER run this against the production D1 database.
 *
 * Uses the exact same WebCrypto PBKDF2-SHA256 (100,000 iterations, 16-byte hex salt,
 * 256-bit hex hash) algorithm as worker/auth.ts.
 *
 * Usage:
 *   QA_TEST_PASSWORD="MyQaPassword123" node scripts/seed-test-users.mjs > scripts/seed-preview-users.sql
 *   npx wrangler d1 execute sm-old-lobby-db --local --file=scripts/seed-preview-users.sql
 *   # or for remote preview D1:
 *   npx wrangler d1 execute sm-old-lobby-db-preview --remote --config wrangler.preview-migrations.toml --file=scripts/seed-preview-users.sql
 */

import { webcrypto } from 'node:crypto';

const cryptoImpl = globalThis.crypto ?? webcrypto;
const PBKDF2_ITERATIONS = 100_000;
const SALT_BYTES = 16;
const HASH_BITS = 256;

function bytesToHex(bytes) {
  let out = '';
  for (let i = 0; i < bytes.length; i++) {
    out += bytes[i].toString(16).padStart(2, '0');
  }
  return out;
}

function hexToBytes(hex) {
  const bytes = new Uint8Array(hex.length / 2);
  for (let i = 0; i < bytes.length; i++) {
    bytes[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  }
  return bytes;
}

async function hashPassword(password, saltHex) {
  const keyMaterial = await cryptoImpl.subtle.importKey(
    'raw',
    new TextEncoder().encode(password),
    { name: 'PBKDF2' },
    false,
    ['deriveBits'],
  );
  const saltBytes = hexToBytes(saltHex);
  const derived = await cryptoImpl.subtle.deriveBits(
    {
      name: 'PBKDF2',
      salt: saltBytes,
      iterations: PBKDF2_ITERATIONS,
      hash: 'SHA-256',
    },
    keyMaterial,
    HASH_BITS,
  );
  return bytesToHex(new Uint8Array(derived));
}

function xpForLevel(level) {
  let points = 0;
  for (let lvl = 1; lvl < level; lvl++) {
    points += Math.floor(lvl + 300 * Math.pow(2, lvl / 7));
  }
  return Math.floor(points / 4);
}

function sqlEscape(str) {
  return str.replace(/'/g, "''");
}

function makeSkills(level) {
  const xp = xpForLevel(level);
  const skills = {};
  for (const skill of ['woodcutting', 'fishing', 'cooking', 'firemaking', 'mining']) {
    skills[skill] = { skill, level, xp };
  }
  return skills;
}

function buildPlayerState({
  id,
  username,
  level,
  coins,
  playtimeMs,
  ownedEquipment,
  loadout,
  now,
}) {
  return {
    id,
    combatLevel: 3,
    loadout: {
      username,
      armorTrim: 'none',
      amulet: 'none',
      cape: 'none',
      heldTool: 'bronze_axe',
      skinColor: '#d9b18c',
      bodyType: 'male',
      hairColor: '#5c3317',
      ...loadout,
    },
    skills: makeSkills(level),
    inventory: {},
    coins,
    ownedEquipment: {
      armors: ['none'],
      amulets: ['none'],
      capes: ['none'],
      tools: ['none', 'bronze_axe', 'bronze_pickaxe', 'small_net', 'tinderbox'],
      ...ownedEquipment,
    },
    economyVersion: 2,
    position: { x: 0, y: 0, z: 4 },
    activeAction: { type: 'idle', startedAt: now, elapsedSkillMs: 0 },
    updatedAt: now,
    playtimeMs,
  };
}

function parsePasswordArg() {
  const flagIdx = process.argv.indexOf('--password');
  if (flagIdx !== -1 && process.argv[flagIdx + 1]) {
    return process.argv[flagIdx + 1];
  }
  return process.env.QA_TEST_PASSWORD ?? '';
}

async function main() {
  const password = parsePasswordArg().trim();
  if (password.length < 6 || password.length > 128) {
    console.error(
      'Error: Provide a test password (6-128 chars) via QA_TEST_PASSWORD env var or --password <pwd>.',
    );
    process.exit(1);
  }

  const now = Date.now();
  const accounts = [
    {
      id: 'qa-novato-0001',
      username: 'qa_novato',
      level: 1,
      coins: 0,
      playtimeMs: 0,
      ownedEquipment: {},
      loadout: {},
    },
    {
      id: 'qa-mid-0002',
      username: 'qa_mid',
      level: 50,
      coins: 500_000,
      playtimeMs: 180 * 3_600_000, // 180h
      ownedEquipment: {
        armors: ['none', 'mithril', 'adamant'],
        amulets: ['none', 'amulet_of_glory'],
        capes: ['none', 'obsidian_cape'],
        tools: [
          'none',
          'bronze_axe',
          'adamant_axe',
          'rune_axe',
          'bronze_pickaxe',
          'adamant_pickaxe',
          'rune_pickaxe',
          'gas_siphon',
          'small_net',
          'fly_fishing_rod',
          'lobster_pot',
          'harpoon',
          'tinderbox',
        ],
      },
      loadout: {
        armorTrim: 'adamant',
        amulet: 'amulet_of_glory',
        cape: 'obsidian_cape',
        heldTool: 'rune_axe',
      },
    },
    {
      id: 'qa-max-0003',
      username: 'qa_max',
      level: 99,
      coins: 200_000_000,
      playtimeMs: 9_198_000_000, // 2,555h (meets Tier 37 endgame requirement)
      ownedEquipment: {
        armors: ['none', 'rune_g', 'dragon'],
        amulets: ['none', 'amulet_of_torture'],
        capes: ['none', 'max_cape'],
        tools: [
          'none',
          'bronze_axe',
          'dragon_axe',
          'bronze_pickaxe',
          'dragon_pickaxe',
          'gas_siphon',
          'terran_cutter',
          'zerg_drone_talons',
          'protoss_probe_beam',
          'small_net',
          'fly_fishing_rod',
          'lobster_pot',
          'harpoon',
          'dragon_harpoon',
          'fishing_rod',
          'tinderbox',
        ],
      },
      loadout: {
        armorTrim: 'dragon',
        amulet: 'amulet_of_torture',
        cape: 'max_cape',
        heldTool: 'dragon_pickaxe',
      },
    },
  ];

  const lines = [
    '-- Auto-generated QA test user seed for LOCAL / PREVIEW D1 ONLY.',
    '-- Do NOT apply to production D1.',
    '',
  ];

  for (const acc of accounts) {
    const saltBytes = new Uint8Array(SALT_BYTES);
    cryptoImpl.getRandomValues(saltBytes);
    const saltHex = bytesToHex(saltBytes);
    const hashHex = await hashPassword(password, saltHex);
    const stateJson = JSON.stringify(buildPlayerState({ ...acc, now }));

    lines.push(
      `INSERT OR REPLACE INTO users (id, username, password_hash, password_salt, created_at) VALUES ('${sqlEscape(acc.id)}', '${sqlEscape(acc.username)}', '${hashHex}', '${saltHex}', ${now});`,
    );
    lines.push(
      `INSERT OR REPLACE INTO player_states (user_id, state_json, updated_at) VALUES ('${sqlEscape(acc.id)}', '${sqlEscape(stateJson)}', ${now});`,
    );
    lines.push('');
  }

  process.stdout.write(lines.join('\n'));
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
