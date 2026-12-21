// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

/// @title FastBase64
/// @notice Base64 (RFC 4648, padded), 24 bytes at a time: a token's image is encoded twice, and it adds up.
library FastBase64 {
    function encode(bytes memory data) internal pure returns (bytes memory result) {
        /// @solidity memory-safe-assembly
        assembly {
            let length := mload(data)
            result := mload(0x40)
            if length {
                let p := add(data, 32)
                let end := add(p, length)
                // zeros after the end, for the last step (put back below)
                let after := mload(end)
                mstore(end, 0)
                let o := add(result, 32)
                for {} lt(p, end) { p := add(p, 24) } {
                    // spread 32 groups of 6 bits, one per byte, by halving: 96, 48, 24, 12, 6 bits
                    let x := shr(64, mload(p))
                    x := or(shl(32, and(x, shl(96, 0xffffffffffffffffffffffff))), and(x, 0xffffffffffffffffffffffff))
                    x := or(
                        shl(16, and(x, 0x00000000ffffffffffff00000000000000000000ffffffffffff000000000000)),
                        and(x, 0x00000000000000000000ffffffffffff00000000000000000000ffffffffffff)
                    )
                    x := or(
                        shl(8, and(x, 0x0000ffffff0000000000ffffff0000000000ffffff0000000000ffffff000000)),
                        and(x, 0x0000000000ffffff0000000000ffffff0000000000ffffff0000000000ffffff)
                    )
                    x := or(
                        shl(4, and(x, 0x00fff00000fff00000fff00000fff00000fff00000fff00000fff00000fff000)),
                        and(x, 0x00000fff00000fff00000fff00000fff00000fff00000fff00000fff00000fff)
                    )
                    x := or(
                        shl(2, and(x, 0x0fc00fc00fc00fc00fc00fc00fc00fc00fc00fc00fc00fc00fc00fc00fc00fc0)),
                        and(x, 0x003f003f003f003f003f003f003f003f003f003f003f003f003f003f003f003f)
                    )
                    // to ASCII, all at once: + 65, then + 6 from 26 (a), - 75 from 52 (0), - 15 from 62 (+), + 3 at 63 (/)
                    let ones := 0x0101010101010101010101010101010101010101010101010101010101010101
                    let low := and(shr(7, add(x, mul(ones, 102))), ones)
                    let digit := and(shr(7, add(x, mul(ones, 76))), ones)
                    let plus := and(shr(7, add(x, mul(ones, 66))), ones)
                    let slash := and(shr(7, add(x, mul(ones, 65))), ones)
                    x := add(add(x, mul(ones, 65)), add(mul(low, 6), mul(slash, 3)))
                    mstore(o, sub(x, add(mul(digit, 75), mul(plus, 15))))
                    o := add(o, 32)
                }
                mstore(end, after)
                let size := shl(2, div(add(length, 2), 3))
                mstore(result, size)
                // padding
                end := add(add(result, 32), size)
                switch mod(length, 3)
                case 1 {
                    mstore8(sub(end, 1), 0x3d)
                    mstore8(sub(end, 2), 0x3d)
                }
                case 2 { mstore8(sub(end, 1), 0x3d) }
                mstore(end, 0)
                mstore(0x40, and(add(end, 63), not(31)))
            }
            if iszero(length) {
                mstore(result, 0)
                mstore(0x40, add(result, 32))
            }
        }
    }
}
