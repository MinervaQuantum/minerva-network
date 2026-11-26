// SPDX-License-Identifier: MIT
pragma solidity 0.8.24;

/// @title MinervaTestCollectible
/// @notice Minimal ERC-721 (with ERC-165 and Enumerable-style owner lookup) for exercising wallet
///         collectible flows on the Minerva testnet. Metadata is an inline data: URI so no
///         off-chain host is needed.
contract MinervaTestCollectible {
    string public constant name = "Minerva Test Collectible";
    string public constant symbol = "MTC";

    address public immutable minter;
    uint256 public nextId = 1;

    mapping(uint256 => address) private _ownerOf;
    mapping(address => uint256) public balanceOf;
    mapping(uint256 => address) public getApproved;
    mapping(address => mapping(address => bool)) public isApprovedForAll;
    mapping(address => uint256[]) private _owned;
    mapping(uint256 => uint256) private _ownedIndex;

    event Transfer(address indexed from, address indexed to, uint256 indexed tokenId);
    event Approval(address indexed owner, address indexed approved, uint256 indexed tokenId);
    event ApprovalForAll(address indexed owner, address indexed operator, bool approved);

    error NotMinter();
    error NotOwner();
    error NotAuthorized();
    error WrongFrom();
    error ZeroAddress();
    error Nonexistent();

    constructor() {
        minter = msg.sender;
    }

    function supportsInterface(bytes4 interfaceId) external pure returns (bool) {
        return interfaceId == 0x01ffc9a7 || interfaceId == 0x80ac58cd || interfaceId == 0x5b5e139f || interfaceId == 0x780e9d63;
    }

    function ownerOf(uint256 tokenId) public view returns (address) {
        address owner = _ownerOf[tokenId];
        if (owner == address(0)) revert Nonexistent();
        return owner;
    }

    function tokenOfOwnerByIndex(address owner, uint256 index) external view returns (uint256) {
        return _owned[owner][index];
    }

    function totalSupply() external view returns (uint256) {
        return nextId - 1;
    }

    function tokenURI(uint256 tokenId) external view returns (string memory) {
        ownerOf(tokenId);
        string memory id = _toString(tokenId);
        return string.concat(
            "data:application/json;utf8,",
            '{"name":"Minerva Test Collectible #', id,
            '","description":"Testnet collectible for Minerva Wallet. No value.",',
            '"image":"data:image/svg+xml;utf8,',
            "<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 240 240'>",
            "<rect width='240' height='240' fill='%2306071a'/>",
            "<circle cx='120' cy='120' r='70' fill='none' stroke='%23e1e5fb' stroke-width='6'/>",
            "<text x='120' y='132' font-family='monospace' font-size='34' text-anchor='middle' fill='%23e1e5fb'>%23", id, "</text>",
            "</svg>",
            '","attributes":[{"trait_type":"Network","value":"Minerva Testnet"},{"trait_type":"Id","value":', id, "}]}"
        );
    }

    function mint(address to) external returns (uint256 tokenId) {
        if (msg.sender != minter) revert NotMinter();
        if (to == address(0)) revert ZeroAddress();
        tokenId = nextId++;
        _add(to, tokenId);
        emit Transfer(address(0), to, tokenId);
    }

    function approve(address to, uint256 tokenId) external {
        address owner = ownerOf(tokenId);
        if (msg.sender != owner && !isApprovedForAll[owner][msg.sender]) revert NotAuthorized();
        getApproved[tokenId] = to;
        emit Approval(owner, to, tokenId);
    }

    function setApprovalForAll(address operator, bool approved) external {
        isApprovedForAll[msg.sender][operator] = approved;
        emit ApprovalForAll(msg.sender, operator, approved);
    }

    function transferFrom(address from, address to, uint256 tokenId) public {
        address owner = ownerOf(tokenId);
        if (owner != from) revert WrongFrom();
        if (to == address(0)) revert ZeroAddress();
        if (msg.sender != owner && msg.sender != getApproved[tokenId] && !isApprovedForAll[owner][msg.sender]) revert NotAuthorized();
        delete getApproved[tokenId];
        _remove(from, tokenId);
        _add(to, tokenId);
        emit Transfer(from, to, tokenId);
    }

    function safeTransferFrom(address from, address to, uint256 tokenId) external {
        transferFrom(from, to, tokenId);
        _checkReceiver(from, to, tokenId, "");
    }

    function safeTransferFrom(address from, address to, uint256 tokenId, bytes calldata data) external {
        transferFrom(from, to, tokenId);
        _checkReceiver(from, to, tokenId, data);
    }

    function _checkReceiver(address from, address to, uint256 tokenId, bytes memory data) internal {
        if (to.code.length == 0) return;
        (bool ok, bytes memory ret) = to.call(abi.encodeWithSelector(0x150b7a02, msg.sender, from, tokenId, data));
        if (!ok || ret.length < 32 || bytes4(ret) != bytes4(0x150b7a02)) revert NotAuthorized();
    }

    function _add(address to, uint256 tokenId) internal {
        _ownerOf[tokenId] = to;
        _ownedIndex[tokenId] = _owned[to].length;
        _owned[to].push(tokenId);
        balanceOf[to] += 1;
    }

    function _remove(address from, uint256 tokenId) internal {
        uint256[] storage list = _owned[from];
        uint256 index = _ownedIndex[tokenId];
        uint256 last = list[list.length - 1];
        list[index] = last;
        _ownedIndex[last] = index;
        list.pop();
        delete _ownedIndex[tokenId];
        delete _ownerOf[tokenId];
        balanceOf[from] -= 1;
    }

    function _toString(uint256 value) internal pure returns (string memory) {
        if (value == 0) return "0";
        uint256 temp = value;
        uint256 digits;
        while (temp != 0) {
            digits++;
            temp /= 10;
        }
        bytes memory buffer = new bytes(digits);
        while (value != 0) {
            digits -= 1;
            buffer[digits] = bytes1(uint8(48 + (value % 10)));
            value /= 10;
        }
        return string(buffer);
    }
}
