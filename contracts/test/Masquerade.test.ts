import { expect } from "chai";
import { ethers, fhevm } from "hardhat";
import { FhevmType } from "@fhevm/hardhat-plugin";
import { HardhatEthersSigner } from "@nomicfoundation/hardhat-ethers/signers";
import { Masquerade } from "../typechain-types";

const DIR_STAY = 0;
const DIR_UP = 1;
const DIR_DOWN = 2;
const DIR_LEFT = 3;
const DIR_RIGHT = 4;

const ACTION_MOVE = 0;
const ACTION_HACK = 1;
const ACTION_TAG = 2;

const STATE_ACTIVE = 1n;
const STATE_AWAITING_TURN_RESOLVE = 2n;
const STATE_AWAITING_REVEAL = 3n;
const STATE_COMPLETED = 4n;

const OUTCOME_NONE = 0n;
const OUTCOME_PLAYER_HACK_WIN = 1n;
const OUTCOME_PLAYER_TAG_WIN = 2n;
const OUTCOME_ROGUE_CAUGHT = 3n;
const OUTCOME_WRONG_TAG = 4n;
const OUTCOME_TIMEOUT = 5n;

// Guaranteed 6-turn path (2 terminal hacks, avoiding central pillars) for each starting agent ID (0..7)
// Start coords: 0:(0,2), 1:(2,0), 2:(5,0), 3:(7,2), 4:(7,5), 5:(5,7), 6:(2,7), 7:(0,5)
type StepPlan = { dir: number; action: number };
const TWO_HACK_PLANS: Record<number, StepPlan[]> = {
  // 0: (0,2) -> R (1,2) -> HACK T0 -> D (1,3) -> D (1,4) -> D (1,5) -> HACK T2
  0: [
    { dir: DIR_RIGHT, action: ACTION_MOVE },
    { dir: DIR_STAY, action: ACTION_HACK },
    { dir: DIR_DOWN, action: ACTION_MOVE },
    { dir: DIR_DOWN, action: ACTION_MOVE },
    { dir: DIR_DOWN, action: ACTION_MOVE },
    { dir: DIR_STAY, action: ACTION_HACK },
  ],
  // 1: (2,0) -> D (2,1) -> HACK T0 -> R (3,1) -> R (4,1) -> R (5,1) -> HACK T1
  1: [
    { dir: DIR_DOWN, action: ACTION_MOVE },
    { dir: DIR_STAY, action: ACTION_HACK },
    { dir: DIR_RIGHT, action: ACTION_MOVE },
    { dir: DIR_RIGHT, action: ACTION_MOVE },
    { dir: DIR_RIGHT, action: ACTION_MOVE },
    { dir: DIR_STAY, action: ACTION_HACK },
  ],
  // 2: (5,0) -> D (5,1) -> HACK T1 -> L (4,1) -> L (3,1) -> L (2,1) -> HACK T0
  2: [
    { dir: DIR_DOWN, action: ACTION_MOVE },
    { dir: DIR_STAY, action: ACTION_HACK },
    { dir: DIR_LEFT, action: ACTION_MOVE },
    { dir: DIR_LEFT, action: ACTION_MOVE },
    { dir: DIR_LEFT, action: ACTION_MOVE },
    { dir: DIR_STAY, action: ACTION_HACK },
  ],
  // 3: (7,2) -> L (6,2) -> HACK T1 -> D (6,3) -> D (6,4) -> D (6,5) -> HACK T3
  3: [
    { dir: DIR_LEFT, action: ACTION_MOVE },
    { dir: DIR_STAY, action: ACTION_HACK },
    { dir: DIR_DOWN, action: ACTION_MOVE },
    { dir: DIR_DOWN, action: ACTION_MOVE },
    { dir: DIR_DOWN, action: ACTION_MOVE },
    { dir: DIR_STAY, action: ACTION_HACK },
  ],
  // 4: (7,5) -> L (6,5) -> HACK T3 -> U (6,4) -> U (6,3) -> U (6,2) -> HACK T1
  4: [
    { dir: DIR_LEFT, action: ACTION_MOVE },
    { dir: DIR_STAY, action: ACTION_HACK },
    { dir: DIR_UP, action: ACTION_MOVE },
    { dir: DIR_UP, action: ACTION_MOVE },
    { dir: DIR_UP, action: ACTION_MOVE },
    { dir: DIR_STAY, action: ACTION_HACK },
  ],
  // 5: (5,7) -> U (5,6) -> HACK T3 -> L (4,6) -> L (3,6) -> L (2,6) -> HACK T2
  5: [
    { dir: DIR_UP, action: ACTION_MOVE },
    { dir: DIR_STAY, action: ACTION_HACK },
    { dir: DIR_LEFT, action: ACTION_MOVE },
    { dir: DIR_LEFT, action: ACTION_MOVE },
    { dir: DIR_LEFT, action: ACTION_MOVE },
    { dir: DIR_STAY, action: ACTION_HACK },
  ],
  // 6: (2,7) -> U (2,6) -> HACK T2 -> R (3,6) -> R (4,6) -> R (5,6) -> HACK T3
  6: [
    { dir: DIR_UP, action: ACTION_MOVE },
    { dir: DIR_STAY, action: ACTION_HACK },
    { dir: DIR_RIGHT, action: ACTION_MOVE },
    { dir: DIR_RIGHT, action: ACTION_MOVE },
    { dir: DIR_RIGHT, action: ACTION_MOVE },
    { dir: DIR_STAY, action: ACTION_HACK },
  ],
  // 7: (0,5) -> R (1,5) -> HACK T2 -> U (1,4) -> U (1,3) -> U (1,2) -> HACK T0
  7: [
    { dir: DIR_RIGHT, action: ACTION_MOVE },
    { dir: DIR_STAY, action: ACTION_HACK },
    { dir: DIR_UP, action: ACTION_MOVE },
    { dir: DIR_UP, action: ACTION_MOVE },
    { dir: DIR_UP, action: ACTION_MOVE },
    { dir: DIR_STAY, action: ACTION_HACK },
  ],
};

