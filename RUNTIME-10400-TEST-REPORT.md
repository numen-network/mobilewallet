# Numen Mobile Wallet — Runtime 10400 test package

Date: 2027-01-01. Source: user-provided mobilewallet-updated.zip, containing the
metadata fetched from the mainnet RPC after the 2026-12-30 upgrade.

## Mainnet verification

Read-only RPC verification confirmed:
- specVersion: 10400
- genesis: 0x7b7c7b93a0454cf907b400703e67691394db8558bb07d470af3d0ac510d91904
- EVM chain ID: 32026; NUMN decimals: 18
- MinBond: 200000000000000000000000 atomic units = 200,000 NUMN
- UnbondingDuration: 241920 blocks; target 10 seconds/block = 28 days
- SessionPeriod: 60 blocks

## Changes

- Validator bond data read from ValidatorBonds; MinBond and UnbondingDuration
  replace LockAmount and LockDuration. Removed obsolete stake-exemption and
  identity-qualification gating in validator UI.
- Single 32-byte GRANDPA public session key, proof input, and verified vote
  status replace the old GRANDPA + ImOnline keys and heartbeat check.
- Explicit bond amount and estimated fees checked against transferable balance.
  Exit state and scheduled unlock block come from storage rather than predicted
  lock renewal. Existing bond re-entry before payout and active top-ups are not
  implemented in this client.
- Validator constants independently queried; retryable general facts cache;
  mainnet genesis and EVM chain ID checks; honest errors and unknown-balance UI.
- Mainnet HTTP RPC and GraphQL CSP allowlist, without weakening script-src.
- All 110 originally reported TypeScript errors addressed without disabling
  strict compiler checks. Mobile builds now also run typecheck.
- Updated stale mock, validator E2E and read-only fee tests. Added mainnet
  read-only test suite; mainnet mutation tests refused.

## Executed verification

- Clean install from the preserved lockfile: pnpm 10.28.2, successful.
- Strict typecheck: 0 errors.
- Vite production build: successful.
- Unit tests: 388 passed, 32 files.
- Mainnet read-only RPC tests: 5 passed (facts, validator data, fee estimation
  and key codec, governance/EVM metadata, balance subscription).
- Mobile validator browser E2E: 3 passed using mock chain. Covers old-key
  rejection, active validator status, simulated key registration, explicit
  210,000 NUMN bond, and exit.
- Production build browser smoke: a public development account imported, real
  mainnet balance loaded and minimum bond shown, no uncaught page errors.
  The isolated execution browser needed a test-only TLS exception because its
  proxy certificate was not trusted by Chromium. No TLS exception is included
  in the source, and users must not bypass browser certificate checks.

## Remaining work / limitations

No real extrinsic was signed or broadcast on mainnet. The destructive dev-node
suite and entire historical desktop E2E suite were not executed. Android/iOS
and native WalletConnect, biometric lock, device storage, APK signing and
installation require device testing. No independent security audit was
performed. Some dependency/large-chunk warnings remain (including browser buffer
externalization and transitive eval); no script execution policy was relaxed.
Further incompatible changes to non-validator runtime constants may still
require a metadata and source update.
