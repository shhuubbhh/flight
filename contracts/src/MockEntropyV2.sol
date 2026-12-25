// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import { IEntropyV2 } from "./interfaces/IEntropyV2.sol";
import { IEntropyConsumer } from "./interfaces/IEntropyConsumer.sol";

/**
 * @title MockEntropyV2
 * @notice Local Foundry test double for Pyth Entropy V2. NEVER deploy to production.
 */
contract MockEntropyV2 is IEntropyV2 {
    address public defaultProvider;
    uint128 public feeAmount = 0.000015 ether;
    uint64 public nextSequence = 1;

    struct Pending {
        address consumer;
        address provider;
        bool exists;
    }

    mapping(uint64 => Pending) public pendings;

    constructor(address _provider) {
        defaultProvider = _provider;
    }

    function getDefaultProvider() external view override returns (address) {
        return defaultProvider;
    }

    function getFeeV2() external view override returns (uint128) {
        return feeAmount;
    }

    function getFeeV2(uint32) external view override returns (uint128) {
        return feeAmount;
    }

    function requestV2() external payable override returns (uint64 assignedSequenceNumber) {
        return _request(defaultProvider);
    }

    function requestV2(uint32) external payable override returns (uint64 assignedSequenceNumber) {
        return _request(defaultProvider);
    }

    function requestV2(address provider, uint32) external payable override returns (uint64 assignedSequenceNumber) {
        return _request(provider);
    }

    function requestV2(address provider, bytes32, uint32) external payable override returns (uint64 assignedSequenceNumber) {
        return _request(provider);
    }

    function _request(address provider) private returns (uint64 seq) {
        require(msg.value >= feeAmount, "Insufficient fee");
        seq = nextSequence++;
        pendings[seq] = Pending({ consumer: msg.sender, provider: provider, exists: true });
    }

    function fulfill(uint64 seq, bytes32 randomNumber) external {
        Pending memory p = pendings[seq];
        require(p.exists, "Unknown sequence");
        IEntropyConsumer(p.consumer)._entropyCallback(seq, p.provider, randomNumber);
    }
}
