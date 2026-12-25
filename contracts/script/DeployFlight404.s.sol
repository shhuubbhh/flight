// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import { Script, console2 } from "forge-std/Script.sol";
import { Flight404 } from "../src/Flight404.sol";

/**
 * Deploy Flight404 to Base Sepolia (or any Pyth Entropy V2 supported EVM chain):
 *   forge script script/DeployFlight404.s.sol:DeployFlight404 \
 *     --rpc-url $RPC_URL --broadcast --verify
 */
contract DeployFlight404 is Script {
    // Verified official Base Sepolia Pyth Entropy V2 address
    address constant DEFAULT_BASE_SEPOLIA_ENTROPY = 0x41c9e39574F40Ad34c79f1C99B66A45eFB830d4c;

    function run() external {
        uint256 deployerKey = vm.envUint("RELAYER_PRIVATE_KEY");
        address entropyAddr = vm.envOr("PYTH_ENTROPY_ADDRESS", DEFAULT_BASE_SEPOLIA_ENTROPY);
        address relayerAddr = vm.envOr("RELAYER_ADDRESS", vm.addr(deployerKey));

        vm.startBroadcast(deployerKey);
        Flight404 flight404 = new Flight404(entropyAddr, relayerAddr);
        vm.stopBroadcast();

        console2.log("Flight404 deployed at:", address(flight404));
        console2.log("Entropy V2 address:", entropyAddr);
        console2.log("Relayer address:", relayerAddr);
    }
}
