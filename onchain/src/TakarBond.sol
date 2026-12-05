// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {IERC20} from "./TakarSettle.sol";

/// @title TakarBond: a Telegraph miner's operator stakes tokens behind the answers that miner sells.
/// When an answer is proven wrong against the chain, the buyer of that answer is paid from the stake.
/// @notice How a claim works:
///  - a verifier (Takar's desk, or another operator on the panel) files a claim against a miner id,
///    naming the Telegraph signal it rests on, the amount, and who bought the wrong answer;
///  - the claimed amount is reserved at once, so the operator cannot withdraw it while the claim is open;
///  - if the operator does not contest within `window`, anyone may execute the claim and the buyer is paid;
///  - if the operator contests, the claim pays only when EVERY verifier has approved it before
///    `window` more seconds pass; otherwise anyone may drop it and the reserve is released.
///    One operator's verifier can never slash a contested bond alone.
/// Exits are delayed: after `requestUnbond`, the stake stays slashable for `unbondDelay`, so an operator
/// cannot see a claim coming and leave first (the EigenLayer withdrawal-delay rule).
/// Rules the contract enforces: one operator per miner id; a signal is claimed at most once;
/// a claim never exceeds the stake that is not already reserved; slashed tokens go only to the
/// beneficiary named in the claim; verifiers are fixed at deploy.
/// @dev Testnet code, not audited.
contract TakarBond {
    enum Status { Open, Contested, Paid, Dropped }

    struct Bond {
        address operator;
        uint96 amount; // staked, including what is reserved
        uint96 reserved; // held for open claims
        uint64 unlockAt; // 0 = not unbonding
    }

    struct Claim {
        uint64 minerId;
        address by;
        address beneficiary;
        uint96 amount;
        uint64 deadline; // contest deadline while Open; approval deadline once Contested
        Status status;
        uint8 approvals;
        bytes32 signal;
        string evidence;
    }

    IERC20 public immutable token;
    uint64 public immutable window;
    uint64 public immutable unbondDelay;
    address[] public verifiers;
    mapping(address => bool) public isVerifier;
    mapping(uint64 => Bond) public bonds;
    mapping(bytes32 => bool) public claimedSignal;
    Claim[] internal claims;
    mapping(uint256 => mapping(address => bool)) public approved;

    event Staked(uint64 indexed minerId, address indexed operator, uint96 amount, uint96 total);
    event UnbondRequested(uint64 indexed minerId, uint64 unlockAt);
    event Withdrawn(uint64 indexed minerId, address indexed operator, uint96 amount);
    event Claimed(uint256 indexed id, uint64 indexed minerId, address indexed by, bytes32 signal, uint96 amount, address beneficiary, string evidence);
    event Contested(uint256 indexed id, uint64 deadline);
    event Approved(uint256 indexed id, address indexed by, uint8 approvals);
    event Slashed(uint256 indexed id, uint64 indexed minerId, address indexed beneficiary, uint96 amount);
    event Dropped(uint256 indexed id);

    constructor(IERC20 token_, address[] memory verifiers_, uint64 window_, uint64 unbondDelay_) {
        require(verifiers_.length >= 2, "two verifiers at least");
        require(unbondDelay_ >= 2 * window_, "unbond delay must cover a contested claim");
        for (uint256 i; i < verifiers_.length; i++) {
            require(verifiers_[i] != address(0) && !isVerifier[verifiers_[i]], "bad verifier");
            isVerifier[verifiers_[i]] = true;
        }
        (token, verifiers, window, unbondDelay) = (token_, verifiers_, window_, unbondDelay_);
    }

    modifier onlyVerifier() { require(isVerifier[msg.sender], "not a verifier"); _; }

    function stake(uint64 minerId, uint96 amount) external {
        Bond storage b = bonds[minerId];
        require(amount > 0, "zero");
        if (b.operator == address(0)) b.operator = msg.sender;
        require(b.operator == msg.sender, "another operator holds this miner id");
        require(token.transferFrom(msg.sender, address(this), amount), "transfer");
        b.amount += amount;
        b.unlockAt = 0; // staking again cancels a pending exit
        emit Staked(minerId, msg.sender, amount, b.amount);
    }

    function requestUnbond(uint64 minerId) external {
        Bond storage b = bonds[minerId];
        require(b.operator == msg.sender, "not the operator");
        b.unlockAt = uint64(block.timestamp) + unbondDelay;
        emit UnbondRequested(minerId, b.unlockAt);
    }

    /// Takes out everything not reserved by an open claim. The operator keeps the miner id.
    function withdraw(uint64 minerId) external {
        Bond storage b = bonds[minerId];
        require(b.operator == msg.sender, "not the operator");
        require(b.unlockAt != 0 && block.timestamp >= b.unlockAt, "still bonded");
        uint96 free = b.amount - b.reserved;
        b.amount = b.reserved;
        b.unlockAt = 0;
        require(token.transfer(msg.sender, free), "transfer");
        emit Withdrawn(minerId, msg.sender, free);
    }

    function claim(uint64 minerId, bytes32 signal, uint96 amount, address beneficiary, string calldata evidence)
        external onlyVerifier returns (uint256 id)
    {
        Bond storage b = bonds[minerId];
        require(signal != bytes32(0) && !claimedSignal[signal], "signal missing or already claimed");
        require(amount > 0 && amount <= b.amount - b.reserved, "amount exceeds the free stake");
        require(beneficiary != address(0) && beneficiary != b.operator, "bad beneficiary");
        claimedSignal[signal] = true;
        b.reserved += amount;
        id = claims.length;
        claims.push(Claim(minerId, msg.sender, beneficiary, amount, uint64(block.timestamp) + window, Status.Open, 1, signal, evidence));
        approved[id][msg.sender] = true;
        emit Claimed(id, minerId, msg.sender, signal, amount, beneficiary, evidence);
    }

    function contest(uint256 id) external {
        Claim storage c = claims[id];
        require(bonds[c.minerId].operator == msg.sender, "not the operator");
        require(c.status == Status.Open && block.timestamp < c.deadline, "too late to contest");
        c.status = Status.Contested;
        c.deadline = uint64(block.timestamp) + window;
        emit Contested(id, c.deadline);
    }

    function approve(uint256 id) external onlyVerifier {
        Claim storage c = claims[id];
        require(c.status == Status.Open || c.status == Status.Contested, "closed");
        require(block.timestamp < c.deadline || c.status == Status.Open, "approval window over");
        require(!approved[id][msg.sender], "already approved");
        approved[id][msg.sender] = true;
        c.approvals++;
        emit Approved(id, msg.sender, c.approvals);
    }

    /// Pays the beneficiary: an uncontested claim after its window, a contested one once every verifier approved.
    function execute(uint256 id) external {
        Claim storage c = claims[id];
        if (c.status == Status.Open) require(block.timestamp >= c.deadline, "contest window open");
        else require(c.status == Status.Contested && c.approvals == verifiers.length, "needs every verifier");
        c.status = Status.Paid;
        Bond storage b = bonds[c.minerId];
        b.reserved -= c.amount;
        b.amount -= c.amount;
        require(token.transfer(c.beneficiary, c.amount), "transfer");
        emit Slashed(id, c.minerId, c.beneficiary, c.amount);
    }

    /// Releases the reserve of a contested claim that did not get every verifier in time.
    function drop(uint256 id) external {
        Claim storage c = claims[id];
        require(c.status == Status.Contested && block.timestamp >= c.deadline && c.approvals < verifiers.length, "cannot drop");
        c.status = Status.Dropped;
        bonds[c.minerId].reserved -= c.amount;
        emit Dropped(id);
    }

    function getClaim(uint256 id) external view returns (Claim memory) { return claims[id]; }
    function claimCount() external view returns (uint256) { return claims.length; }
    function verifierCount() external view returns (uint256) { return verifiers.length; }
}
