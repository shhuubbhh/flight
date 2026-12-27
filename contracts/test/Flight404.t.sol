// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import { Test } from "forge-std/Test.sol";
import { Flight404 } from "../src/Flight404.sol";
import { MockEntropyV2 } from "../src/MockEntropyV2.sol";

contract Flight404Test is Test {
    Flight404 game;
    MockEntropyV2 mockEntropy;
    address provider = address(0xBEEF);
    address relayer = address(0xCAFE);
    bytes32 flightId = keccak256(abi.encodePacked("flight-test-1"));

    function setUp() public {
        mockEntropy = new MockEntropyV2(provider);
        game = new Flight404(address(mockEntropy), relayer);
        vm.deal(relayer, 10 ether);
    }

    function _makeRoster(uint256 count) internal view returns (bytes32[] memory sorted) {
        sorted = new bytes32[](count);
        for (uint256 i = 0; i < count; i++) {
            sorted[i] = keccak256(abi.encodePacked("FLIGHT404_PID", flightId, i));
        }
        for (uint256 i = 0; i < count; i++) {
            for (uint256 j = i + 1; j < count; j++) {
                if (sorted[j] < sorted[i]) {
                    (sorted[i], sorted[j]) = (sorted[j], sorted[i]);
                }
            }
        }
    }

    function test_FullLifecycleAndFairnessConstraints() public {
        uint256 fee = mockEntropy.getFeeV2();
        bytes32[] memory roster = _makeRoster(6);

        vm.startPrank(relayer);
        game.createFlight(flightId, 12, 2);
        game.commitPassengerRoster(flightId, roster);
        uint64 seatSeq = game.requestSeatRandomness{ value: fee }(flightId);
        vm.stopPrank();

        // Fulfill seat seed
        bytes32 seatSeed = bytes32(uint256(0x1111));
        mockEntropy.fulfill(seatSeq, seatSeed);

        // Duplicate callback cannot overwrite accepted seed
        mockEntropy.fulfill(seatSeq, bytes32(uint256(0x9999)));
        (, bytes32 storedSeatSeed, , , , ) = game.getFlightRandomness(flightId);
        assertEq(storedSeatSeed, seatSeed);

        // Simulate deterministic seat indices check by calling invalid indices first
        uint16[] memory badSeats = new uint16[](6);
        for (uint16 i = 0; i < 6; i++) badSeats[i] = i;
        vm.expectRevert(Flight404.SeatMappingMismatch.selector);
        game.finalizeSeatAssignment(flightId, roster, badSeats);

        // Reference vector shared with the TypeScript deterministic sampler.
        uint16[6] memory expected = [uint16(7), 0, 3, 8, 11, 9];
        uint16[] memory seats = new uint16[](6);
        for (uint256 i = 0; i < 6; i++) seats[i] = expected[i];
        game.finalizeSeatAssignment(flightId, roster, seats);
        for (uint256 i = 0; i < 6; i++) {
            for (uint256 j = i + 1; j < 6; j++) {
                if (seats[i] > seats[j]) {
                    (seats[i], seats[j]) = (seats[j], seats[i]);
                    (roster[i], roster[j]) = (roster[j], roster[i]);
                }
            }
        }
        vm.startPrank(relayer);
        game.commitFinalSeatMapping(flightId, roster, seats);
        uint64 flightSeq = game.requestFlightRandomness{ value: fee }(flightId);
        vm.stopPrank();
        mockEntropy.fulfill(flightSeq, bytes32(uint256(0x2222)));
        game.finalizeFlightConfiguration(flightId, 10);

        Flight404.FlightRecord memory rec = game.getFlight(flightId);
        assertEq(rec.flightDurationSec, 15);
        assertEq(rec.earliestWinnerRequestTime, block.timestamp + 25);
        vm.prank(relayer);
        vm.expectRevert(abi.encodeWithSelector(
            Flight404.TooEarlyForWinners.selector, uint64(block.timestamp), rec.earliestWinnerRequestTime
        ));
        game.requestWinnerRandomness{ value: fee }(flightId);
    }

    function test_UnauthorizedCreation() public {
        uint256 fee = mockEntropy.getFeeV2();
        bytes32[] memory roster = _makeRoster(6);

        vm.startPrank(relayer);
        game.createFlight(flightId, 12, 2);
        game.commitPassengerRoster(flightId, roster);
        game.requestSeatRandomness{ value: fee }(flightId);
        vm.stopPrank();

        // Verify caller authorization
        vm.expectRevert(Flight404.NotAuthorized.selector);
        game.createFlight(keccak256("other"), 12, 2);
    }

    function test_TimeoutCancellation() public {
        uint256 fee = mockEntropy.getFeeV2();
        bytes32[] memory roster = _makeRoster(6);

        vm.startPrank(relayer);
        game.createFlight(flightId, 12, 2);
        game.commitPassengerRoster(flightId, roster);
        game.requestSeatRandomness{ value: fee }(flightId);
        vm.stopPrank();

        vm.expectRevert(Flight404.CancelNotAllowedYet.selector);
        game.cancelTimedOutFlight(flightId);

        vm.warp(block.timestamp + 1801);
        game.cancelTimedOutFlight(flightId);
        Flight404.FlightRecord memory rec = game.getFlight(flightId);
        assertEq(uint8(rec.status), uint8(Flight404.FlightStatus.CANCELLED));
    }

    function testFuzz_CreateFlightRejectsInvalidConfig(uint16 capacity, uint16 survivors) public {
        vm.assume(
            capacity != 12 &&
            capacity != 24 &&
            capacity != 36 &&
            capacity != 60 &&
            capacity != 100
        );
        vm.prank(relayer);
        vm.expectRevert(Flight404.InvalidConfiguration.selector);
        game.createFlight(keccak256(abi.encode(capacity, survivors)), capacity, survivors);
    }
}
