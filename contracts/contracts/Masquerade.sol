// SPDX-License-Identifier: MIT
pragma solidity ^0.8.27;

import { FHE, euint8, ebool, externalEuint8 } from "@fhevm/solidity/lib/FHE.sol";
import { ZamaEthereumConfig } from "@fhevm/solidity/config/ZamaConfig.sol";

/**
 * @title Masquerade
 * @notice Midnight neo-noir 2D crowd-stealth game built on Zama fhEVM (Sepolia).
 *         Eight identical agents walk an 8x8 courtyard plaza. Only the player can
 *         decrypt their own agent ID via FHE.allow. Every turn, encrypted player
 *         actions, onchain encrypted Rogue AI moves, and 6 NPC moves are
 *         homomorphically routed across all 8 agents using FHE.select — keeping
 *         player and rogue identities cryptographically hidden until match end.
 */
contract Masquerade is ZamaEthereumConfig {
    // -------------------------------------------------------------------------
    // Constants
    // -------------------------------------------------------------------------

    uint8 public constant GRID_SIZE = 8;
    uint8 public constant AGENT_COUNT = 8;
    uint8 public constant TERMINAL_COUNT = 4;
    uint8 public constant MAX_TURNS = 8;
    uint8 public constant HACKS_TO_WIN = 2;

    // Directions
    uint8 public constant DIR_STAY = 0;
    uint8 public constant DIR_UP = 1;
    uint8 public constant DIR_DOWN = 2;
    uint8 public constant DIR_LEFT = 3;
    uint8 public constant DIR_RIGHT = 4;

    // Actions
    uint8 public constant ACTION_MOVE = 0;
    uint8 public constant ACTION_HACK = 1;
    uint8 public constant ACTION_TAG = 2;

    // Sentinels for decrypted turn outcomes
    uint8 public constant NO_HACK = 255;
    uint8 public constant TAG_NONE = 0;
    uint8 public constant TAG_HIT_ROGUE = 1;
    uint8 public constant TAG_WRONG = 2;
    uint8 public constant ROGUE_CAUGHT_CODE = 3;

    // Fixed Data Terminal coordinates: T0=(1,1), T1=(6,1), T2=(1,6), T3=(6,6)
    uint8[4] private TERMINAL_X = [1, 6, 1, 6];
    uint8[4] private TERMINAL_Y = [1, 1, 6, 6];

    // Symmetric outer-ring starting coordinates for the 8 agents
    uint8[8] private START_X = [0, 2, 5, 7, 7, 5, 2, 0];
    uint8[8] private START_Y = [2, 0, 0, 2, 5, 7, 7, 5];

    // -------------------------------------------------------------------------
    // Types
    // -------------------------------------------------------------------------

    enum MatchState {
        IDLE,
        ACTIVE,
        AWAITING_TURN_RESOLVE,
        AWAITING_REVEAL,
        COMPLETED
    }

    enum Outcome {
        NONE,
        PLAYER_HACK_WIN,
        PLAYER_TAG_WIN,
        ROGUE_CAUGHT,
        WRONG_TAG,
        TIMEOUT
    }

    struct TurnCtx {
        euint8 playerAction;
        euint8 targetId;
        euint8 effectivePlayerDir;
        euint8 rogueDir;
        euint8 px;
        euint8 py;
        euint8 rx;
        euint8 ry;
    }

    struct Match {
        address player;
        address sessionKey;
        MatchState state;
        Outcome outcome;
        uint8 turn; // 1 to 8
        uint8[8] agentX; // Public positions updated each turn
        uint8[8] agentY;
        bool[4] terminalHacked;
        uint8 hackedCount;
        // Encrypted core identities
        euint8 playerAgentId; // 0..7 (FHE.allow ONLY to player)
        euint8 rogueAgentId; // 0..7, guaranteed != playerAgentId (NOBODY allowed until reveal)
        // Pending turn decryption handles (10 handles per turn)
        // [0..7] = finalDir[0..7] (euint8)
        // [8]    = hackTerminalIdx (euint8: 0..3 if hacked, 255 if none)
        // [9]    = tagResult (euint8: 0=no tag, 1=hit rogue, 2=wrong tag, 3=rogue caught player)
        euint8[10] pendingHandles;
        // Revealed at match end for cryptographic audit
        uint8 revealedPlayerId;
        uint8 revealedRogueId;
    }

    // -------------------------------------------------------------------------
    // Storage
    // -------------------------------------------------------------------------

    uint256 public nextMatchId = 1;
    mapping(uint256 => Match) private _matches;
    mapping(address => uint256) public latestMatchId;
    mapping(uint256 => address) public matchSessionKey;

    bytes32 private constant EIP712_DOMAIN_TYPEHASH =
        keccak256("EIP712Domain(string name,string version,uint256 chainId,address verifyingContract)");
    bytes32 private constant SESSION_NAME_HASH = keccak256("Masquerade");
    bytes32 private constant SESSION_VERSION_HASH = keccak256("1");
    bytes32 private constant TURN_SUBMISSION_TYPEHASH =
        keccak256("TurnSubmission(uint256 matchId,uint8 turn,bytes32 encDir,bytes32 encAction,bytes32 encTargetId,bytes32 inputProofHash)");
    bytes32 private constant TURN_RESOLUTION_TYPEHASH =
        keccak256("TurnResolution(uint256 matchId,uint8 turn,bytes32 clearValuesHash,bytes32 decryptionProofHash)");
    bytes32 private constant FINALIZE_REVEAL_TYPEHASH =
        keccak256("FinalizeReveal(uint256 matchId,uint8 turn,bytes32 clearValuesHash,bytes32 decryptionProofHash)");
    uint256 private constant SECP256K1_HALF_ORDER =
        0x7fffffffffffffffffffffffffffffff5d576e7357a4501ddfe92f46681b20a0;

    // -------------------------------------------------------------------------
    // Events
    // -------------------------------------------------------------------------

    event MatchStarted(
        uint256 indexed matchId,
        address indexed player,
        bytes32 playerHandle,
        bytes32 rogueHandle
    );
    event SessionKeyAuthorized(uint256 indexed matchId, address indexed sessionKey);

    event TurnSubmitted(
        uint256 indexed matchId,
        uint8 turn,
        bytes32[10] pendingHandles
    );

    event TurnResolved(
        uint256 indexed matchId,
        uint8 nextTurn,
        uint8[8] agentX,
        uint8[8] agentY,
        bool[4] terminalHacked,
        uint8 hackedCount
    );

    event RevealReady(
        uint256 indexed matchId,
        Outcome outcome,
        bytes32[2] identityHandles
    );

    event MatchCompleted(
        uint256 indexed matchId,
        Outcome outcome,
        uint8 revealedPlayerId,
        uint8 revealedRogueId
    );

    // -------------------------------------------------------------------------
    // Errors
    // -------------------------------------------------------------------------

    error MatchNotFound();
    error NotMatchPlayer();
    error InvalidMatchState(MatchState expected, MatchState actual);
    error InvalidSessionKey();
    error InvalidSessionSignature();

    // -------------------------------------------------------------------------
    // External Lifecycle
    // -------------------------------------------------------------------------

    /**
     * @notice Starts a new Solo Mode Masquerade match for `msg.sender`.
     * @return matchId The newly created match identifier.
     */
    function startMatch() external returns (uint256 matchId) {
        return _startMatch(address(0));
    }

    /**
     * @notice Starts a match with an ephemeral key authorized to submit turns.
     *         The player authorizes this key in the start transaction.
     */
    function startMatchWithSessionKey(address sessionKey) external returns (uint256 matchId) {
        if (sessionKey == address(0) || sessionKey == msg.sender) revert InvalidSessionKey();
        return _startMatch(sessionKey);
    }

    function _startMatch(address sessionKey) internal returns (uint256 matchId) {
        matchId = nextMatchId++;
        Match storage m = _matches[matchId];

        m.player = msg.sender;
        m.sessionKey = sessionKey;
        matchSessionKey[matchId] = sessionKey;
        m.state = MatchState.ACTIVE;
        m.outcome = Outcome.NONE;
        m.turn = 1;

        for (uint8 i = 0; i < AGENT_COUNT; i++) {
            m.agentX[i] = START_X[i];
            m.agentY[i] = START_Y[i];
        }

        // Assign distinct encrypted identities (0..7) via onchain FHE RNG
        euint8 pId = FHE.rem(FHE.randEuint8(), AGENT_COUNT);
        euint8 offset = FHE.add(FHE.rem(FHE.randEuint8(), AGENT_COUNT - 1), FHE.asEuint8(1)); // 1..7
        euint8 rId = FHE.rem(FHE.add(pId, offset), AGENT_COUNT); // Guaranteed != pId

        m.playerAgentId = pId;
        m.rogueAgentId = rId;

        // ACL Grants: ONLY player can privately decrypt playerAgentId; NOBODY can decrypt rogueAgentId
        FHE.allowThis(pId);
        FHE.allow(pId, msg.sender);
        FHE.allowThis(rId);

        latestMatchId[msg.sender] = matchId;

        emit MatchStarted(matchId, msg.sender, euint8.unwrap(pId), euint8.unwrap(rId));
        if (sessionKey != address(0)) emit SessionKeyAuthorized(matchId, sessionKey);
    }

    /**
     * @notice Submits an encrypted turn (direction, action, optional tag target).
     *         Homomorphically routes player, rogue AI, and 6 NPC moves across all 8 agents.
     */
    function submitTurn(
        uint256 matchId,
        externalEuint8 encDir,
        externalEuint8 encAction,
        externalEuint8 encTargetId,
        bytes calldata inputProof
    ) external {
        _submitTurn(msg.sender, matchId, encDir, encAction, encTargetId, inputProof);
    }

    function submitTurnWithSessionKey(
        uint256 matchId,
        externalEuint8 encDir,
        externalEuint8 encAction,
        externalEuint8 encTargetId,
        bytes calldata inputProof,
        bytes calldata signature
    ) external {
        Match storage m = _matches[matchId];
        if (m.player == address(0)) revert MatchNotFound();
        if (m.sessionKey == address(0)) revert InvalidSessionKey();

        bytes32 structHash = keccak256(
            abi.encode(
                TURN_SUBMISSION_TYPEHASH,
                matchId,
                m.turn,
                externalEuint8.unwrap(encDir),
                externalEuint8.unwrap(encAction),
                externalEuint8.unwrap(encTargetId),
                keccak256(inputProof)
            )
        );
        _verifySessionSignature(m.sessionKey, _sessionDigest(structHash), signature);
        _submitTurn(m.player, matchId, encDir, encAction, encTargetId, inputProof);
    }

    function _submitTurn(
        address player,
        uint256 matchId,
        externalEuint8 encDir,
        externalEuint8 encAction,
        externalEuint8 encTargetId,
        bytes calldata inputProof
    ) internal {
        Match storage m = _matches[matchId];
        if (m.player == address(0)) revert MatchNotFound();
        if (player != m.player) revert NotMatchPlayer();
        if (m.state != MatchState.ACTIVE) {
            revert InvalidMatchState(MatchState.ACTIVE, m.state);
        }

        TurnCtx memory ctx;
        {
            euint8 playerDir = FHE.fromExternal(encDir, inputProof);
            ctx.playerAction = FHE.fromExternal(encAction, inputProof);
            ctx.targetId = FHE.fromExternal(encTargetId, inputProof);

            // If playerAction != MOVE (0), force effectivePlayerDir = STAY (0)
            ebool isMoveAction = FHE.eq(ctx.playerAction, FHE.asEuint8(ACTION_MOVE));
            ctx.effectivePlayerDir = FHE.select(isMoveAction, playerDir, FHE.asEuint8(DIR_STAY));
        }

        // Homomorphically extract current coordinates of Player and Rogue
        (ctx.px, ctx.py) = _getAgentCoordsEncrypted(m, m.playerAgentId);
        (ctx.rx, ctx.ry) = _getAgentCoordsEncrypted(m, m.rogueAgentId);

        // Compute onchain encrypted Rogue AI direction (biased toward unhacked terminals)
        ctx.rogueDir = _computeRogueDir(m, ctx.rx, ctx.ry);

        // Route finalDir[0..7] across all 8 agents via FHE.select
        bytes32[10] memory handlesOut;
        _routeAllAgents(m, ctx.effectivePlayerDir, ctx.rogueDir, handlesOut);

        // Homomorphic Hack evaluation (pendingHandles[8])
        euint8 hackIdx = _computeHackResult(m, ctx.playerAction, ctx.px, ctx.py);
        m.pendingHandles[8] = hackIdx;
        FHE.allowThis(hackIdx);
        FHE.makePubliclyDecryptable(hackIdx);
        handlesOut[8] = euint8.unwrap(hackIdx);

        // Homomorphic Tag & Rogue-Catch evaluation (pendingHandles[9])
        euint8 tagAndCatch = _computeTagAndCatchResult(m, ctx);
        m.pendingHandles[9] = tagAndCatch;
        FHE.allowThis(tagAndCatch);
        FHE.makePubliclyDecryptable(tagAndCatch);
        handlesOut[9] = euint8.unwrap(tagAndCatch);

        m.state = MatchState.AWAITING_TURN_RESOLVE;

        emit TurnSubmitted(matchId, m.turn, handlesOut);
    }

    /**
     * @notice Verifies KMS public decryption signatures for the 10 turn handles,
     *         updates all 8 public agent positions, and evaluates win/loss conditions.
     */
    function resolveTurn(
        uint256 matchId,
        bytes calldata abiEncodedClearValues,
        bytes calldata decryptionProof
    ) external {
        _resolveTurn(matchId, abiEncodedClearValues, decryptionProof);
    }

    function resolveTurnWithSessionKey(
        uint256 matchId,
        bytes calldata abiEncodedClearValues,
        bytes calldata decryptionProof,
        bytes calldata signature
    ) external {
        Match storage m = _matches[matchId];
        if (m.player == address(0)) revert MatchNotFound();
        if (m.sessionKey == address(0)) revert InvalidSessionKey();

        bytes32 structHash = keccak256(
            abi.encode(
                TURN_RESOLUTION_TYPEHASH,
                matchId,
                m.turn,
                keccak256(abiEncodedClearValues),
                keccak256(decryptionProof)
            )
        );
        _verifySessionSignature(m.sessionKey, _sessionDigest(structHash), signature);
        _resolveTurn(matchId, abiEncodedClearValues, decryptionProof);
    }

    function _resolveTurn(
        uint256 matchId,
        bytes calldata abiEncodedClearValues,
        bytes calldata decryptionProof
    ) internal {
        Match storage m = _matches[matchId];
        if (m.player == address(0)) revert MatchNotFound();
        if (m.state != MatchState.AWAITING_TURN_RESOLVE) {
            revert InvalidMatchState(MatchState.AWAITING_TURN_RESOLVE, m.state);
        }

        bytes32[] memory handlesList = new bytes32[](10);
        for (uint8 i = 0; i < 10; i++) {
            handlesList[i] = euint8.unwrap(m.pendingHandles[i]);
        }

        FHE.checkSignatures(handlesList, abiEncodedClearValues, decryptionProof);

        uint8[10] memory clear = abi.decode(abiEncodedClearValues, (uint8[10]));

        // Apply all 8 agent directions with clamping and central-pillar collision check
        for (uint8 i = 0; i < AGENT_COUNT; i++) {
            (uint8 nx, uint8 ny) = _applyMove(m.agentX[i], m.agentY[i], clear[i]);
            m.agentX[i] = nx;
            m.agentY[i] = ny;
        }

        // Process Hack outcome (clear[8])
        uint8 hackIdx = clear[8];
        if (hackIdx < TERMINAL_COUNT && !m.terminalHacked[hackIdx]) {
            m.terminalHacked[hackIdx] = true;
            m.hackedCount += 1;
        }

        // Process Tag & Rogue-Catch outcome (clear[9])
        uint8 tagResult = clear[9];
        if (tagResult == TAG_HIT_ROGUE) {
            emit TurnResolved(matchId, m.turn, m.agentX, m.agentY, m.terminalHacked, m.hackedCount);
            _triggerReveal(matchId, Outcome.PLAYER_TAG_WIN);
            return;
        }
        if (tagResult == TAG_WRONG) {
            emit TurnResolved(matchId, m.turn, m.agentX, m.agentY, m.terminalHacked, m.hackedCount);
            _triggerReveal(matchId, Outcome.WRONG_TAG);
            return;
        }

        // Check Hack Victory
        if (m.hackedCount >= HACKS_TO_WIN) {
            emit TurnResolved(matchId, m.turn, m.agentX, m.agentY, m.terminalHacked, m.hackedCount);
            _triggerReveal(matchId, Outcome.PLAYER_HACK_WIN);
            return;
        }

        // Check Rogue Catch (landed on same tile as Player)
        if (tagResult == ROGUE_CAUGHT_CODE) {
            emit TurnResolved(matchId, m.turn, m.agentX, m.agentY, m.terminalHacked, m.hackedCount);
            _triggerReveal(matchId, Outcome.ROGUE_CAUGHT);
            return;
        }

        // Check Turn Limit
        if (m.turn >= MAX_TURNS) {
            emit TurnResolved(matchId, m.turn, m.agentX, m.agentY, m.terminalHacked, m.hackedCount);
            _triggerReveal(matchId, Outcome.TIMEOUT);
            return;
        }

        // Advance to next turn
        m.turn += 1;
        m.state = MatchState.ACTIVE;

        emit TurnResolved(matchId, m.turn, m.agentX, m.agentY, m.terminalHacked, m.hackedCount);
    }

    /**
     * @notice Verifies KMS signatures on the post-match identity reveal handles
     *         (`playerAgentId` and `rogueAgentId`) for cryptographic auditability.
     */
    function finalizeReveal(
        uint256 matchId,
        bytes calldata abiEncodedClearValues,
        bytes calldata decryptionProof
    ) external {
        _finalizeReveal(matchId, abiEncodedClearValues, decryptionProof);
    }

    function finalizeRevealWithSessionKey(
        uint256 matchId,
        bytes calldata abiEncodedClearValues,
        bytes calldata decryptionProof,
        bytes calldata signature
    ) external {
        Match storage m = _matches[matchId];
        if (m.player == address(0)) revert MatchNotFound();
        if (m.sessionKey == address(0)) revert InvalidSessionKey();

        bytes32 structHash = keccak256(
            abi.encode(
                FINALIZE_REVEAL_TYPEHASH,
                matchId,
                m.turn,
                keccak256(abiEncodedClearValues),
                keccak256(decryptionProof)
            )
        );
        _verifySessionSignature(m.sessionKey, _sessionDigest(structHash), signature);
        _finalizeReveal(matchId, abiEncodedClearValues, decryptionProof);
    }

    function _finalizeReveal(
        uint256 matchId,
        bytes calldata abiEncodedClearValues,
        bytes calldata decryptionProof
    ) internal {
        Match storage m = _matches[matchId];
        if (m.player == address(0)) revert MatchNotFound();
        if (m.state != MatchState.AWAITING_REVEAL) {
            revert InvalidMatchState(MatchState.AWAITING_REVEAL, m.state);
        }

        bytes32[] memory handlesList = new bytes32[](2);
        handlesList[0] = euint8.unwrap(m.playerAgentId);
        handlesList[1] = euint8.unwrap(m.rogueAgentId);

        FHE.checkSignatures(handlesList, abiEncodedClearValues, decryptionProof);

        (uint8 pId, uint8 rId) = abi.decode(abiEncodedClearValues, (uint8, uint8));

        m.revealedPlayerId = pId;
        m.revealedRogueId = rId;
        m.state = MatchState.COMPLETED;

        emit MatchCompleted(matchId, m.outcome, pId, rId);
    }

    // -------------------------------------------------------------------------
    // View Functions
    // -------------------------------------------------------------------------

    /**
     * @notice Returns public match state for frontend rendering.
     */
    function getMatch(
        uint256 matchId
    )
        external
        view
        returns (
            address player,
            MatchState state,
            Outcome outcome,
            uint8 turn,
            uint8[8] memory agentX,
            uint8[8] memory agentY,
            bool[4] memory terminalHacked,
            uint8 hackedCount,
            uint8 revealedPlayerId,
            uint8 revealedRogueId
        )
    {
        Match storage m = _matches[matchId];
        return (
            m.player,
            m.state,
            m.outcome,
            m.turn,
            m.agentX,
            m.agentY,
            m.terminalHacked,
            m.hackedCount,
            m.revealedPlayerId,
            m.revealedRogueId
        );
    }

    /**
     * @notice Inspector view returning ciphertext handles for the FHE Inspector drawer.
     */
    function getMatchCiphertexts(
        uint256 matchId
    )
        external
        view
        returns (
            bytes32 playerHandle,
            bytes32 rogueHandle,
            bytes32[10] memory pendingHandles
        )
    {
        Match storage m = _matches[matchId];
        playerHandle = euint8.unwrap(m.playerAgentId);
        rogueHandle = euint8.unwrap(m.rogueAgentId);
        for (uint8 i = 0; i < 10; i++) {
            pendingHandles[i] = euint8.unwrap(m.pendingHandles[i]);
        }
    }

    // -------------------------------------------------------------------------
    // Internal FHE & Movement Helpers
    // -------------------------------------------------------------------------

    function _sessionDigest(bytes32 structHash) internal view returns (bytes32) {
        bytes32 domainSeparator = keccak256(
            abi.encode(
                EIP712_DOMAIN_TYPEHASH,
                SESSION_NAME_HASH,
                SESSION_VERSION_HASH,
                block.chainid,
                address(this)
            )
        );
        return keccak256(abi.encodePacked("\x19\x01", domainSeparator, structHash));
    }

    function _verifySessionSignature(
        address sessionKey,
        bytes32 digest,
        bytes calldata signature
    ) internal pure {
        if (signature.length != 65) revert InvalidSessionSignature();

        bytes32 r;
        bytes32 s;
        uint8 v;
        assembly {
            r := calldataload(signature.offset)
            s := calldataload(add(signature.offset, 32))
            v := byte(0, calldataload(add(signature.offset, 64)))
        }

        if (uint256(s) > SECP256K1_HALF_ORDER || (v != 27 && v != 28)) {
            revert InvalidSessionSignature();
        }
        if (ecrecover(digest, v, r, s) != sessionKey) {
            revert InvalidSessionSignature();
        }
    }

    function _triggerReveal(uint256 matchId, Outcome outcome) internal {
        Match storage m = _matches[matchId];
        m.outcome = outcome;
        m.state = MatchState.AWAITING_REVEAL;

        FHE.makePubliclyDecryptable(m.playerAgentId);
        FHE.makePubliclyDecryptable(m.rogueAgentId);

        bytes32[2] memory idHandles = [
            euint8.unwrap(m.playerAgentId),
            euint8.unwrap(m.rogueAgentId)
        ];

        emit RevealReady(matchId, outcome, idHandles);
    }

    function _getAgentCoordsEncrypted(
        Match storage m,
        euint8 agentId
    ) internal returns (euint8 ax, euint8 ay) {
        ax = FHE.asEuint8(m.agentX[0]);
        ay = FHE.asEuint8(m.agentY[0]);
        for (uint8 i = 1; i < AGENT_COUNT; i++) {
            ebool isAgent = FHE.eq(agentId, FHE.asEuint8(i));
            ax = FHE.select(isAgent, FHE.asEuint8(m.agentX[i]), ax);
            ay = FHE.select(isAgent, FHE.asEuint8(m.agentY[i]), ay);
        }
    }

    /**
     * @dev Computes an encrypted Rogue AI move: 50% biased patrol toward an
     *      unhacked terminal (rotating by turn), 50% random blending step.
     */
    function _computeRogueDir(
        Match storage m,
        euint8 rx,
        euint8 ry
    ) internal returns (euint8) {
        uint8 targetIdx = (m.turn - 1) % TERMINAL_COUNT;
        for (uint8 offset = 0; offset < TERMINAL_COUNT; offset++) {
            uint8 candidate = (targetIdx + offset) % TERMINAL_COUNT;
            if (!m.terminalHacked[candidate]) {
                targetIdx = candidate;
                break;
            }
        }

        uint8 txCoord = TERMINAL_X[targetIdx];
        uint8 tyCoord = TERMINAL_Y[targetIdx];

        euint8 randDir = FHE.rem(FHE.randEuint8(), 5);
        euint8 patrolDir = randDir;

        patrolDir = FHE.select(FHE.gt(ry, FHE.asEuint8(tyCoord)), FHE.asEuint8(DIR_UP), patrolDir);
        patrolDir = FHE.select(FHE.lt(ry, FHE.asEuint8(tyCoord)), FHE.asEuint8(DIR_DOWN), patrolDir);
        patrolDir = FHE.select(FHE.gt(rx, FHE.asEuint8(txCoord)), FHE.asEuint8(DIR_LEFT), patrolDir);
        patrolDir = FHE.select(FHE.lt(rx, FHE.asEuint8(txCoord)), FHE.asEuint8(DIR_RIGHT), patrolDir);

        // 50% patrol toward unhacked terminal, 50% random crowd blend
        ebool usePatrol = FHE.eq(FHE.rem(FHE.randEuint8(), 2), FHE.asEuint8(0));
        return FHE.select(usePatrol, patrolDir, randDir);
    }

    function _computeHackResult(
        Match storage m,
        euint8 playerAction,
        euint8 px,
        euint8 py
    ) internal returns (euint8 hackTerminalIdx) {
        ebool isHack = FHE.eq(playerAction, FHE.asEuint8(ACTION_HACK));
        hackTerminalIdx = FHE.asEuint8(NO_HACK);

        for (uint8 t = 0; t < TERMINAL_COUNT; t++) {
            if (!m.terminalHacked[t]) {
                euint8 dx = _absDiff(px, TERMINAL_X[t]);
                euint8 dy = _absDiff(py, TERMINAL_Y[t]);
                euint8 dist = FHE.add(dx, dy);
                ebool canHack = FHE.and(isHack, FHE.le(dist, FHE.asEuint8(1)));
                hackTerminalIdx = FHE.select(canHack, FHE.asEuint8(t), hackTerminalIdx);
            }
        }
    }

    function _routeAllAgents(
        Match storage m,
        euint8 effectivePlayerDir,
        euint8 rogueDir,
        bytes32[10] memory handlesOut
    ) internal {
        for (uint8 i = 0; i < AGENT_COUNT; i++) {
            euint8 npcDir = FHE.rem(FHE.randEuint8(), 5);
            ebool isP = FHE.eq(FHE.asEuint8(i), m.playerAgentId);
            ebool isR = FHE.eq(FHE.asEuint8(i), m.rogueAgentId);

            euint8 dirI = FHE.select(isP, effectivePlayerDir, FHE.select(isR, rogueDir, npcDir));
            m.pendingHandles[i] = dirI;
            FHE.allowThis(dirI);
            FHE.makePubliclyDecryptable(dirI);
            handlesOut[i] = euint8.unwrap(dirI);
        }
    }

    function _computeTagAndCatchResult(
        Match storage m,
        TurnCtx memory ctx
    ) internal returns (euint8) {
        ebool isTag = FHE.eq(ctx.playerAction, FHE.asEuint8(ACTION_TAG));
        ebool hitRogue = FHE.eq(ctx.targetId, m.rogueAgentId);
        euint8 tagOutcome = FHE.select(
            hitRogue,
            FHE.asEuint8(TAG_HIT_ROGUE),
            FHE.asEuint8(TAG_WRONG)
        );

        // Check whether Rogue lands on the exact same tile as Player after this turn's move
        (euint8 pNextX, euint8 pNextY) = _applyMoveEncrypted(
            ctx.px,
            ctx.py,
            ctx.effectivePlayerDir
        );
        (euint8 rNextX, euint8 rNextY) = _applyMoveEncrypted(ctx.rx, ctx.ry, ctx.rogueDir);
        ebool caught = FHE.and(FHE.eq(pNextX, rNextX), FHE.eq(pNextY, rNextY));

        euint8 nonTagOutcome = FHE.select(
            caught,
            FHE.asEuint8(ROGUE_CAUGHT_CODE),
            FHE.asEuint8(TAG_NONE)
        );

        return FHE.select(isTag, tagOutcome, nonTagOutcome);
    }

    function _absDiff(euint8 a, uint8 b) internal returns (euint8) {
        euint8 bEnc = FHE.asEuint8(b);
        ebool aGeB = FHE.ge(a, bEnc);
        return FHE.select(aGeB, FHE.sub(a, bEnc), FHE.sub(bEnc, a));
    }

    function _applyMoveEncrypted(
        euint8 x,
        euint8 y,
        euint8 dir
    ) internal returns (euint8 finalX, euint8 finalY) {
        euint8 nx = x;
        euint8 ny = y;

        {
            ebool canUp = FHE.and(FHE.eq(dir, FHE.asEuint8(DIR_UP)), FHE.gt(y, FHE.asEuint8(0)));
            ny = FHE.select(canUp, FHE.sub(ny, FHE.asEuint8(1)), ny);
        }
        {
            ebool canDown = FHE.and(
                FHE.eq(dir, FHE.asEuint8(DIR_DOWN)),
                FHE.lt(y, FHE.asEuint8(GRID_SIZE - 1))
            );
            ny = FHE.select(canDown, FHE.add(ny, FHE.asEuint8(1)), ny);
        }
        {
            ebool canLeft = FHE.and(
                FHE.eq(dir, FHE.asEuint8(DIR_LEFT)),
                FHE.gt(x, FHE.asEuint8(0))
            );
            nx = FHE.select(canLeft, FHE.sub(nx, FHE.asEuint8(1)), nx);
        }
        {
            ebool canRight = FHE.and(
                FHE.eq(dir, FHE.asEuint8(DIR_RIGHT)),
                FHE.lt(x, FHE.asEuint8(GRID_SIZE - 1))
            );
            nx = FHE.select(canRight, FHE.add(nx, FHE.asEuint8(1)), nx);
        }

        // Revert individual move if destination hits central pillars (3..4, 3..4)
        ebool hitPillar = FHE.and(
            FHE.or(FHE.eq(nx, FHE.asEuint8(3)), FHE.eq(nx, FHE.asEuint8(4))),
            FHE.or(FHE.eq(ny, FHE.asEuint8(3)), FHE.eq(ny, FHE.asEuint8(4)))
        );

        finalX = FHE.select(hitPillar, x, nx);
        finalY = FHE.select(hitPillar, y, ny);
    }

    function _applyMove(
        uint8 x,
        uint8 y,
        uint8 dir
    ) internal pure returns (uint8 nx, uint8 ny) {
        nx = x;
        ny = y;

        if (dir == DIR_UP && y > 0) {
            ny = y - 1;
        } else if (dir == DIR_DOWN && y < GRID_SIZE - 1) {
            ny = y + 1;
        } else if (dir == DIR_LEFT && x > 0) {
            nx = x - 1;
        } else if (dir == DIR_RIGHT && x < GRID_SIZE - 1) {
            nx = x + 1;
        }

        // Revert if destination is one of the 4 central monument pillars (3..4, 3..4)
        if ((nx == 3 || nx == 4) && (ny == 3 || ny == 4)) {
            return (x, y);
        }
    }
}
