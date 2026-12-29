/* Contracts and events that NOCTASK reads on Robinhood Chain (4663). Addresses were read from the chain; topics are keccak256 of the event signatures and are recomputed in a test. */
export const PLACE = {
  weth: "0x0bd7d308f8e1639fab988df18a8011f41eacad73",
  usdg: "0x5fc5360d0400a0fd4f2af552add042d716f1d168",
  poolManager: "0x8366a39cc670b4001a1121b8f6a443a643e40951",
  v3Factory: "0x1f7d7550b1b028f7571e69a784071f0205fd2efa",
  v2Factory: "0x8bceaa40b9acdfaedf85adf4ff01f5ad6517937f",
  multicall: "0xca11bde05977b3631167028862be2a173976ca11",
  /** Chainlink ETH / USD, 8 decimals. Only turns ETH amounts into dollars. */
  ethUsd: "0x78f3556b67e17df817d51ef5a990cdaf09e8d3a9",
  /** Permit2: one approval of a token lets this contract hand out further ones, which only it knows about. */
  permit2: "0x000000000022d473030f116ddee9f6b43ac78ba3",
} as const;
export const ZERO = "0x0000000000000000000000000000000000000000";
export const DEAD = "0x000000000000000000000000000000000000dead";

export const EVENTS = {
  transfer: ["Transfer(address,address,uint256)", "0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef"],
  approval: ["Approval(address,address,uint256)", "0x8c5be1e5ebec7d5bd14f71427d1e84f3dd0314c0f7b2291e5b200ac8c7c3b925"],
  approvalForAll: ["ApprovalForAll(address,address,bool)", "0x17307eab39ab6107e8899845ad3d59bd9653f200f220920489ca2b5937696c31"],
  v2Swap: ["Swap(address,uint256,uint256,uint256,uint256,address)", "0xd78ad95fa46c994b6551d0da85fc275fe613ce37657fb8d5e3d130840159d822"],
  v2Sync: ["Sync(uint112,uint112)", "0x1c411e9a96e071241c2f21f7726b17ae89e3cab4c78be50e062b03a9fffbbad1"],
  v3Swap: ["Swap(address,address,int256,int256,uint160,uint128,int24)", "0xc42079f94a6350d7e6235f29174924f928cc2ac818eb64fed8004e115fbcca67"],
  v4Swap: ["Swap(bytes32,address,int128,int128,uint160,uint128,int24,uint24)", "0x40e9cecb9f5f1f1c5b9c97dec2917b7ee92e57ba5563708daca94dd84ad7112f"],
  v2Mint: ["Mint(address,uint256,uint256)", "0x4c209b5fc8ad50758f13e2e1088ba56a560dff690a1c6fef26394f4c03821c4f"],
  v2Burn: ["Burn(address,uint256,uint256,address)", "0xdccd412f0b1252819cb1fd330b93224ca42612892bb3f4f789976e6d81936496"],
  v3Mint: ["Mint(address,address,int24,int24,uint128,uint256,uint256)", "0x7a53080ba414158be7ec69b987b5fb7d07dee101fe85488f0853ae16239d0bde"],
  v3Burn: ["Burn(address,int24,int24,uint128,uint256,uint256)", "0x0c396cd989a39f4459b5fa1aed6a9a8dcdbc45908acfd67e028cd568da98982c"],
  permit2Approval: ["Approval(address,address,address,uint160,uint48)", "0xda9fa7c1b00402c17d0161b249b1ab8bbec047c5a52207b9c112deffd817036b"],
  permit2Permit: ["Permit(address,address,address,uint160,uint48,uint48)", "0xc6a377bfc4eb120024a8ac08eef205be16b817020812c73223e81d1bdb9708ec"],
  permit2Lockdown: ["Lockdown(address,address,address)", "0x89b1add15eff56b3dfe299ad94e01f2b52fbcb80ae1a3baea6ae8c04cb2b98a4"],
  v4Init: ["Initialize(bytes32,address,address,uint24,int24,address,uint160,int24)", "0xdd466e674ea557f56295e2d0218a125ea4b4f0f6f3307b95f85e6110838d6438"],
  v4Modify: ["ModifyLiquidity(bytes32,address,int24,int24,int256,bytes32)", "0xf208f4912782fd25c7f114ca3723a2d5dd6f3bcc3ac8db5af63baa85f711d5ec"],
} as const;
export const topic = (name: keyof typeof EVENTS): string => EVENTS[name][1];

/** What the public node allows, measured on 28 December 2026. */
export const SPAN_ONE_CONTRACT = 9_000_000;
export const SPAN_ANY_CONTRACT = 29_999;

/** The public example on the home page: tokens issued by Robinhood itself, so that the example is no advertisement for anybody. */
export const EXAMPLES = [
  { address: "0xc9a981fee1f9dec688bb123ccdecc63d0debfc4e", label: "GLD", note: "Gold trust, stock token" },
  { address: "0x92fd66527192e3e61d4ddd13322aa222de86f9b5", label: "SGOV", note: "Treasury bill fund, stock token" },
] as const;

/** Tokens whose names are written here by us. The name of every other token comes from strangers and is shown in quotes. */
export const KNOWN: Readonly<Record<string, string>> = { [PLACE.weth]: "WETH", [PLACE.usdg]: "USDG", ...Object.fromEntries(EXAMPLES.map((e) => [e.address, e.label])) };
