# Masquerade

**A midnight neo-noir 3D isometric crowd-stealth game deployed end-to-end on Ethereum Sepolia using the Zama Protocol (fhEVM).**

> **Disclaimer:** This project is not audited, endorsed or operated by Zama. Use at your own risk.

---

## Live Deployment (Ethereum Sepolia)

- **Smart Contract (`Masquerade.sol`):** [`0x94FE47cE974afd40AF989d82a11598C1449311Ac`](https://sepolia.etherscan.io/address/0x94FE47cE974afd40AF989d82a11598C1449311Ac)
- **Confidential Protocol ID:** `10001` (Ethereum Sepolia fhEVM Coprocessor)
- **Network:** Ethereum Sepolia (`chainId: 11155111`)

The session-key-enabled contract is deployed. Configure the frontend relayer as described below before starting relayed live matches.

---

## 1. Why This Game Cannot Exist on a Transparent Chain

In **Masquerade**, eight visually identical spies patrol an `8×8` rain-slicked rooftop plaza: **you**, **one onchain Rogue AI**, and **six NPCs**.

On a transparent blockchain, reading contract storage or transaction calldata would immediately expose which agent is the player, which agent is the Rogue, and which direction the player submitted — destroying the entire crowd-stealth genre.

With **fhEVM**, Masquerade preserves full onchain stealth while keeping every turn verifiable:

- **Encrypted Identities:** `playerAgentId` and `rogueAgentId` (`0..7`, guaranteed distinct) are sampled onchain via `FHE.randEuint8()`.
- **Strict ACL Isolation:** `FHE.allow(playerAgentId, msg.sender)` lets **only** the player locally decrypt their own spy ID via an EIP-712 permit. `rogueAgentId` uses `FHE.allowThis` only — nobody (not even the player) can decrypt it until match end.
- **Oblivious 8-Agent Routing (`FHE.select`):** Every turn, your encrypted direction, action (`MOVE`, `HACK`, `TAG`), and optional tag target are routed homomorphically across all 8 agents alongside the encrypted Rogue AI and 6 random NPCs. All 8 agents move simultaneously onchain, so observers cannot distinguish player movement from NPCs.
- **Blockchain View (`[B]`):** Toggle **BLOCKCHAIN VIEW** inside the game at any time to hide your local cyan identity halo and move highlights, proving visually that the blockchain only sees 8 identical trench-coated spies.

---

## 2. Confidentiality & Fairness Design

| State / Operation                        | Visibility                  | Mechanism                                                                   | Why It Matters                                                                     |
| :--------------------------------------- | :-------------------------- | :-------------------------------------------------------------------------- | :--------------------------------------------------------------------------------- |
| `playerAgentId` (`euint8`)               | Player only (client-side)   | `FHE.randEuint8()` + `FHE.allow(pId, player)` + EIP-712 `userDecrypt`       | Prevents observers from knowing which spy you control                              |
| `rogueAgentId` (`euint8`)                | Sealed onchain until reveal | `FHE.rem(pId + (rand % 7 + 1), 8)` + `FHE.allowThis(rId)` only              | Guarantees Rogue `!=` Player and prevents cheating via RPC inspection              |
| Turn Input (`dir`, `action`, `targetId`) | Encrypted in calldata       | `createEncryptedInput()` + `FHE.fromExternal(enc, inputProof)`              | Hides player intent and suspect target from mempool & block explorers              |
| 8-Agent Movement & AI                    | Homomorphic evaluation      | `FHE.select` over `isPlayer` / `isRogue` + encrypted terminal-patrol AI     | Routes moves across all 8 agents without leaking index ownership                   |
| Turn Settlement (10 handles)             | KMS-verified public decrypt | `FHE.makePubliclyDecryptable` + `publicDecrypt` + `FHE.checkSignatures`     | Updates public board positions & evaluates Hack/Tag/Catch with cryptographic proof |
| Post-Match Audit Reveal                  | KMS-verified reveal         | `finalizeReveal` verifies KMS signatures on `[playerAgentId, rogueAgentId]` | Proves the Rogue and Player identities were never rigged after match end           |

### Win & Loss Conditions (8-Turn Window)

- **Player Wins:**
  - Breach **2 of the 4 Data Terminals** at `(1,1)`, `(6,1)`, `(1,6)`, `(6,6)` (stand adjacent + `HACK`), **OR**
  - Deduce and **Tag the Rogue Agent** (single irreversible shot).
- **Rogue Wins:**
  - The Rogue intercepts your tile (`ROGUE_CAUGHT`), **OR**
  - Turn 8 ends with fewer than 2 terminals breached (`TIMEOUT`), **OR**
  - You waste your single Tag on an innocent NPC (`WRONG_TAG`).

---

## 3. Previous Live Sepolia E2E Match Receipt

The following receipt documents the predecessor deployment at `0x7bD80a9857d7dfDD849829A755F1c55fEa298009`. The session-key-enabled contract is newly deployed and still needs a browser E2E match.

A full live match (Match `#1`) was executed end-to-end on Ethereum Sepolia against the predecessor contract with real Zama KMS decryption proofs:

1. `startMatch()` — [`0x6dbe1d61...cee658c`](https://sepolia.etherscan.io/tx/0x6dbe1d61919c8f61f4705f19fea213d8611fe8424293424812e0ec321cee658c) (locally decrypted `playerAgentId = 7` via EIP-712 `userDecrypt`)
2. Turn 1 `submitTurn(MOVE UP)` — [`0x9e73e623...59cf961`](https://sepolia.etherscan.io/tx/0x9e73e623b60edb857d1adefb10de14b2499e1f98fb2d466f5233eaf3a59cf961)
3. Turn 1 `resolveTurn()` — [`0x47de4301...b56aa79`](https://sepolia.etherscan.io/tx/0x47de43012e342f166a7362944322dd42257bf8c75f157c7aec87e06edb56aa79) (10-handle KMS proof verified via `FHE.checkSignatures`)
4. Turn 2 `submitTurn(TAG #0)` — [`0xd214c327...455bc3d`](https://sepolia.etherscan.io/tx/0xd214c3276ef8be6ab23ba2102fe74bb445fa60e6394f16e1326c8b4f0455bc3d)
5. Turn 2 `resolveTurn()` — [`0xffd50004...4a4dd89d`](https://sepolia.etherscan.io/tx/0xffd500042d06a47fe730b6521cd0f42b3f47e10cb792f81992a746d64a4dd89d) (`WRONG_TAG` → `AWAITING_REVEAL`)
6. `finalizeReveal()` — [`0x51bbeb68...c20b366`](https://sepolia.etherscan.io/tx/0x51bbeb68948260d79546db58b1d4bfb0408979ce2b8f85a58dd526500c20b366) (`COMPLETED`: Player `#7`, Rogue `#3`)

---

## 4. Architecture & Repository Structure

```text
masquerade/
├── contracts/                          # Hardhat + @fhevm/solidity + @fhevm/hardhat-plugin
│   ├── contracts/Masquerade.sol        # Confidential game contract (Solidity 0.8.27)
│   ├── test/Masquerade.test.ts         # 6 fhEVM tests (ACL, routing, hack, tag, timeout, tamper)
│   ├── scripts/deploy.ts               # Sepolia deploy & frontend address sync script
│   ├── deployments.json                # Live Sepolia deployment metadata
│   └── hardhat.config.ts
├── frontend/                           # Next.js 15 + Three.js / React Three Fiber + wagmi/viem
│   ├── src/
│   │   ├── app/                        # Full-bleed 100vh layout, Chakra Petch & JetBrains Mono
│   │   ├── components/
│   │   │   ├── scene/                  # Instanced 3D neo-noir skyline, wet-stone plaza,
│   │   │   │                           # holographic terminals, articulated spies, rain & bloom
│   │   │   ├── GameCanvas3D.tsx        # Client-only 3D canvas + Title & Target Lock overlays
│   │   │   ├── HudBar.tsx              # Floating Mission Dossier & Blockchain View switch
│   │   │   ├── ActionDock.tsx          # Single-row tactical command deck & FHE telemetry
│   │   │   ├── FheInspector.tsx        # FHE Surveillance Terminal (handles & Etherscan links)
│   │   │   └── RevealModal.tsx         # Post-match declassification dossier reveal
│   │   ├── engine/                     # Grid math & procedural Web Audio API synthesizer
│   │   ├── hooks/                      # useFhevm.ts (@zama-fhe/relayer-sdk), useMasquerade.ts
│   │   └── lib/                        # abi.ts, constants.ts, wagmi.ts
│   └── package.json
└── README.md
```

### Frontend Highlights

- **Optimized 3D Isometric Rooftop Plaza:** Built with Three.js + React Three Fiber (`InstancedMesh` skyline & wet-stone tiles, pooled spy/kiosk GPU buffers, zero-recompile persistent dynamic lighting, soft PCF shadows, Bloom & Vignette post-processing, 180-streak 3D rain, and diegetic FHE laser sweep).
- **Procedural Web Audio:** Zero external MP3s — footsteps, FHE sonar pulse, terminal hack arpeggio, and reveal chords synthesized live via `AudioContext`.
- **Dual Mode UX:** Play live on **Ethereum Sepolia** with a session-key relayer, or try **Local Sandbox** instantly with zero wallet setup.

### Session-Key Live Execution

Starting a live match still requires a wallet transaction and one EIP-712 identity-decryption signature. The start transaction authorizes a random, match-scoped session key; that key signs encrypted turns locally while a server-side relayer submits the turn, KMS resolution, and reveal transactions. Moves do not require MetaMask transaction confirmations.

Configure `RELAYER_PRIVATE_KEY` in the frontend server environment (for example, Vercel Environment Variables) and fund its address with Sepolia ETH. This key is server-only: never use a `NEXT_PUBLIC_` prefix or commit its value. The temporary session key is stored in the browser tab's `sessionStorage` to support reload recovery during the match.

---

## 5. Local Development & Testing

### Smart Contracts (`contracts/`)

```bash
cd contracts
npm install
npx hardhat compile
npx hardhat test
```

All 6 Hardhat fhEVM tests verify:

- Distinct encrypted `playerAgentId` & `rogueAgentId` with strict ACL enforcement
- Homomorphic `FHE.select` turn routing & central pillar collision clamping
- Terminal hack adjacency checks & 2-hack victory
- Accurate Rogue `TAG` win vs. `WRONG_TAG` loss
- Turn-8 timeout & KMS signature forgery rejection (`FHE.checkSignatures`)

### Deploy to Sepolia (Optional)

```bash
cd contracts
cp .env.example .env
# Set SEPOLIA_RPC_URL, PRIVATE_KEY, and optional ETHERSCAN_API_KEY
NODE_OPTIONS=--dns-result-order=ipv4first npm run deploy:sepolia
```

### Frontend (`frontend/`)

```bash
cd frontend
npm install
cp .env.example .env.local
npm run dev
```

Open `http://localhost:3000`. The current session-key contract address (`0x94FE47cE974afd40AF989d82a11598C1449311Ac`) is configured by default in [frontend/src/lib/constants.ts](file:///Users/macbook/Desktop/code/masquerade/frontend/src/lib/constants.ts).

---

## 6. Controls

| Action          | Mouse / Click                             | Keyboard                      |
| :-------------- | :---------------------------------------- | :---------------------------- |
| Move            | Click any glowing adjacent tile           | `W / A / S / D` or Arrow Keys |
| Stay / Blend In | Click your current tile                   | `Space`                       |
| Hack Terminal   | Click adjacent amber Data Terminal        | `E`                           |
| Tag Suspect     | Click adjacent spy or select `TAG` mode   | `Esc` to abort target lock    |
| Blockchain View | Toggle `BLOCKCHAIN VIEW` in top-right HUD | `B`                           |

---

_This project is not audited, endorsed or operated by Zama. Use at your own risk._
