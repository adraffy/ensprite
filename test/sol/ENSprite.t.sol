// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

import {Test, console} from "forge-std/Test.sol";
import {ERC721} from "solady/tokens/ERC721.sol";
import {Base64} from "solady/utils/Base64.sol";
import {ENSprite} from "../../contracts/ENSprite.sol";
import {FastBase64} from "../../contracts/FastBase64.sol";
import {SpriteCodec} from "../../contracts/SpriteCodec.sol";

contract Harness {
    function decode(bytes memory data) external pure returns (uint256 size, bytes memory pixels) {
        bytes memory grid;
        (size, grid,) = SpriteCodec.decode(data);
        pixels = new bytes(size * size);
        for (uint256 i; i < pixels.length; ++i) {
            pixels[i] = grid[(i / size + 1) * (size + 2) + i % size + 1];
        }
    }
}

contract ENSpriteTest is Test {
    // 2×2: red, transparent / transparent, red
    bytes constant TINY = hex"8101ff0000";
    address constant ALICE = address(0xA11CE);
    address constant BOB = address(0xB0B);

    ENSprite nft = new ENSprite();
    Harness codec = new Harness();
    string[] names;
    bytes[] data;
    bytes[] pixels;

    function setUp() external {
        string memory json = vm.readFile("test/fixtures/sprites.json");
        names = vm.parseJsonStringArray(json, ".names");
        data = vm.parseJsonBytesArray(json, ".data");
        pixels = vm.parseJsonBytesArray(json, ".pixels");
    }

    function test_decodesWhatTypeScriptEncoded() external view {
        assertGt(data.length, 100);
        for (uint256 i; i < data.length; ++i) {
            (uint256 size, bytes memory got) = codec.decode(data[i]);
            assertEq(size * size, pixels[i].length, names[i]);
            assertEq(got, pixels[i], names[i]);
        }
    }

    function testFuzz_anyBytesWithAValidHeaderRender(bytes memory tail, uint8 first, uint8 colors) external view {
        colors = uint8(bound(colors, 1, 63));
        bytes memory sprite = abi.encodePacked(first & 0xbf, colors, new bytes(uint256(colors) * 3), tail);
        assertGt(bytes(nft.render(sprite)).length, 0);
    }

    function testFuzz_base64(bytes memory input) external pure {
        bytes memory copy = bytes.concat(input);
        assertEq(string(FastBase64.encode(input)), Base64.encode(copy));
        assertEq(input, copy);
    }

    function test_svg() external {
        // one white pixel on black
        assertEq(
            nft.render(hex"0001000000"),
            '<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512" viewBox="0 0 1 1" shape-rendering="crispEdges"><path fill="#000000" d="M0 0h1v1H0"/></svg>'
        );
        uint256 id = nft.mint(ALICE, data[40]);
        assertEq(nft.svgOf(id), nft.render(data[40]));
    }

    function test_refusesInvalidSprites() external {
        bytes[6] memory bad = [
            bytes(""), hex"00", hex"0000", hex"4001000000", hex"0002010203", abi.encodePacked(hex"8040", new bytes(192))
        ];
        for (uint256 i; i < bad.length; ++i) {
            vm.expectRevert(SpriteCodec.InvalidSprite.selector);
            nft.mint(ALICE, bad[i]);
        }
    }

    function test_mintAndUpdate() external {
        assertEq(nft.mint(ALICE, data[10]), 1);
        assertEq(nft.mint(BOB, data[20]), 2);
        assertEq(nft.mint(ALICE, data[30]), 3);
        assertEq(nft.totalSupply(), 3);
        assertEq(nft.ownerOf(1), ALICE);
        assertEq(nft.spriteOf(1), data[10]);
        assertEq(nft.spriteOf(2), data[20]);

        vm.expectEmit();
        emit ENSprite.MetadataUpdate(1);
        vm.prank(ALICE);
        nft.update(1, data[50]);
        assertEq(nft.spriteOf(1), data[50]);
        assertEq(nft.spriteOf(2), data[20]);
        assertEq(nft.spriteOf(3), data[30]);
        assertEq(nft.ownerOf(1), ALICE);

        // the drawing goes with the token
        vm.prank(ALICE);
        nft.transferFrom(ALICE, BOB, 1);
        assertEq(nft.spriteOf(1), data[50]);
        vm.prank(BOB);
        nft.update(1, data[60]);
        assertEq(nft.spriteOf(1), data[60]);
    }

    function test_onlyTheOwnerUpdates() external {
        nft.mint(ALICE, data[10]);
        vm.prank(ALICE);
        nft.setApprovalForAll(BOB, true);
        vm.prank(BOB);
        vm.expectRevert(ENSprite.NotTokenOwner.selector);
        nft.update(1, data[20]);
        vm.expectRevert(ERC721.TokenDoesNotExist.selector);
        nft.update(2, data[20]);
        vm.expectRevert(ERC721.TokenDoesNotExist.selector);
        nft.tokenURI(2);
    }

    function test_tokensOf() external {
        for (uint256 i; i < 10; ++i) nft.mint(i % 3 == 0 ? ALICE : BOB, data[i]);
        uint256[] memory ids = nft.tokensOf(ALICE, 1, 100);
        assertEq(ids.length, 4);
        assertEq(ids[0], 1);
        assertEq(ids[3], 10);
        assertEq(nft.tokensOf(ALICE, 2, 5).length, 1);
        assertEq(nft.tokensOf(ALICE, 11, 5).length, 0);
        // unminted ids aren't the zero address's
        assertEq(nft.tokensOf(address(0), 0, 100).length, 1); // id 0
    }

    function test_interfaces() external view {
        assertTrue(nft.supportsInterface(0x80ac58cd)); // ERC-721
        assertTrue(nft.supportsInterface(0x5b5e139f)); // metadata
        assertTrue(nft.supportsInterface(0x49064906)); // ERC-4906
    }

    /// @dev The gas of a `tokenURI()` call by itself (not of keeping what it returns).
    function _gasOfTokenURI(uint256 id) private view returns (uint256 used) {
        bytes memory input = abi.encodeCall(nft.tokenURI, (id));
        address target = address(nft);
        bool ok;
        used = gasleft();
        /// @solidity memory-safe-assembly
        assembly { ok := staticcall(gas(), target, add(input, 32), mload(input), 0, 0) }
        used -= gasleft();
        assertTrue(ok);
    }

    /// ens-avatar 1.0.6, behind metadata.ens.domains, gives tokenURI() 10M gas: every sprite has to fit, noise included
    function test_gas_tokenURI() external {
        uint256 most;
        for (uint256 i; i < data.length; ++i) {
            uint256 used = _gasOfTokenURI(nft.mint(ALICE, data[i]));
            if (used > most) most = used;
            if (pixels[i].length >= 256) console.log(names[i], data[i].length, used);
        }
        console.log("most", most);
        assertLt(most, 10_000_000);
    }
}
