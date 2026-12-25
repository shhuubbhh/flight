// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

/**
 * @title IEntropyConsumer
 * @notice Matches @pythnetwork/entropy-sdk-solidity/IEntropyConsumer.sol callback authorization.
 */
abstract contract IEntropyConsumer {
    function _entropyCallback(
        uint64 sequence,
        address provider,
        bytes32 randomNumber
    ) external {
        address entropy = getEntropy();
        require(entropy != address(0), "Entropy address not set");
        require(msg.sender == entropy, "Only Entropy can call");
        entropyCallback(sequence, provider, randomNumber);
    }

    function getEntropy() internal view virtual returns (address);

    function entropyCallback(
        uint64 sequence,
        address provider,
        bytes32 randomNumber
    ) internal virtual;
}
