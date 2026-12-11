# MASQUERADE — Zama fhEVM Season 5

A midnight neo-noir 3D isometric crowd-stealth game deployed end-to-end on **Ethereum Sepolia** using **Zama Protocol (fhEVM)**.

- **Live Sepolia Contract:** [`0x7bD80a9857d7dfDD849829A755F1c55fEa298009`](https://sepolia.etherscan.io/address/0x7bD80a9857d7dfDD849829A755F1c55fEa298009)
- **Zama Coprocessor Protocol ID:** `10001` (Ethereum Sepolia)

## The Core Paradox

Eight identical neo-noir spies patrol an `8×8` rain-slicked rooftop courtyard plaza. At match start, `FHE.randEuint8()` secretly assigns `playerAgentId` (`0..7`) and `rogueAgentId` (`0..7`, guaranteed distinct).

- **Private Player Identity (`FHE.allow`)**: Only the player can decrypt their own `playerAgentId` locally via EIP-712 permit.
- **Hidden Onchain Rogue (`FHE.allowThis` only)**: Nobody — not even the player — can decrypt `rogueAgentId` until match end.
- **Homomorphic 8-Agent Routing (`FHE.select`)**: Every turn, the player submits an encrypted direction, action (`MOVE`, `HACK`, `TAG`), and optional suspect target. `Masquerade.sol` routes the player's encrypted input, the onchain encrypted Rogue AI's move, and 6 random NPC moves across all 8 agents homomorphically — so neither the blockchain nor any observer knows which spy on the plaza is the player.
- **Blockchain View Toggle (`[B]`)**: Flip `BLOCKCHAIN VIEW` at any time to hide your local Ice Cyan identity halo and move highlights, visually proving that the chain only sees 8 identical agents.

## Win Conditions (8-Turn Limit)

- **Player Wins**:
  - Secretly breach **2 of the 4 Data Terminals** (`(1,1)`, `(6,1)`, `(1,6)`, `(6,6)`) by standing adjacent and pressing `E` / clicking the terminal.
  - **OR** deduce and **Tag the Rogue Agent** (single irreversible shot).
- **Rogue Wins**:
  - The onchain Rogue intercepts your tile (`ROGUE_CAUGHT`), **OR**
  - Turn 8 concludes with fewer than 2 terminals breached (`TIMEOUT`), **OR**
  - You spend your single Tag on an innocent NPC (`WRONG_TAG`).

## Repository Structure

```text
masquerade/
├── contracts/                          # Hardhat + @fhevm/solidity + @fhevm/hardhat-plugin
│   ├── contracts/Masquerade.sol        # fhEVM crowd-stealth smart contract (Sepolia)
│   ├── test/Masquerade.test.ts         # 6 fhEVM unit & integration tests
│   ├── scripts/deploy.ts               # Sepolia deploy & frontend sync script
│   ├── deployments.json                # Live Sepolia deployment metadata
│   └── hardhat.config.ts
├── frontend/                           # Next.js 15 (App Router) + Three.js / R3F + wagmi/viem
│   ├── src/
│   │   ├── app/                        # Full-bleed 100vh layout & tactical HUD typography
│   │   ├── components/
│   │   │   ├── scene/                  # Instanced 3D isometric plaza, skyline, terminals, agents, rain
│   │   │   ├── GameCanvas3D.tsx        # Client-only 3D stage + Title / Target Lock overlays
│   │   │   ├── HudBar.tsx              # Floating Mission Dossier & Blockchain View controls
│   │   │   ├── ActionDock.tsx          # Single-row tactical command deck & FHE telemetry
│   │   │   ├── FheInspector.tsx        # FHE Surveillance Terminal (ciphertexts & Etherscan links)
│   │   │   └── RevealModal.tsx         # Post-match cryptographic dossier reveal
│   │   ├── engine/                     # Shared grid types & procedural Web Audio synthesizer
│   │   ├── hooks/                      # useFhevm.ts (@zama-fhe/relayer-sdk), useMasquerade.ts
│   │   └── lib/                        # abi.ts, constants.ts, wagmi.ts
│   └── package.json
└── README.md
```

## Quick Start

### 1. Contracts & fhEVM Tests

```bash
cd contracts
npm install
npx hardhat compile
npx hardhat test
```

### 2. Deploy to Ethereum Sepolia

```bash
cd contracts
cp .env.example .env
# Set SEPOLIA_RPC_URL, PRIVATE_KEY, and optionally ETHERSCAN_API_KEY
NODE_OPTIONS=--dns-result-order=ipv4first npm run deploy:sepolia
```

### 3. Run the Frontend

```bash
cd frontend
npm install
npm run dev
```

Open `http://localhost:3000`. Connect a Sepolia wallet for live fhEVM gameplay against `0x7bD80a9857d7dfDD849829A755F1c55fEa298009`, or click **PLAY LOCAL SANDBOX** for an instant zero-wallet preview.

## Controls

- **Move**: Click any glowing adjacent tile, or press `W/A/S/D` / `Arrow Keys`
- **Stay / Blend In**: Click your own tile or press `Space`
- **Hack Terminal**: Click an adjacent amber Data Terminal or press `E`
- **Tag Agent**: Click an adjacent spy or switch to `TAG` mode (`ESC` to abort)
- **Blockchain View**: Click `BLOCKCHAIN VIEW` or press `B`
