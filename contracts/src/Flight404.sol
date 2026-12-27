// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import { IEntropyV2 } from "./interfaces/IEntropyV2.sol";
import { IEntropyConsumer } from "./interfaces/IEntropyConsumer.sol";

/**
 * @title Flight404
 * @notice Provably fair multiplayer survival game powered by Pyth Entropy V2.
 *
 * Strictly enforces three-stage verifiable randomness (algorithm: flight404-keccak-v2):
 *   A. SEAT_ASSIGNMENT — after passenger roster commitment
 *   B. FLIGHT_CONFIG   — after final seat mapping commitment (derives duration 15-20s & environment)
 *   C. WINNERS         — only after earliestWinnerRequestTime has elapsed
 *
 * Fairness guarantees:
 *   - One accepted randomness result per purpose per flight (duplicate callbacks ignored/reverted)
 *   - Immutable passenger count, survivor count, and final seat mapping after commitment
 *   - Zero administrative winner selection or seed rerolling
 *   - Permissionless finalization once Entropy callbacks arrive
 *   - Exact parity with the Flight 404 TypeScript randomness engine
 */
contract Flight404 is IEntropyConsumer {
    string public constant ALGORITHM_VERSION = "flight404-keccak-v2";
    string public constant DOMAIN_TAG = "FLIGHT404_V1";

    uint8 private constant PURPOSE_SEAT_SHUFFLE = 1;
    uint8 private constant PURPOSE_FLIGHT_DURATION = 3;
    uint8 private constant PURPOSE_CRASH_ENV = 4;
    uint8 private constant PURPOSE_WINNERS = 7;

    uint16 public constant MIN_PASSENGERS = 6;
    uint16 public constant MIN_SURVIVORS = 1;
    uint16 public constant MAX_SURVIVORS = 5;
    uint64 public constant MIN_FLIGHT_DURATION_SEC = 15;
    uint64 public constant MAX_FLIGHT_DURATION_SEC = 20;
    uint64 public constant REQUEST_TIMEOUT_SEC = 1800; // 30 minutes before permissionless cancel

    enum FlightStatus {
        NONE,
        CREATED,
        ROSTER_COMMITTED,
        SEAT_RANDOMNESS_PENDING,
        SEAT_SEED_FULFILLED,
        SEATS_ASSIGNED,
        FINAL_SEATS_COMMITTED,
        FLIGHT_RANDOMNESS_PENDING,
        FLIGHT_SEED_FULFILLED,
        FLIGHT_CONFIGURED,
        WINNER_RANDOMNESS_PENDING,
        WINNER_SEED_FULFILLED,
        COMPLETED,
        CANCELLED
    }

    enum RandomnessPurpose {
        NONE,
        SEAT_ASSIGNMENT,
        FLIGHT_CONFIG,
        WINNERS
    }

    struct EntropyRequestMeta {
        bytes32 flightId;
        RandomnessPurpose purpose;
        address provider;
        bool exists;
        bool fulfilled;
    }

    struct FlightRecord {
        bytes32 flightId;
        FlightStatus status;
        uint16 capacity;
        uint16 passengerCount;
        uint16 survivorCount;
        bytes32 rosterCommitment;
        bytes32 initialSeatCommitment;
        bytes32 finalSeatCommitment;
        uint64 seatRequestSeq;
        uint64 flightRequestSeq;
        uint64 winnerRequestSeq;
        bytes32 seatSeed;
        bytes32 flightSeed;
        bytes32 winnerSeed;
        uint64 flightDurationSec;
        uint8 crashEnvironmentId;
        uint64 earliestWinnerRequestTime;
        uint64 createdAt;
        uint64 lastRequestAt;
        uint64 completedAt;
        uint16[] finalOccupiedSeats;
        uint16[] winningSeatIndices;
    }

    IEntropyV2 public immutable entropy;
    address public owner;
    address public relayer;
    bool public paused;

    mapping(bytes32 => FlightRecord) private _flights;
    mapping(bytes32 => mapping(uint64 => EntropyRequestMeta)) private _requestsByProviderSeq;
    mapping(uint64 => EntropyRequestMeta) private _requestsBySeq;

    // Lifecycle events
    event FlightCreated(bytes32 indexed flightId, uint16 capacity, uint16 survivorCount, uint64 timestamp);
    event PassengerRosterCommitted(bytes32 indexed flightId, bytes32 rosterCommitment, uint16 passengerCount);
    event EntropyRequested(
        bytes32 indexed flightId,
        RandomnessPurpose indexed purpose,
        uint64 sequenceNumber,
        address provider,
        uint256 feePaid
    );
    event EntropyFulfilled(
        bytes32 indexed flightId,
        RandomnessPurpose indexed purpose,
        uint64 sequenceNumber,
        address provider,
        bytes32 seed
    );
    event SeatAssignmentFinalized(bytes32 indexed flightId, bytes32 initialSeatCommitment);
    event FinalSeatMappingCommitted(bytes32 indexed flightId, bytes32 finalSeatCommitment, uint16 occupiedCount);
    event FlightConfigurationFinalized(
        bytes32 indexed flightId,
        uint64 flightDurationSec,
        uint8 crashEnvironmentId,
        uint64 earliestWinnerRequestTime
    );
    event WinnersFinalized(bytes32 indexed flightId, uint16[] winningSeatIndices, uint64 completedAt);
    event FlightCancelled(bytes32 indexed flightId, string reason, uint64 timestamp);
    event RelayerUpdated(address indexed oldRelayer, address indexed newRelayer);
    event PauseStatusChanged(bool paused);
    event UnexpectedCallbackIgnored(uint64 indexed sequenceNumber, address indexed provider);

    error NotOwner();
    error NotAuthorized();
    error ContractPaused();
    error InvalidFlight();
    error FlightAlreadyExists();
    error InvalidState(FlightStatus current, FlightStatus expected);
    error InvalidConfiguration();
    error InsufficientFee(uint256 required, uint256 provided);
    error TooEarlyForWinners(uint64 nowTs, uint64 earliestTs);
    error RosterMismatch();
    error SeatMappingMismatch();
    error CancelNotAllowedYet();
    error ZeroAddress();

    modifier onlyOwner() {
        if (msg.sender != owner) revert NotOwner();
        _;
    }

    modifier onlyOperator() {
        if (msg.sender != owner && msg.sender != relayer) revert NotAuthorized();
        _;
    }

    modifier whenNotPaused() {
        if (paused) revert ContractPaused();
        _;
    }

    constructor(address _entropy, address _relayer) {
        if (_entropy == address(0) || _relayer == address(0)) revert ZeroAddress();
        entropy = IEntropyV2(_entropy);
        owner = msg.sender;
        relayer = _relayer;
    }

    // =========================================================================
    // Admin Controls (cannot alter outcomes or seeds)
    // =========================================================================

    function setRelayer(address _newRelayer) external onlyOwner {
        if (_newRelayer == address(0)) revert ZeroAddress();
        emit RelayerUpdated(relayer, _newRelayer);
        relayer = _newRelayer;
    }

    function setPaused(bool _paused) external onlyOwner {
        paused = _paused;
        emit PauseStatusChanged(_paused);
    }

    function transferOwnership(address _newOwner) external onlyOwner {
        if (_newOwner == address(0)) revert ZeroAddress();
        owner = _newOwner;
    }

    // =========================================================================
    // Stage 1: Flight Creation & Roster Commitment
    // =========================================================================

    function createFlight(
        bytes32 flightId,
        uint16 capacity,
        uint16 survivorCount
    ) external onlyOperator whenNotPaused {
        if (_flights[flightId].status != FlightStatus.NONE) revert FlightAlreadyExists();
        if (
            capacity != 12 &&
            capacity != 24 &&
            capacity != 36 &&
            capacity != 60 &&
            capacity != 100
        ) revert InvalidConfiguration();
        if (survivorCount < MIN_SURVIVORS || survivorCount > MAX_SURVIVORS) revert InvalidConfiguration();

        FlightRecord storage f = _flights[flightId];
        f.flightId = flightId;
        f.status = FlightStatus.CREATED;
        f.capacity = capacity;
        f.survivorCount = survivorCount;
        f.createdAt = uint64(block.timestamp);

        emit FlightCreated(flightId, capacity, survivorCount, uint64(block.timestamp));
    }

    function commitPassengerRoster(
        bytes32 flightId,
        bytes32[] calldata sortedPseudonyms
    ) external onlyOperator whenNotPaused {
        FlightRecord storage f = _flights[flightId];
        _requireStatus(f, FlightStatus.CREATED);

        uint256 len = sortedPseudonyms.length;
        if (len < MIN_PASSENGERS || len > f.capacity || f.survivorCount >= len) {
            revert InvalidConfiguration();
        }
        // Verify strict ascending order (guarantees uniqueness + canonical form)
        for (uint256 i = 1; i < len; i++) {
            if (sortedPseudonyms[i] <= sortedPseudonyms[i - 1]) revert RosterMismatch();
        }

        bytes32 commitment = keccak256(abi.encode(sortedPseudonyms));
        f.rosterCommitment = commitment;
        f.passengerCount = uint16(len);
        f.status = FlightStatus.ROSTER_COMMITTED;

        emit PassengerRosterCommitted(flightId, commitment, uint16(len));
    }

    // =========================================================================
    // Stage 2: Randomness Request A — Seat Assignment
    // =========================================================================

    function requestSeatRandomness(bytes32 flightId) external payable onlyOperator whenNotPaused returns (uint64 seq) {
        FlightRecord storage f = _flights[flightId];
        _requireStatus(f, FlightStatus.ROSTER_COMMITTED);

        seq = _dispatchEntropyRequest(flightId, RandomnessPurpose.SEAT_ASSIGNMENT);
        f.seatRequestSeq = seq;
        f.status = FlightStatus.SEAT_RANDOMNESS_PENDING;
        f.lastRequestAt = uint64(block.timestamp);
    }

    /**
     * @notice Permissionless finalization verifying that the published initial seat assignment
     *         matches the deterministic Fisher-Yates shuffle from `seatSeed`.
     */
    function finalizeSeatAssignment(
        bytes32 flightId,
        bytes32[] calldata sortedPseudonyms,
        uint16[] calldata seatIndices
    ) external {
        FlightRecord storage f = _flights[flightId];
        _requireStatus(f, FlightStatus.SEAT_SEED_FULFILLED);

        if (keccak256(abi.encode(sortedPseudonyms)) != f.rosterCommitment) revert RosterMismatch();
        if (seatIndices.length != f.passengerCount) revert SeatMappingMismatch();

        // Derive canonical expected seats via Fisher-Yates
        uint16 paddedCapacity = _paddedCapacity(f.capacity);
        uint16[] memory expected = _computeInitialSeats(flightId, f.seatSeed, paddedCapacity, f.passengerCount);

        for (uint256 i = 0; i < expected.length; i++) {
            if (seatIndices[i] != expected[i]) revert SeatMappingMismatch();
        }

        // Store canonical seat-sorted commitment
        bytes32 commitment = _computeSortedSeatMappingCommitment(sortedPseudonyms, seatIndices);
        f.initialSeatCommitment = commitment;
        f.status = FlightStatus.SEATS_ASSIGNED;

        emit SeatAssignmentFinalized(flightId, commitment);
    }

    // =========================================================================
    // Stage 3: Final Seat Commitment & Randomness Request B — Flight Config
    // =========================================================================

    function commitFinalSeatMapping(
        bytes32 flightId,
        bytes32[] calldata pseudonymsSortedBySeat,
        uint16[] calldata sortedSeatIndices
    ) external onlyOperator {
        FlightRecord storage f = _flights[flightId];
        _requireStatus(f, FlightStatus.SEATS_ASSIGNED);

        uint256 n = f.passengerCount;
        if (pseudonymsSortedBySeat.length != n || sortedSeatIndices.length != n) {
            revert SeatMappingMismatch();
        }

        uint16 paddedCap = _paddedCapacity(f.capacity);
        for (uint256 i = 0; i < n; i++) {
            if (sortedSeatIndices[i] >= paddedCap) revert SeatMappingMismatch();
            if (i > 0 && sortedSeatIndices[i] <= sortedSeatIndices[i - 1]) revert SeatMappingMismatch();
        }

        // Confirm same passenger roster (sorted copy check)
        bytes32[] memory sortedCopy = _sortBytes32(pseudonymsSortedBySeat);
        if (keccak256(abi.encode(sortedCopy)) != f.rosterCommitment) revert RosterMismatch();

        bytes32 commitment = keccak256(abi.encode(pseudonymsSortedBySeat, sortedSeatIndices));
        f.finalSeatCommitment = commitment;
        f.finalOccupiedSeats = sortedSeatIndices;
        f.status = FlightStatus.FINAL_SEATS_COMMITTED;

        emit FinalSeatMappingCommitted(flightId, commitment, uint16(n));
    }

    function requestFlightRandomness(bytes32 flightId) external payable onlyOperator returns (uint64 seq) {
        FlightRecord storage f = _flights[flightId];
        _requireStatus(f, FlightStatus.FINAL_SEATS_COMMITTED);

        seq = _dispatchEntropyRequest(flightId, RandomnessPurpose.FLIGHT_CONFIG);
        f.flightRequestSeq = seq;
        f.status = FlightStatus.FLIGHT_RANDOMNESS_PENDING;
        f.lastRequestAt = uint64(block.timestamp);
    }

    /**
     * @notice Permissionless derivation of flight duration (15–20s) and environment from flightSeed.
     *         Locks `earliestWinnerRequestTime` so winner randomness cannot be requested early.
     */
    function finalizeFlightConfiguration(bytes32 flightId, uint64 takeoffDelaySec) external {
        FlightRecord storage f = _flights[flightId];
        _requireStatus(f, FlightStatus.FLIGHT_SEED_FULFILLED);
        if (takeoffDelaySec > 30) revert InvalidConfiguration();

        uint64 span = MAX_FLIGHT_DURATION_SEC - MIN_FLIGHT_DURATION_SEC + 1;
        uint64 durationSec = MIN_FLIGHT_DURATION_SEC
            + uint64(_uniformIndex(PURPOSE_FLIGHT_DURATION, flightId, f.flightSeed, 0, span));
        uint8 envId = uint8(_uniformIndex(PURPOSE_CRASH_ENV, flightId, f.flightSeed, 0, 5));

        f.flightDurationSec = durationSec;
        f.crashEnvironmentId = envId;
        f.earliestWinnerRequestTime = uint64(block.timestamp) + takeoffDelaySec + durationSec;
        f.status = FlightStatus.FLIGHT_CONFIGURED;

        emit FlightConfigurationFinalized(flightId, durationSec, envId, f.earliestWinnerRequestTime);
    }

    // =========================================================================
    // Stage 4: Randomness Request C — Winner Selection (Time-Locked)
    // =========================================================================

    function requestWinnerRandomness(bytes32 flightId) external payable onlyOperator returns (uint64 seq) {
        FlightRecord storage f = _flights[flightId];
        _requireStatus(f, FlightStatus.FLIGHT_CONFIGURED);

        if (uint64(block.timestamp) < f.earliestWinnerRequestTime) {
            revert TooEarlyForWinners(uint64(block.timestamp), f.earliestWinnerRequestTime);
        }

        seq = _dispatchEntropyRequest(flightId, RandomnessPurpose.WINNERS);
        f.winnerRequestSeq = seq;
        f.status = FlightStatus.WINNER_RANDOMNESS_PENDING;
        f.lastRequestAt = uint64(block.timestamp);
    }

    /**
     * @notice Permissionless winner selection using partial Fisher-Yates sampling
     *         without replacement over the immutable sorted final occupied seats.
     */
    function finalizeWinners(bytes32 flightId) external {
        FlightRecord storage f = _flights[flightId];
        _requireStatus(f, FlightStatus.WINNER_SEED_FULFILLED);

        uint16[] memory pool = f.finalOccupiedSeats;
        uint256 n = pool.length;
        uint256 k = f.survivorCount;
        uint16[] memory winners = new uint16[](k);

        uint256 counter = 0;
        for (uint256 i = 0; i < k; i++) {
            uint256 offset;
            (offset, counter) = _nextUniform(PURPOSE_WINNERS, flightId, f.winnerSeed, counter, n - i);
            uint256 j = i + offset;
            uint16 chosen = pool[j];
            pool[j] = pool[i];
            pool[i] = chosen;
            winners[i] = chosen;
        }

        f.winningSeatIndices = winners;
        f.completedAt = uint64(block.timestamp);
        f.status = FlightStatus.COMPLETED;

        emit WinnersFinalized(flightId, winners, f.completedAt);
    }

    // =========================================================================
    // Cancellation Policy (only for permanently stalled randomness requests)
    // =========================================================================

    function cancelTimedOutFlight(bytes32 flightId) external {
        FlightRecord storage f = _flights[flightId];
        bool isPending = (
            f.status == FlightStatus.SEAT_RANDOMNESS_PENDING ||
            f.status == FlightStatus.FLIGHT_RANDOMNESS_PENDING ||
            f.status == FlightStatus.WINNER_RANDOMNESS_PENDING
        );
        if (!isPending) revert CancelNotAllowedYet();
        if (uint64(block.timestamp) < f.lastRequestAt + REQUEST_TIMEOUT_SEC) {
            revert CancelNotAllowedYet();
        }
        f.status = FlightStatus.CANCELLED;
        emit FlightCancelled(flightId, "ENTROPY_REQUEST_TIMEOUT", uint64(block.timestamp));
    }

    // =========================================================================
    // IEntropyConsumer Callback (Authenticated by IEntropyConsumer._entropyCallback)
    // =========================================================================

    function getEntropy() internal view override returns (address) {
        return address(entropy);
    }

    function entropyCallback(
        uint64 sequenceNumber,
        address provider,
        bytes32 randomNumber
    ) internal override {
        EntropyRequestMeta storage meta = _requestsBySeq[sequenceNumber];
        if (!meta.exists || meta.provider != provider || meta.fulfilled) {
            emit UnexpectedCallbackIgnored(sequenceNumber, provider);
            return;
        }

        FlightRecord storage f = _flights[meta.flightId];
        if (meta.purpose == RandomnessPurpose.SEAT_ASSIGNMENT && f.status == FlightStatus.SEAT_RANDOMNESS_PENDING) {
            meta.fulfilled = true;
            f.seatSeed = randomNumber;
            f.status = FlightStatus.SEAT_SEED_FULFILLED;
            emit EntropyFulfilled(meta.flightId, meta.purpose, sequenceNumber, provider, randomNumber);
        } else if (meta.purpose == RandomnessPurpose.FLIGHT_CONFIG && f.status == FlightStatus.FLIGHT_RANDOMNESS_PENDING) {
            meta.fulfilled = true;
            f.flightSeed = randomNumber;
            f.status = FlightStatus.FLIGHT_SEED_FULFILLED;
            emit EntropyFulfilled(meta.flightId, meta.purpose, sequenceNumber, provider, randomNumber);
        } else if (meta.purpose == RandomnessPurpose.WINNERS && f.status == FlightStatus.WINNER_RANDOMNESS_PENDING) {
            meta.fulfilled = true;
            f.winnerSeed = randomNumber;
            f.status = FlightStatus.WINNER_SEED_FULFILLED;
            emit EntropyFulfilled(meta.flightId, meta.purpose, sequenceNumber, provider, randomNumber);
        } else {
            emit UnexpectedCallbackIgnored(sequenceNumber, provider);
        }
    }

    // =========================================================================
    // View Functions
    // =========================================================================

    function getFlight(bytes32 flightId) external view returns (FlightRecord memory) {
        return _flights[flightId];
    }

    function getFlightRandomness(bytes32 flightId)
        external
        view
        returns (
            uint64 seatSeq,
            bytes32 seatSeed,
            uint64 flightSeq,
            bytes32 flightSeed,
            uint64 winnerSeq,
            bytes32 winnerSeed
        )
    {
        FlightRecord storage f = _flights[flightId];
        return (
            f.seatRequestSeq,
            f.seatSeed,
            f.flightRequestSeq,
            f.flightSeed,
            f.winnerRequestSeq,
            f.winnerSeed
        );
    }

    function getWinningSeats(bytes32 flightId) external view returns (uint16[] memory) {
        return _flights[flightId].winningSeatIndices;
    }

    function getVerificationData(bytes32 flightId)
        external
        view
        returns (
            FlightStatus status,
            uint16 capacity,
            uint16 passengerCount,
            uint16 survivorCount,
            bytes32 rosterCommitment,
            bytes32 initialSeatCommitment,
            bytes32 finalSeatCommitment,
            uint64 flightDurationSec,
            uint64 earliestWinnerRequestTime,
            uint16[] memory occupiedSeats,
            uint16[] memory winningSeats,
            string memory algorithmVersion
        )
    {
        FlightRecord storage f = _flights[flightId];
        return (
            f.status,
            f.capacity,
            f.passengerCount,
            f.survivorCount,
            f.rosterCommitment,
            f.initialSeatCommitment,
            f.finalSeatCommitment,
            f.flightDurationSec,
            f.earliestWinnerRequestTime,
            f.finalOccupiedSeats,
            f.winningSeatIndices,
            ALGORITHM_VERSION
        );
    }

    // =========================================================================
    // Internal Helpers (Exact Parity with @flight404/randomness)
    // =========================================================================

    function _dispatchEntropyRequest(bytes32 flightId, RandomnessPurpose purpose) private returns (uint64 seq) {
        address provider = entropy.getDefaultProvider();
        uint256 fee = entropy.getFeeV2();
        if (msg.value < fee) revert InsufficientFee(fee, msg.value);

        seq = entropy.requestV2{ value: fee }();

        EntropyRequestMeta memory meta = EntropyRequestMeta({
            flightId: flightId,
            purpose: purpose,
            provider: provider,
            exists: true,
            fulfilled: false
        });
        _requestsBySeq[seq] = meta;
        _requestsByProviderSeq[flightId][seq] = meta;

        // Refund excess ETH if any
        uint256 excess = msg.value - fee;
        if (excess > 0) {
            (bool ok, ) = msg.sender.call{ value: excess }("");
            require(ok, "Refund failed");
        }

        emit EntropyRequested(flightId, purpose, seq, provider, fee);
    }

    function _requireStatus(FlightRecord storage f, FlightStatus expected) private view {
        if (f.status == FlightStatus.NONE) revert InvalidFlight();
        if (f.status != expected) revert InvalidState(f.status, expected);
    }

    function _paddedCapacity(uint16 capacity) private pure returns (uint16) {
        return ((capacity + 5) / 6) * 6;
    }

    function _deriveWord(
        uint8 purpose,
        bytes32 flightId,
        bytes32 seed,
        uint256 counter
    ) private pure returns (uint256) {
        return uint256(keccak256(abi.encodePacked(DOMAIN_TAG, purpose, flightId, seed, counter)));
    }

    function _nextUniform(
        uint8 purpose,
        bytes32 flightId,
        bytes32 seed,
        uint256 counter,
        uint256 upperExclusive
    ) private pure returns (uint256 result, uint256 nextCounter) {
        if (upperExclusive <= 1) return (0, counter);
        uint256 maxMod = type(uint256).max;
        // Compute 2^256 % upperExclusive safely without overflow
        uint256 rem = (maxMod % upperExclusive + 1) % upperExclusive;
        uint256 limit = rem == 0 ? maxMod : maxMod - rem + 1;

        while (true) {
            uint256 val = _deriveWord(purpose, flightId, seed, counter);
            counter++;
            if (rem == 0 || val < limit) {
                return (val % upperExclusive, counter);
            }
        }
    }

    function _uniformIndex(
        uint8 purpose,
        bytes32 flightId,
        bytes32 seed,
        uint256 counter,
        uint256 upperExclusive
    ) private pure returns (uint256 result) {
        (result, ) = _nextUniform(purpose, flightId, seed, counter, upperExclusive);
    }

    function _computeInitialSeats(
        bytes32 flightId,
        bytes32 seatSeed,
        uint16 paddedCapacity,
        uint16 passengerCount
    ) private pure returns (uint16[] memory assigned) {
        uint16[] memory pool = new uint16[](paddedCapacity);
        for (uint16 i = 0; i < paddedCapacity; i++) {
            pool[i] = i;
        }
        uint256 counter = 0;
        for (uint256 i = paddedCapacity - 1; i > 0; i--) {
            uint256 j;
            (j, counter) = _nextUniform(PURPOSE_SEAT_SHUFFLE, flightId, seatSeed, counter, i + 1);
            uint16 tmp = pool[i];
            pool[i] = pool[j];
            pool[j] = tmp;
        }
        assigned = new uint16[](passengerCount);
        for (uint256 i = 0; i < passengerCount; i++) {
            assigned[i] = pool[i];
        }
    }

    function _computeSortedSeatMappingCommitment(
        bytes32[] calldata pseudonyms,
        uint16[] calldata seatIndices
    ) private pure returns (bytes32) {
        uint256 n = pseudonyms.length;
        bytes32[] memory p = new bytes32[](n);
        uint16[] memory s = new uint16[](n);
        for (uint256 i = 0; i < n; i++) {
            p[i] = pseudonyms[i];
            s[i] = seatIndices[i];
        }
        for (uint256 i = 0; i < n; i++) {
            for (uint256 j = i + 1; j < n; j++) {
                if (s[j] < s[i] || (s[j] == s[i] && p[j] < p[i])) {
                    (s[i], s[j]) = (s[j], s[i]);
                    (p[i], p[j]) = (p[j], p[i]);
                }
            }
        }
        return keccak256(abi.encode(p, s));
    }

    function _sortBytes32(bytes32[] calldata arr) private pure returns (bytes32[] memory out) {
        uint256 n = arr.length;
        out = new bytes32[](n);
        for (uint256 i = 0; i < n; i++) out[i] = arr[i];
        for (uint256 i = 0; i < n; i++) {
            for (uint256 j = i + 1; j < n; j++) {
                if (out[j] < out[i]) {
                    (out[i], out[j]) = (out[j], out[i]);
                }
            }
        }
    }
}
