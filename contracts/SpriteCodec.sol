// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

import {DynamicBufferLib} from "solady/utils/DynamicBufferLib.sol";
import {LibString} from "solady/utils/LibString.sol";

/// @title SpriteCodec
/// @notice Decodes a sprite (a small, square, paletted image) and draws it as an SVG.
/// @dev The format is specified in docs/format.md; src/lib/codec.ts is the encoder.
library SpriteCodec {
    using DynamicBufferLib for DynamicBufferLib.DynamicBuffer;

    /// @dev The bytes aren't a sprite: a bad size or color count, or a cut-off palette.
    error InvalidSprite();

    uint256 internal constant MAX_SIZE = 64;
    /// @dev Counting transparent.
    uint256 internal constant MAX_COLORS = 64;

    /// @notice Check a sprite's header. Every sprite with a valid header decodes to some image.
    /// @return size Width and height, in pixels.
    /// @return colors Number of colors, not counting transparent.
    /// @return clear Whether color 0 is transparent.
    function header(bytes memory data) internal pure returns (uint256 size, uint256 colors, bool clear) {
        if (data.length < 2) revert InvalidSprite();
        uint256 first = uint8(data[0]);
        clear = first >= 0x80;
        size = (first & 0x7f) + 1;
        colors = uint8(data[1]);
        uint256 total = clear ? colors + 1 : colors;
        if (size > MAX_SIZE || total == 0 || total > MAX_COLORS || data.length < 2 + colors * 3) {
            revert InvalidSprite();
        }
    }

    /// @notice Decode the pixels.
    /// @return size Width and height, in pixels.
    /// @return grid A color index per byte, with a border of 0xff above, left and right: pixel (x, y) is at
    /// `(y + 1) * (size + 2) + x + 1`.
    /// @return runs How many horizontal runs of each color there are, a word each.
    function decode(bytes memory data) internal pure returns (uint256 size, bytes memory grid, uint256[] memory runs) {
        uint256 colors;
        bool clear;
        (size, colors, clear) = header(data);
        runs = new uint256[](clear ? colors + 1 : colors);
        /// @solidity memory-safe-assembly
        assembly {
            // the range coder's state is in the first words of memory, so the functions can share it (0x40 and 0x60 are
            // put back at the end): the code at 0x00, the range at 0x20, the stream's position at 0x40 and end at 0x60
            let model := mload(0x40)

            // read the next 4 bytes of the stream, zeros past its end
            function next() -> v {
                let pos := mload(0x40)
                let end := mload(0x60)
                if lt(pos, end) {
                    v := shr(224, mload(pos))
                    let extra := sub(add(pos, 4), end)
                    if sgt(extra, 0) {
                        extra := shl(3, extra)
                        v := shl(extra, shr(extra, v))
                    }
                }
                mstore(0x40, add(pos, 4))
            }

            // decode a bit in a context: probability of a 1 (of 65536) << 8 | divisor of the learning rate
            // the probability stays within 31 to 65505, as the steps round down
            function decodeBit(context) -> bit {
                let p := mload(context)
                let d := and(p, 0xff)
                p := shr(8, p)
                let code := mload(0x00)
                let range := mload(0x20)
                let bound := mul(shr(16, range), p)
                switch lt(code, bound)
                case 0 {
                    code := sub(code, bound)
                    range := sub(range, bound)
                    p := sub(p, div(shl(1, p), d))
                }
                default {
                    bit := 1
                    range := bound
                    p := add(p, div(shl(1, sub(65536, p)), d))
                }
                mstore(context, or(shl(8, p), add(d, shl(1, lt(d, 63)))))
                if iszero(shr(32, range)) {
                    range := shl(32, range)
                    code := or(shl(32, code), next())
                }
                mstore(0x00, code)
                mstore(0x20, range)
            }

            // decode a pick among n equally likely choices
            function decodePick(n) -> choice {
                let code := mload(0x00)
                let range := div(mload(0x20), n)
                choice := div(code, range)
                if iszero(lt(choice, n)) { choice := sub(n, 1) }
                code := sub(code, mul(choice, range))
                if iszero(shr(32, range)) {
                    range := shl(32, range)
                    code := or(shl(32, code), next())
                }
                mstore(0x00, code)
                mstore(0x20, range)
            }

            mstore(0x40, add(add(data, 34), mul(colors, 3)))
            mstore(0x60, add(add(data, 32), mload(data)))
            {
                let first := next()
                mstore(0x00, or(shl(32, first), next()))
            }
            mstore(0x20, shl(64, 1))

            colors := add(colors, clear)

            // 16 contexts each for: same as left? same as above?
            grid := add(model, mul(32, 32))
            for { let i := model } lt(i, grid) { i := add(i, 32) } { mstore(i, 0x800003) }

            let stride := add(size, 2)
            let cell := add(grid, 32)
            let free := 0
            {
                let length := mul(add(size, 1), stride)
                mstore(grid, length)
                let end := add(cell, length)
                for { let i := cell } lt(i, end) { i := add(i, 32) } { mstore(i, not(0)) }
                free := and(add(end, 63), not(31))
            }
            cell := add(cell, add(stride, 1))
            let last := add(cell, mul(size, stride))
            stride := add(stride, 1)

            for {} lt(cell, last) { cell := add(cell, 2) } {
                let left := 0xff
                let above := mload(sub(cell, stride))
                let corner := byte(0, above)
                let up := byte(1, above)
                for { let rowEnd := add(cell, size) } lt(cell, rowEnd) { cell := add(cell, 1) } {
                    let right := byte(2, mload(sub(cell, stride)))
                    let value := left
                    for {} 1 {} {
                        let same := eq(up, left)
                        let context :=
                            add(
                                model,
                                shl(
                                    5,
                                    or(
                                        or(same, shl(1, eq(corner, left))),
                                        or(shl(2, eq(corner, up)), shl(3, eq(right, up)))
                                    )
                                )
                            )
                        // is it the color to the left? (the last color possible needs no bit)
                        let n := colors
                        if xor(left, 0xff) {
                            if eq(n, 1) { break }
                            if decodeBit(context) { break }
                            n := sub(n, 1)
                        }
                        // is it the first different one above?
                        let second := up
                        if same { second := right }
                        switch or(eq(second, 0xff), eq(second, left))
                        case 0 {
                            value := second
                            if eq(n, 1) { break }
                            if decodeBit(add(context, 512)) { break }
                            n := sub(n, 1)
                            // renumbered as if left didn't exist
                            second := sub(second, gt(second, left))
                        }
                        default { second := 0xff }
                        // else one of the others: skip over the ruled out
                        value := 0
                        if gt(n, 1) { value := decodePick(n) }
                        value := add(value, iszero(lt(value, second)))
                        value := add(value, iszero(lt(value, left)))
                        break
                    }
                    if xor(value, left) {
                        mstore8(cell, value)
                        let slot := add(add(runs, 32), shl(5, value))
                        mstore(slot, add(mload(slot), 1))
                        left := value
                        corner := up
                        up := right
                        continue
                    }
                    mstore8(cell, value)
                    corner := up
                    up := right
                }
            }
            mstore(0x40, free)
            mstore(0x60, 0)
        }
    }

    /// @notice Draw a sprite as an SVG: horizontal runs of pixels, one path per color.
    function toSVG(bytes memory data) internal pure returns (string memory) {
        (uint256 size, bytes memory grid, uint256[] memory runs) = decode(data);
        bool clear = uint8(data[0]) >= 0x80;
        uint256 colors = runs.length;
        bytes[] memory paths = _paths(size, grid, runs);

        string memory n = LibString.toString(size);
        // big enough for whoever turns it into a bitmap, and a whole number of pixels per pixel
        string memory width = LibString.toString((511 + size) / size * size);
        DynamicBufferLib.DynamicBuffer memory svg;
        // all the room at once (growing means copying): the paths, 33 around each, and what's before and after them
        uint256 room = 256;
        for (uint256 i = 0; i < colors; ++i) room += paths[i].length + 33;
        svg.reserve(room);
        svg.p('<svg xmlns="http://www.w3.org/2000/svg" width="', bytes(width), '" height="', bytes(width));
        svg.p('" viewBox="0 0 ', bytes(n), " ", bytes(n), '" shape-rendering="crispEdges">');
        if (!clear) {
            // opaque: the first color is the background, under everything
            svg.p('<path fill="#', _hex(data, 0), '" d="M0 0h', bytes(n), "v", bytes(n), 'H0"/>');
        }
        for (uint256 i = 1; i < colors; ++i) {
            bytes memory d = paths[i];
            // the last bit draws nothing. Without it a path of one run is a plain rectangle, whose edges Chrome rounds
            // differently: thin gaps to its neighbors, at some sizes
            if (d.length != 0) svg.p('<path fill="#', _hex(data, clear ? i - 1 : i), '" d="', d, 'M0 0h1"/>');
        }
        svg.p("</svg>");
        return string(svg.data);
    }

    /// @dev A color of the palette, eg. `ff0000`.
    function _hex(bytes memory data, uint256 color) private pure returns (bytes memory) {
        uint256 rgb;
        /// @solidity memory-safe-assembly
        assembly { rgb := shr(232, mload(add(data, add(34, mul(color, 3))))) }
        return bytes(LibString.toHexStringNoPrefix(rgb, 3));
    }

    /// @dev Each color's path data (color 0's too, though it's not used when it's the background). Reuses `runs`.
    function _paths(uint256 size, bytes memory grid, uint256[] memory runs)
        private
        pure
        returns (bytes[] memory paths)
    {
        /// @solidity memory-safe-assembly
        assembly {
            // "M12 " or "34h" or "5": the digits of v (0-64) between two characters (none if 0), left-aligned, | length
            function token(before, v, after) -> t {
                let n := 0
                if before {
                    t := shl(248, before)
                    n := 8
                }
                if gt(v, 9) {
                    t := or(t, shr(n, shl(248, add(48, div(v, 10)))))
                    n := add(n, 8)
                }
                t := or(t, shr(n, shl(248, add(48, mod(v, 10)))))
                n := add(n, 8)
                if after {
                    t := or(t, shr(n, shl(248, after)))
                    n := add(n, 8)
                }
                t := or(t, shr(3, n))
            }

            paths := runs
            let colors := mload(runs)
            let table := add(runs, 32)
            let stride := add(size, 2)
            let first := add(add(grid, 33), stride)
            let last := add(first, mul(size, stride))

            // a run is a rectangle, "M12 34h56v1H12", at most 14 bytes (not a line, which is shorter: browsers draw lines
            // thinner than a screen pixel, as a thumbnail's are, see-through); writes go up to 32 bytes past it
            // `ends`: where to write next, per color
            let ends := mload(0x40)
            let moves := add(ends, shl(5, colors))
            let lengths := add(moves, shl(5, size))
            let free := add(lengths, shl(5, add(size, 1)))
            for { let i := 0 } lt(i, colors) { i := add(i, 1) } {
                let slot := add(table, shl(5, i))
                let room := mul(mload(slot), 14)
                mstore(slot, free)
                mstore(add(ends, shl(5, i)), add(free, 32))
                free := and(add(add(free, room), 95), not(31))
            }
            mstore(0x40, free)
            for { let i := 0 } lt(i, size) { i := add(i, 1) } {
                mstore(add(moves, shl(5, i)), token(0x4d, i, 0x20)) // M x space
            }
            for { let i := 1 } iszero(gt(i, size)) { i := add(i, 1) } {
                let t := token(0, i, 0x76) // length v1H
                let n := and(t, 0xff)
                mstore(add(lengths, shl(5, i)), or(add(t, 2), shr(shl(3, n), shl(240, 0x3148))))
            }

            // write
            let y := 0
            for { let cell := first } lt(cell, last) { cell := add(cell, 2) } {
                let row := cell
                let rowEnd := add(cell, size)
                let line := token(0, y, 0x68) // y h
                let v := byte(0, mload(cell))
                for {} lt(cell, rowEnd) {} {
                    let start := cell
                    let run := v
                    for {} 1 {} {
                        cell := add(cell, 1)
                        v := byte(0, mload(cell)) // the border ends the last run
                        if xor(v, run) { break }
                    }
                    run := add(ends, shl(5, run))
                    let o := mload(run)
                    let move := mload(add(moves, shl(5, sub(start, row))))
                    mstore(o, move)
                    o := add(o, and(move, 0xff))
                    mstore(o, line)
                    o := add(o, and(line, 0xff))
                    start := mload(add(lengths, shl(5, sub(cell, start))))
                    mstore(o, start)
                    o := add(o, and(start, 0xff))
                    mstore(o, shl(8, move)) // x again: the move without its M and space
                    mstore(run, add(o, sub(and(move, 0xff), 2)))
                }
                y := add(y, 1)
            }
            for { let i := 0 } lt(i, colors) { i := add(i, 1) } {
                let path := mload(add(table, shl(5, i)))
                mstore(path, sub(mload(add(ends, shl(5, i))), add(path, 32)))
            }
        }
    }
}
