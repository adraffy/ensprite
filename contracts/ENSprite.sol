// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

import {ERC721} from "solady/tokens/ERC721.sol";
import {LibRLP} from "solady/utils/LibRLP.sol";
import {LibString} from "solady/utils/LibString.sol";
import {FastBase64} from "./FastBase64.sol";
import {SpriteCodec} from "./SpriteCodec.sol";

/// @title ENSprite
/// @notice Pixel art NFTs, stored and drawn on-chain, made to be ENS avatars:
/// `eip155:1/erc721:<this contract>/<token id>`.
/// @dev Free to mint, no owner, no upgrades. A token's holder can redraw it, so an avatar can change without touching the
/// name's records.
contract ENSprite is ERC721 {
    /// @dev Only the token's owner can redraw it (approved operators, eg. marketplaces, can't).
    error NotTokenOwner();
    /// @dev Storing the sprite failed (it's over the contract size limit).
    error StoreFailed();

    /// @dev ERC-4906: tells marketplaces to refresh.
    event MetadataUpdate(uint256 _tokenId);

    /// @notice How many tokens there are: their ids are 1 to `totalSupply`.
    uint128 public totalSupply;
    /// @dev A sprite is stored as the code of a contract this one creates. Its address follows from the nonce it was
    /// created with, which is all a token has to remember (in the 96 bits next to its owner).
    uint128 private _nonce;

    function name() public pure override returns (string memory) {
        return "ENSprite";
    }

    function symbol() public pure override returns (string memory) {
        return "SPRITE";
    }

    /// @notice Mint a sprite.
    /// @param to Who gets it: for an avatar, the address the ENS name resolves to.
    /// @param data The encoded sprite, see docs/format.md.
    function mint(address to, bytes calldata data) external returns (uint256 id) {
        id = ++totalSupply;
        _mintAndSetExtraDataUnchecked(to, id, _store(data));
    }

    /// @notice Redraw a sprite you own.
    function update(uint256 id, bytes calldata data) external {
        if (ownerOf(id) != msg.sender) revert NotTokenOwner();
        _setExtraData(id, _store(data));
        emit MetadataUpdate(id);
    }

    /// @notice A token's encoded sprite.
    function spriteOf(uint256 id) public view returns (bytes memory data) {
        if (!_exists(id)) revert TokenDoesNotExist();
        address store = LibRLP.computeAddress(address(this), _getExtraData(id));
        /// @solidity memory-safe-assembly
        assembly {
            data := mload(0x40)
            let size := sub(extcodesize(store), 1)
            mstore(data, size)
            extcodecopy(store, add(data, 32), 1, size)
            mstore(add(add(data, 32), size), 0)
            mstore(0x40, and(add(add(data, size), 95), not(31)))
        }
    }

    /// @notice A token's image.
    function svgOf(uint256 id) external view returns (string memory) {
        return SpriteCodec.toSVG(spriteOf(id));
    }

    /// @notice Draw any encoded sprite, exactly as its token would be. Reverts if it can't be minted.
    function render(bytes calldata data) external pure returns (string memory) {
        return SpriteCodec.toSVG(data);
    }

    /// @inheritdoc ERC721
    function tokenURI(uint256 id) public view override returns (string memory) {
        bytes memory data = spriteOf(id);
        (uint256 size, uint256 colors,) = SpriteCodec.header(data);
        string memory n = LibString.toString(size);
        return string(
            abi.encodePacked(
                "data:application/json;base64,",
                FastBase64.encode(
                    abi.encodePacked(
                        '{"name":"ENSprite #',
                        LibString.toString(id),
                        '","description":"Pixel art, stored and drawn on-chain.","image":"data:image/svg+xml;base64,',
                        FastBase64.encode(bytes(SpriteCodec.toSVG(data))),
                        '","attributes":[{"trait_type":"Size","value":"',
                        string.concat(n, "x", n),
                        '"},{"trait_type":"Colors","value":',
                        LibString.toString(colors),
                        "}]}"
                    )
                )
            )
        );
    }

    /// @notice The tokens `owner` has among ids `start` to `start + count - 1`. For `eth_call`: there's no index on-chain,
    /// this looks at every id in the range.
    function tokensOf(address owner, uint256 start, uint256 count) external view returns (uint256[] memory ids) {
        uint256 end = start + count;
        if (end > uint256(totalSupply) + 1) end = uint256(totalSupply) + 1;
        ids = new uint256[](end > start ? end - start : 0);
        uint256 found;
        for (uint256 id = start; id < end; ++id) {
            if (_ownerOf(id) == owner) ids[found++] = id;
        }
        /// @solidity memory-safe-assembly
        assembly { mstore(ids, found) }
    }

    /// @inheritdoc ERC721
    function supportsInterface(bytes4 id) public view override returns (bool) {
        return id == 0x49064906 || super.supportsInterface(id);
    }

    /// @dev Store a sprite as a contract's code (after a STOP, so it can't be called), and return its nonce.
    function _store(bytes calldata data) private returns (uint96) {
        SpriteCodec.header(data);
        bytes memory init = abi.encodePacked(hex"61", uint16(data.length + 1), hex"80600a3d393df300", data);
        address store;
        /// @solidity memory-safe-assembly
        assembly { store := create(0, add(init, 32), mload(init)) }
        if (store == address(0)) revert StoreFailed();
        return uint96(++_nonce);
    }
}
