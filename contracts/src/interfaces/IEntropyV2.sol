// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

/**
 * @title IEntropyV2
 * @notice Minimal interface matching @pythnetwork/entropy-sdk-solidity/IEntropyV2.sol
 *         for local compilation without requiring lib/ git submodules.
 *         Switch import to @pythnetwork/entropy-sdk-solidity/IEntropyV2.sol when installing via forge.
 */
interface IEntropyV2 {
    function getDefaultProvider() external view returns (address provider);
    function getFeeV2() external view returns (uint128 feeAmount);
    function getFeeV2(uint32 gasLimit) external view returns (uint128 feeAmount);
    function requestV2() external payable returns (uint64 assignedSequenceNumber);
    function requestV2(uint32 gasLimit) external payable returns (uint64 assignedSequenceNumber);
    function requestV2(address provider, uint32 gasLimit) external payable returns (uint64 assignedSequenceNumber);
    function requestV2(address provider, bytes32 userRandomNumber, uint32 gasLimit) external payable returns (uint64 assignedSequenceNumber);
}
