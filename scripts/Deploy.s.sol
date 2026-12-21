// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

import {Script, console} from "forge-std/Script.sol";
import {ENSprite} from "../contracts/ENSprite.sol";

/// forge script scripts/Deploy.s.sol --rpc-url <url> --broadcast --verify
/// With CREATE2, so it's the same address on every chain. Then add it to DEPLOYMENTS in src/lib/nft.ts.
contract Deploy is Script {
    function run() external {
        vm.broadcast();
        console.log("ENSprite", address(new ENSprite{salt: 0}()));
    }
}