describe("Masquerade (Zama fhEVM)", function () {
  let masquerade: Masquerade;
  let contractAddress: string;
  let player: HardhatEthersSigner;
  let observer: HardhatEthersSigner;

  beforeEach(async function () {
    [player, observer] = await ethers.getSigners();
    const Factory = await ethers.getContractFactory("Masquerade");
    masquerade = (await Factory.deploy()) as unknown as Masquerade;
    await masquerade.waitForDeployment();
    contractAddress = await masquerade.getAddress();
  });

  async function encryptTurn(
    signer: HardhatEthersSigner,
    dir: number,
    action: number,
    targetId: number
  ) {
    const input = fhevm.createEncryptedInput(contractAddress, signer.address);
    input.add8(dir);
    input.add8(action);
    input.add8(targetId);
    return await input.encrypt();
  }

  async function submitAndResolveTurn(
    matchId: bigint,
    signer: HardhatEthersSigner,
    dir: number,
    action: number,
    targetId = 0
  ) {
    const enc = await encryptTurn(signer, dir, action, targetId);
    const submitTx = await masquerade
      .connect(signer)
      .submitTurn(matchId, enc.handles[0], enc.handles[1], enc.handles[2], enc.inputProof);
    await submitTx.wait();

    const [, , pendingHandles] = await masquerade.getMatchCiphertexts(matchId);
    const handles = Array.from(pendingHandles);

    const decrypted = await fhevm.publicDecrypt(handles);

    const resolveTx = await masquerade
      .connect(signer)
      .resolveTurn(matchId, decrypted.abiEncodedClearValues, decrypted.decryptionProof);
    await resolveTx.wait();

    return {
      handles,
      clearValues: decrypted.clearValues,
      match: await masquerade.getMatch(matchId),
    };
  }

  async function runFinalizeReveal(matchId: bigint, signer: HardhatEthersSigner) {
    const [playerHandle, rogueHandle] = await masquerade.getMatchCiphertexts(matchId);
    const decrypted = await fhevm.publicDecrypt([playerHandle, rogueHandle]);

    const tx = await masquerade
      .connect(signer)
      .finalizeReveal(matchId, decrypted.abiEncodedClearValues, decrypted.decryptionProof);
    await tx.wait();

    return await masquerade.getMatch(matchId);
  }

  it("startMatch generates distinct playerAgentId and rogueAgentId (0..7) with strict ACL isolation", async function () {
    const tx = await masquerade.connect(player).startMatch();
    await tx.wait();

    const matchId = await masquerade.latestMatchId(player.address);
    expect(matchId).to.equal(1n);

    const m = await masquerade.getMatch(matchId);
    expect(m.player).to.equal(player.address);
    expect(m.state).to.equal(STATE_ACTIVE);
    expect(m.turn).to.equal(1n);
    expect(m.hackedCount).to.equal(0n);

    const [playerHandle, rogueHandle] = await masquerade.getMatchCiphertexts(matchId);

    // 1. Player CAN privately decrypt playerAgentId via FHE.allow
    const playerId = await fhevm.userDecryptEuint(
      FhevmType.euint8,
      playerHandle,
      contractAddress,
      player
    );
    expect(playerId).to.be.gte(0n);
    expect(playerId).to.be.lte(7n);

    // 2. Observer CANNOT decrypt playerAgentId
    let observerBlocked = false;
    try {
      await fhevm.userDecryptEuint(FhevmType.euint8, playerHandle, contractAddress, observer);
    } catch {
      observerBlocked = true;
    }
    expect(observerBlocked, "Observer must not be allowed to decrypt playerAgentId").to.be.true;

    // 3. Even Player CANNOT decrypt rogueAgentId while match is active
    let playerBlockedOnRogue = false;
    try {
      await fhevm.userDecryptEuint(FhevmType.euint8, rogueHandle, contractAddress, player);
    } catch {
      playerBlockedOnRogue = true;
    }
    expect(playerBlockedOnRogue, "Player must not be allowed to decrypt rogueAgentId").to.be.true;

    // 4. Verify via mock debugger that playerAgentId != rogueAgentId and both are in 0..7
    const rogueId = await fhevm.debugger.decryptEuint(FhevmType.euint8, rogueHandle);
    expect(rogueId).to.be.gte(0n);
    expect(rogueId).to.be.lte(7n);
    expect(rogueId).to.not.equal(playerId);
  });

  it("submitTurn + resolveTurn routes encrypted player direction accurately while moving other agents", async function () {
    await (await masquerade.connect(player).startMatch()).wait();
    const matchId = await masquerade.latestMatchId(player.address);

    const [playerHandle] = await masquerade.getMatchCiphertexts(matchId);
    const playerId = Number(
      await fhevm.userDecryptEuint(FhevmType.euint8, playerHandle, contractAddress, player)
    );

    const before = await masquerade.getMatch(matchId);
    const startX = Number(before.agentX[playerId]);
    const startY = Number(before.agentY[playerId]);

    // Pick a guaranteed valid move direction from the player's starting tile
    const firstMoveDir = TWO_HACK_PLANS[playerId][0].dir;
    const enc = await encryptTurn(player, firstMoveDir, ACTION_MOVE, 0);

    await (
      await masquerade
        .connect(player)
        .submitTurn(matchId, enc.handles[0], enc.handles[1], enc.handles[2], enc.inputProof)
    ).wait();

    const midState = await masquerade.getMatch(matchId);
    expect(midState.state).to.equal(STATE_AWAITING_TURN_RESOLVE);

    const [, , pendingHandles] = await masquerade.getMatchCiphertexts(matchId);
    const decrypted = await fhevm.publicDecrypt(Array.from(pendingHandles));

    // Confirm homomorphic routing placed the player's exact direction into pendingHandles[playerId]
    const routedDir = Number(decrypted.clearValues[pendingHandles[playerId] as `0x${string}`]);
    expect(routedDir).to.equal(firstMoveDir);

    await (
      await masquerade
        .connect(player)
        .resolveTurn(matchId, decrypted.abiEncodedClearValues, decrypted.decryptionProof)
    ).wait();

    const after = await masquerade.getMatch(matchId);
    let expectedX = startX;
    let expectedY = startY;
    if (firstMoveDir === DIR_UP) expectedY -= 1;
    if (firstMoveDir === DIR_DOWN) expectedY += 1;
    if (firstMoveDir === DIR_LEFT) expectedX -= 1;
    if (firstMoveDir === DIR_RIGHT) expectedX += 1;

    expect(Number(after.agentX[playerId])).to.equal(expectedX);
    expect(Number(after.agentY[playerId])).to.equal(expectedY);

    // Ensure no agent ever enters the central pillars (3..4, 3..4)
    for (let i = 0; i < 8; i++) {
      const x = Number(after.agentX[i]);
      const y = Number(after.agentY[i]);
      expect((x === 3 || x === 4) && (y === 3 || y === 4)).to.be.false;
    }
  });

  it("allows an authorized session key to submit and resolve a turn, but rejects replay", async function () {
    const sessionKey = ethers.Wallet.createRandom();
    await (
      await masquerade.connect(player).startMatchWithSessionKey(sessionKey.address)
    ).wait();
    const matchId = await masquerade.latestMatchId(player.address);
    expect(await masquerade.matchSessionKey(matchId)).to.equal(sessionKey.address);
    const enc = await encryptTurn(observer, DIR_RIGHT, ACTION_MOVE, 0);
    const domain = {
      name: "Masquerade",
      version: "1",
      chainId: (await ethers.provider.getNetwork()).chainId,
      verifyingContract: contractAddress,
    };
    const turnSignature = await sessionKey.signTypedData(
      domain,
      {
        TurnSubmission: [
          { name: "matchId", type: "uint256" },
          { name: "turn", type: "uint8" },
          { name: "encDir", type: "bytes32" },
          { name: "encAction", type: "bytes32" },
          { name: "encTargetId", type: "bytes32" },
          { name: "inputProofHash", type: "bytes32" },
        ],
      },
      {
        matchId,
        turn: 1,
        encDir: enc.handles[0],
        encAction: enc.handles[1],
        encTargetId: enc.handles[2],
        inputProofHash: ethers.keccak256(enc.inputProof),
      }
    );

    await (
      await masquerade
        .connect(observer)
        .submitTurnWithSessionKey(
          matchId,
          enc.handles[0],
          enc.handles[1],
          enc.handles[2],
          enc.inputProof,
          turnSignature
        )
    ).wait();

    const [, , pendingHandles] = await masquerade.getMatchCiphertexts(matchId);
    const decrypted = await fhevm.publicDecrypt(Array.from(pendingHandles));
    const resolveSignature = await sessionKey.signTypedData(
      domain,
      {
        TurnResolution: [
          { name: "matchId", type: "uint256" },
          { name: "turn", type: "uint8" },
          { name: "clearValuesHash", type: "bytes32" },
          { name: "decryptionProofHash", type: "bytes32" },
        ],
      },
      {
        matchId,
        turn: 1,
        clearValuesHash: ethers.keccak256(decrypted.abiEncodedClearValues),
        decryptionProofHash: ethers.keccak256(decrypted.decryptionProof),
      }
    );

    await (
      await masquerade
        .connect(observer)
        .resolveTurnWithSessionKey(
          matchId,
          decrypted.abiEncodedClearValues,
          decrypted.decryptionProof,
          resolveSignature
        )
    ).wait();

    expect((await masquerade.getMatch(matchId)).turn).to.equal(2);
    await expect(
      masquerade
        .connect(observer)
        .submitTurnWithSessionKey(
          matchId,
          enc.handles[0],
          enc.handles[1],
          enc.handles[2],
          enc.inputProof,
          turnSignature
        )
    ).to.be.revertedWithCustomError(masquerade, "InvalidSessionSignature");
  });

  it("allows the session key to finalize a KMS-verified reveal", async function () {
    const sessionKey = ethers.Wallet.createRandom();
    await (
      await masquerade.connect(player).startMatchWithSessionKey(sessionKey.address)
    ).wait();
    const matchId = await masquerade.latestMatchId(player.address);
    const domain = {
      name: "Masquerade",
      version: "1",
      chainId: (await ethers.provider.getNetwork()).chainId,
      verifyingContract: contractAddress,
    };
    const enc = await encryptTurn(observer, DIR_STAY, ACTION_TAG, 0);
    const turnSignature = await sessionKey.signTypedData(
      domain,
      {
        TurnSubmission: [
          { name: "matchId", type: "uint256" },
          { name: "turn", type: "uint8" },
          { name: "encDir", type: "bytes32" },
          { name: "encAction", type: "bytes32" },
          { name: "encTargetId", type: "bytes32" },
          { name: "inputProofHash", type: "bytes32" },
        ],
      },
      {
        matchId,
        turn: 1,
        encDir: enc.handles[0],
        encAction: enc.handles[1],
        encTargetId: enc.handles[2],
        inputProofHash: ethers.keccak256(enc.inputProof),
      }
    );
    await (
      await masquerade
        .connect(observer)
        .submitTurnWithSessionKey(
          matchId,
          enc.handles[0],
          enc.handles[1],
          enc.handles[2],
          enc.inputProof,
          turnSignature
        )
    ).wait();

    const [, , pendingHandles] = await masquerade.getMatchCiphertexts(matchId);
    const turnResult = await fhevm.publicDecrypt(Array.from(pendingHandles));
    const turnResolutionSignature = await sessionKey.signTypedData(
      domain,
      {
        TurnResolution: [
          { name: "matchId", type: "uint256" },
          { name: "turn", type: "uint8" },
          { name: "clearValuesHash", type: "bytes32" },
          { name: "decryptionProofHash", type: "bytes32" },
        ],
      },
      {
        matchId,
        turn: 1,
        clearValuesHash: ethers.keccak256(turnResult.abiEncodedClearValues),
        decryptionProofHash: ethers.keccak256(turnResult.decryptionProof),
      }
    );
    await (
      await masquerade
        .connect(observer)
        .resolveTurnWithSessionKey(
          matchId,
          turnResult.abiEncodedClearValues,
          turnResult.decryptionProof,
          turnResolutionSignature
        )
    ).wait();

    const [playerHandle, rogueHandle] = await masquerade.getMatchCiphertexts(matchId);
    const reveal = await fhevm.publicDecrypt([playerHandle, rogueHandle]);
    const revealSignature = await sessionKey.signTypedData(
      domain,
      {
        FinalizeReveal: [
          { name: "matchId", type: "uint256" },
          { name: "turn", type: "uint8" },
          { name: "clearValuesHash", type: "bytes32" },
          { name: "decryptionProofHash", type: "bytes32" },
        ],
      },
      {
        matchId,
        turn: 1,
        clearValuesHash: ethers.keccak256(reveal.abiEncodedClearValues),
        decryptionProofHash: ethers.keccak256(reveal.decryptionProof),
      }
    );
    await (
      await masquerade
        .connect(observer)
        .finalizeRevealWithSessionKey(
          matchId,
          reveal.abiEncodedClearValues,
          reveal.decryptionProof,
          revealSignature
        )
    ).wait();

    expect((await masquerade.getMatch(matchId)).state).to.equal(STATE_COMPLETED);
  });

  it("HACK fails when not adjacent to a terminal, succeeds when adjacent, and 2 hacks trigger PLAYER_HACK_WIN + finalizeReveal", async function () {
    // Retry once only if the random Rogue happens to catch the player mid-route
    let achievedHackWin = false;

    for (let attempt = 0; attempt < 5 && !achievedHackWin; attempt++) {
      await (await masquerade.connect(player).startMatch()).wait();
      const matchId = await masquerade.latestMatchId(player.address);

      const [playerHandle, rogueHandle] = await masquerade.getMatchCiphertexts(matchId);
      const playerId = Number(
        await fhevm.userDecryptEuint(FhevmType.euint8, playerHandle, contractAddress, player)
      );
      const trueRogueId = Number(
        await fhevm.debugger.decryptEuint(FhevmType.euint8, rogueHandle)
      );

      // Step 0: Starting outer-ring positions are Manhattan distance 2 from nearest terminal.
      // Attempting HACK from start must NOT hack any terminal.
      const dryHack = await submitAndResolveTurn(matchId, player, DIR_STAY, ACTION_HACK);
      expect(dryHack.match.hackedCount).to.equal(0n);
      if (dryHack.match.state !== STATE_ACTIVE) {
        continue; // Caught by rogue on turn 1; retry fresh match
      }

      // Execute the deterministic 6-turn 2-terminal hack route (total 7 turns <= 8)
      const plan = TWO_HACK_PLANS[playerId];
      let caughtMidRoute = false;
      for (const step of plan) {
        const res = await submitAndResolveTurn(matchId, player, step.dir, step.action);
        if (res.match.state === STATE_AWAITING_REVEAL) {
          if (res.match.outcome === OUTCOME_ROGUE_CAUGHT) {
            caughtMidRoute = true;
          }
          break;
        }
      }

      if (caughtMidRoute) continue;

      const preReveal = await masquerade.getMatch(matchId);
      expect(preReveal.hackedCount).to.equal(2n);
      expect(preReveal.outcome).to.equal(OUTCOME_PLAYER_HACK_WIN);
      expect(preReveal.state).to.equal(STATE_AWAITING_REVEAL);

      const completed = await runFinalizeReveal(matchId, player);
      expect(completed.state).to.equal(STATE_COMPLETED);
      expect(completed.outcome).to.equal(OUTCOME_PLAYER_HACK_WIN);
      expect(Number(completed.revealedPlayerId)).to.equal(playerId);
      expect(Number(completed.revealedRogueId)).to.equal(trueRogueId);
      achievedHackWin = true;
    }

    expect(achievedHackWin, "Should complete a 2-terminal hack victory").to.be.true;
  });

  it("TAG triggers PLAYER_TAG_WIN when targetId == rogueAgentId and populates reveal", async function () {
    await (await masquerade.connect(player).startMatch()).wait();
    const matchId = await masquerade.latestMatchId(player.address);

    const [playerHandle, rogueHandle] = await masquerade.getMatchCiphertexts(matchId);
    const playerId = Number(
      await fhevm.userDecryptEuint(FhevmType.euint8, playerHandle, contractAddress, player)
    );
    const rogueId = Number(await fhevm.debugger.decryptEuint(FhevmType.euint8, rogueHandle));

    const res = await submitAndResolveTurn(matchId, player, DIR_STAY, ACTION_TAG, rogueId);
    expect(res.match.outcome).to.equal(OUTCOME_PLAYER_TAG_WIN);
    expect(res.match.state).to.equal(STATE_AWAITING_REVEAL);

    const completed = await runFinalizeReveal(matchId, player);
    expect(completed.state).to.equal(STATE_COMPLETED);
    expect(Number(completed.revealedPlayerId)).to.equal(playerId);
    expect(Number(completed.revealedRogueId)).to.equal(rogueId);
  });

  it("TAG triggers WRONG_TAG when targetId != rogueAgentId", async function () {
    await (await masquerade.connect(player).startMatch()).wait();
    const matchId = await masquerade.latestMatchId(player.address);

    const [, rogueHandle] = await masquerade.getMatchCiphertexts(matchId);
    const rogueId = Number(await fhevm.debugger.decryptEuint(FhevmType.euint8, rogueHandle));
    const wrongTargetId = (rogueId + 1) % 8;

    const res = await submitAndResolveTurn(matchId, player, DIR_STAY, ACTION_TAG, wrongTargetId);
    expect(res.match.outcome).to.equal(OUTCOME_WRONG_TAG);
    expect(res.match.state).to.equal(STATE_AWAITING_REVEAL);

    const completed = await runFinalizeReveal(matchId, player);
    expect(completed.state).to.equal(STATE_COMPLETED);
    expect(completed.outcome).to.equal(OUTCOME_WRONG_TAG);
    expect(Number(completed.revealedRogueId)).to.equal(rogueId);
  });

  it("Turn 8 ends with TIMEOUT (or ROGUE_CAUGHT) and rejects tampered KMS proofs", async function () {
    await (await masquerade.connect(player).startMatch()).wait();
    const matchId = await masquerade.latestMatchId(player.address);

    let finalPreReveal = await masquerade.getMatch(matchId);
    for (let t = 1; t <= 8; t++) {
      const res = await submitAndResolveTurn(matchId, player, DIR_STAY, ACTION_MOVE);
      finalPreReveal = res.match;
      if (finalPreReveal.state === STATE_AWAITING_REVEAL) {
        break;
      }
    }

    expect(finalPreReveal.state).to.equal(STATE_AWAITING_REVEAL);
    expect(
      finalPreReveal.outcome === OUTCOME_TIMEOUT ||
        finalPreReveal.outcome === OUTCOME_ROGUE_CAUGHT
    ).to.be.true;

    // Verify tampered proof fails FHE.checkSignatures
    const [playerHandle, rogueHandle] = await masquerade.getMatchCiphertexts(matchId);
    const decrypted = await fhevm.publicDecrypt([playerHandle, rogueHandle]);
    const forgedClear = ethers.AbiCoder.defaultAbiCoder().encode(["uint8", "uint8"], [0, 1]);

    if (forgedClear.toLowerCase() !== decrypted.abiEncodedClearValues.toLowerCase()) {
      await expect(
        masquerade.connect(player).finalizeReveal(matchId, forgedClear, decrypted.decryptionProof)
      ).to.be.reverted;
    }

    // Legitimate proof succeeds
    const completed = await runFinalizeReveal(matchId, player);
    expect(completed.state).to.equal(STATE_COMPLETED);
    expect(completed.outcome).to.not.equal(OUTCOME_NONE);
  });
});
