Numen Mobile Wallet
Official non-custodial mobile wallet for Numen Network.

Numen Wallet is an open-source cryptocurrency wallet built for Android and iOS using React, TypeScript, and Capacitor.

Features
Create and import Numen accounts
Send and receive NUMN
View account balances and transaction history
Manage Numen and EVM assets
Connect MetaMask through WalletConnect
Participate in Numen on-chain governance
Secure wallet access with application password and biometric authentication
Light and dark themes
Numen Blocks — create, edit, save, and export 3D voxel models
Access Numen Network ecosystem resources
Development
Requirements:

Node.js
pnpm
Android Studio for Android development
macOS and Xcode for iOS development
Install dependencies:

corepack pnpm install
Build the mobile application:

corepack pnpm run mobile:build
Android
corepack pnpm exec cap sync android
corepack pnpm exec cap open android
iOS
On macOS, after the iOS platform has been configured:

corepack pnpm exec cap sync ios
corepack pnpm exec cap open ios
Downloads
Android APK releases will be available under the GitHub Releases section.

Google Play availability will be announced after publication.

Security
Numen Wallet is designed as a non-custodial wallet. Users control their own wallet credentials.

Wallet secrets must never be committed to this repository or included in public builds. Users should securely back up their recovery phrases and never share them.

The application has not yet completed an independent security audit.

Numen Network
Website: https://numen-network.org
Explorer: https://explorer.numen-network.org
GitHub: https://github.com/numen-network
Telegram: https://t.me/numen_network
License
MIT License, subject to the repository's LICENSE file.
## Runtime 10400 compatibility (2027-01-01 test build)

The bundled .papi/metadata/numen.scale and generated descriptors target the mainnet
runtime introduced on 2026-12-30. Validator rules come from MinBond,
UnbondingDuration, and ValidatorBonds; session keys are a single GRANDPA key.
The validator UI is available under account settings → **Seat and session keys**.
It supports a new explicit bond, fee estimation, session-key registration and exit.
The CSP explicitly allows Numen HTTPS RPC and GraphQL endpoints while keeping
script execution restrictions unchanged.
Current bonds, status and scheduled unbonding are read from the chain, not guessed.
Rebonding before payout and increasing an active bond are not offered in this build.

### Local browser test (Windows PowerShell)

Extract the ZIP to a fresh directory. Open PowerShell in that directory:

```powershell
pnpm install --frozen-lockfile
pnpm run typecheck
pnpm run test
pnpm run test:rpc
pnpm run dev
```

Open the URL printed by Vite (normally http://localhost:5173/).
Use a separate browser profile and a test account. Never disclose a recovery
phrase or private key. Do not clear existing browser wallet storage without
a verified backup. For local fake balances and simulated signing only:

```powershell
$env:VITE_CHAIN = "mock"
pnpm run dev --port 5174
# Stop with Ctrl+C, then remove the flag before starting mainnet mode again.
Remove-Item Env:VITE_CHAIN -ErrorAction SilentlyContinue
```

Do not publish a mock build. A red "Test data" badge identifies mock mode.
Do not apply the old historical UI patches over this source.

### Tests

- pnpm run test:rpc uses the mainnet RPC only for reads and fee estimates.
  It does not submit any extrinsic and does not require secrets.
- pnpm exec playwright install chromium, then pnpm run test:validator-ui,
  runs the current mobile validator UI against the mock.
- The older full end-to-end suite includes desktop UI selectors that predate the
  mobile redesign; it has not been revalidated in full.
- test:live is intentionally a **mutation** suite for a disposable dev chain;
  it requires NUMEN_ALLOW_MUTATING_TESTS=1, a local WebSocket and rejects the
  mainnet genesis hash. Never use a running mainnet or production node for it.

### Android after browser validation

```powershell
pnpm run mobile:build
pnpm exec cap sync android
pnpm exec cap open android
```

Use Android Studio to build and test the APK, including platform-specific biometric
lock, WalletConnect, and export. No APK was built or signed for this test package.
An independent security audit and device testing remain necessary.
