// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {Test} from "forge-std/Test.sol";
import {TakarBond} from "../src/TakarBond.sol";
import {IERC20} from "../src/TakarSettle.sol";
import {MockUSDC3} from "./TakarSettle3.t.sol";

contract TakarBondTest is Test {
    MockUSDC3 usdc;
    TakarBond b;
    address v1 = address(0xA1); // Takar's desk
    address v2 = address(0xA2); // the outside seat
    address op = address(0x0E);
    address buyer = address(0xB0B);
    uint64 constant MINER = 6255;
    uint64 constant W = 1 days;

    function setUp() public {
        usdc = new MockUSDC3();
        address[] memory vs = new address[](2);
        (vs[0], vs[1]) = (v1, v2);
        b = new TakarBond(IERC20(address(usdc)), vs, W, 7 days);
        usdc.mint(op, 10e6);
        vm.prank(op); usdc.approve(address(b), type(uint256).max);
        vm.prank(op); b.stake(MINER, 5e6);
    }

    function _claim(bytes32 sig, uint96 amt) internal returns (uint256) {
        vm.prank(v1);
        return b.claim(MINER, sig, amt, buyer, "32 ETH reported, chain says 314 ETH");
    }

    function test_uncontestedClaimPaysTheBuyerAfterTheWindow() public {
        uint256 id = _claim("s1", 1e6);
        vm.expectRevert("contest window open"); b.execute(id);
        vm.warp(block.timestamp + W);
        b.execute(id); // anyone
        assertEq(usdc.balanceOf(buyer), 1e6);
        (, uint96 amount, uint96 reserved,) = b.bonds(MINER);
        assertEq(amount, 4e6); assertEq(reserved, 0);
    }

    function test_oneVerifierCannotSlashAContestedBond() public {
        uint256 id = _claim("s1", 1e6);
        vm.prank(op); b.contest(id);
        vm.warp(block.timestamp + W);
        vm.expectRevert("needs every verifier"); b.execute(id);
        b.drop(id);
        (, uint96 amount, uint96 reserved,) = b.bonds(MINER);
        assertEq(amount, 5e6); assertEq(reserved, 0);
        assertEq(usdc.balanceOf(buyer), 0);
    }

    function test_contestedClaimPaysWhenEveryVerifierApproves() public {
        uint256 id = _claim("s1", 2e6);
        vm.prank(op); b.contest(id);
        vm.prank(v2); b.approve(id);
        vm.expectRevert("cannot drop"); b.drop(id);
        b.execute(id);
        assertEq(usdc.balanceOf(buyer), 2e6);
    }

    function test_lateApprovalDoesNotCount() public {
        uint256 id = _claim("s1", 1e6);
        vm.prank(op); b.contest(id);
        vm.warp(block.timestamp + W);
        vm.prank(v2); vm.expectRevert("approval window over"); b.approve(id);
    }

    function test_rules() public {
        _claim("s1", 1e6);
        vm.prank(v2); vm.expectRevert("signal missing or already claimed"); b.claim(MINER, "s1", 1e6, buyer, "");
        vm.prank(v2); vm.expectRevert("amount exceeds the free stake"); b.claim(MINER, "s2", 5e6, buyer, "");
        vm.prank(v2); vm.expectRevert("bad beneficiary"); b.claim(MINER, "s2", 1e6, op, "");
        vm.prank(buyer); vm.expectRevert("not a verifier"); b.claim(MINER, "s3", 1e6, buyer, "");
        vm.prank(buyer); vm.expectRevert("another operator holds this miner id"); b.stake(MINER, 1);
        vm.prank(op); vm.expectRevert("too late to contest");
        vm.warp(block.timestamp + W); b.contest(0);
    }

    function test_exitIsDelayedAndOpenClaimsStayReserved() public {
        vm.prank(op); vm.expectRevert("still bonded"); b.withdraw(MINER);
        vm.prank(op); b.requestUnbond(MINER);
        uint256 id = _claim("s1", 1e6); // still slashable while unbonding
        vm.prank(op); b.contest(id);
        vm.warp(block.timestamp + 7 days);
        vm.prank(op); b.withdraw(MINER);
        assertEq(usdc.balanceOf(op), 5e6 + 4e6); // the 1e6 under claim stays
        vm.prank(v2); vm.expectRevert("approval window over"); b.approve(id);
        b.drop(id);
        (, uint96 amount, uint96 reserved,) = b.bonds(MINER);
        assertEq(amount, 1e6); assertEq(reserved, 0);
    }

    function test_constructorGuards() public {
        address[] memory one = new address[](1); one[0] = v1;
        vm.expectRevert("two verifiers at least"); new TakarBond(IERC20(address(usdc)), one, W, 7 days);
        address[] memory vs = new address[](2); (vs[0], vs[1]) = (v1, v2);
        vm.expectRevert("unbond delay must cover a contested claim"); new TakarBond(IERC20(address(usdc)), vs, W, W);
    }
}
