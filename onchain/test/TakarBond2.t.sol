// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {Test} from "forge-std/Test.sol";
import {TakarBond2} from "../src/TakarBond2.sol";
import {IERC20} from "../src/TakarSettle.sol";
import {MockUSDC3} from "./TakarSettle3.t.sol";

/// Permissionless claims: anyone files with a bond; a verifier must endorse; a false claim costs its filer.
contract TakarBond2Test is Test {
    MockUSDC3 usdc;
    TakarBond2 b;
    address v1 = address(0xA1);
    address v2 = address(0xA2);
    address op = address(0x0E);
    address anyone = address(0xF11E);
    uint64 constant MINER = 6194;
    uint64 constant W = 1 days;
    uint96 constant CB = 2e5;

    function setUp() public {
        usdc = new MockUSDC3();
        address[] memory vs = new address[](2);
        (vs[0], vs[1]) = (v1, v2);
        b = new TakarBond2(IERC20(address(usdc)), vs, W, 7 days, CB);
        usdc.mint(op, 10e6); usdc.mint(anyone, 1e6);
        vm.prank(op); usdc.approve(address(b), type(uint256).max);
        vm.prank(anyone); usdc.approve(address(b), type(uint256).max);
        vm.prank(op); b.stake(MINER, 5e6);
    }

    function _file() internal returns (uint256) { vm.prank(anyone); return b.claim(MINER, "sig", 1e6, anyone, "chain says otherwise"); }

    function test_anyoneFilesWithABond_paysOnceAVerifierEndorses() public {
        uint256 id = _file();
        assertEq(usdc.balanceOf(anyone), 1e6 - CB);
        vm.warp(block.timestamp + W);
        vm.expectRevert("needs a verifier's endorsement"); b.execute(id);
        vm.prank(v1); b.approve(id);
        b.execute(id);
        assertEq(usdc.balanceOf(anyone), 1e6 - CB + 1e6 + CB, "paid, and the filer bond came back");
    }

    function test_falseClaimContestedAndDropped_bondGoesToOperator() public {
        uint256 id = _file();
        vm.prank(op); b.contest(id);
        vm.warp(block.timestamp + W);
        b.drop(id);
        assertEq(usdc.balanceOf(op), 5e6 + CB, "operator keeps its stake and takes the filer's bond");
        (, uint96 amount, uint96 reserved,) = b.bonds(MINER);
        assertEq(amount, 5e6); assertEq(reserved, 0);
    }

    function test_unendorsedClaimLapses_bondReturned() public {
        uint256 id = _file();
        vm.warp(block.timestamp + W);
        vm.expectRevert("cannot drop"); b.drop(id);
        vm.warp(block.timestamp + W);
        b.drop(id);
        assertEq(usdc.balanceOf(anyone), 1e6, "not proven false, so the bond comes back");
    }

    function test_verifierFilesWithoutBond() public {
        vm.prank(v1); uint256 id = b.claim(MINER, "sig2", 1e6, anyone, "desk");
        assertEq(usdc.balanceOf(address(b)), 5e6);
        vm.warp(block.timestamp + W);
        b.execute(id);
        assertEq(usdc.balanceOf(anyone), 2e6);
    }

    function test_filerWithoutFundsCannotClaim() public {
        address broke = address(0xB0);
        vm.prank(broke); vm.expectRevert(); b.claim(MINER, "sig3", 1e6, broke, "");
    }
}
