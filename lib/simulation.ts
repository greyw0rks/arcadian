import {
  createPublicClient, erc20Abi, formatUnits, getAddress, http, isAddress, parseAbi, parseUnits, zeroAddress,
  type Address,
} from "viem";
import { base } from "viem/chains";

const FACTORY = "0x33128a8fC17869897dcE68Ed026d694621f6FDfD";
const QUOTER = "0x3d4e44Eb1374240CE5F1B871ab261CD16335B76a";
const FEES = [100, 500, 3000, 10000] as const;
const AERODROME_FACTORY = "0x420DD381b31aEf6683db6B902084cB0FFECe40Da";
const AERODROME_FACTORY_ABI = parseAbi([
  "function getPool(address tokenA,address tokenB,bool stable) view returns (address)",
  "function getFee(address pool,bool stable) view returns (uint256)",
]);
const AERODROME_POOL_ABI = parseAbi([
  "function getReserves() view returns (uint256 reserve0,uint256 reserve1,uint256 timestamp)",
  "function getAmountOut(uint256 amountIn,address tokenIn) view returns (uint256)",
]);
const Q192 = 2n ** 192n;
const FACTORY_ABI = parseAbi(["function getPool(address tokenA,address tokenB,uint24 fee) view returns (address)"]);
const POOL_ABI = parseAbi([
  "function slot0() view returns (uint160 sqrtPriceX96,int24 tick,uint16 observationIndex,uint16 observationCardinality,uint16 observationCardinalityNext,uint8 feeProtocol,bool unlocked)",
  "function liquidity() view returns (uint128)",
]);
const QUOTER_ABI = parseAbi([
  "function quoteExactInputSingle((address tokenIn,address tokenOut,uint256 amountIn,uint24 fee,uint160 sqrtPriceLimitX96) params) returns (uint256 amountOut,uint160 sqrtPriceX96After,uint32 initializedTicksCrossed,uint256 gasEstimate)",
  "function quoteExactOutputSingle((address tokenIn,address tokenOut,uint256 amount,uint24 fee,uint160 sqrtPriceLimitX96) params) returns (uint256 amountIn,uint160 sqrtPriceX96After,uint32 initializedTicksCrossed,uint256 gasEstimate)",
]);

export { BASE_USDC, BASE_WETH } from "./simulation-tokens";

export interface QuoteInput {
  tokenIn: Address;
  tokenOut: Address;
  amount: string;
  mode: "exact-input" | "exact-output";
  slippageBps: number;
  maxImpactBps: number;
}

export function quoteInput(input: unknown): QuoteInput {
  if (!input || typeof input !== "object" || Array.isArray(input)) throw new Error("Provide quote parameters.");
  const { tokenIn, tokenOut, amount, mode = "exact-input", slippageBps = 50, maxImpactBps = 100, chain = "Base" } = input as Record<string, unknown>;
  if (chain !== "Base") throw new Error("Quotes currently support Base mainnet.");
  if (typeof tokenIn !== "string" || typeof tokenOut !== "string" || !isAddress(tokenIn) || !isAddress(tokenOut) ||
      [tokenIn, tokenOut].includes(zeroAddress) || tokenIn.toLowerCase() === tokenOut.toLowerCase()) {
    throw new Error("Enter two distinct ERC-20 token addresses.");
  }
  if (typeof amount !== "string" || !/^\d{1,20}(\.\d{1,36})?$/.test(amount) || Number(amount) <= 0) throw new Error("Enter a positive token amount.");
  if (mode !== "exact-input" && mode !== "exact-output") throw new Error("Select exact input or exact output.");
  if (typeof slippageBps !== "number" || !Number.isInteger(slippageBps) || slippageBps < 0 || slippageBps > 1000) {
    throw new Error("Enter slippage from 0 to 1000 basis points.");
  }
  if (typeof maxImpactBps !== "number" || !Number.isInteger(maxImpactBps) || maxImpactBps < 1 || maxImpactBps > 5000) {
    throw new Error("Enter a price impact limit from 1 to 5000 basis points.");
  }
  return { tokenIn: getAddress(tokenIn), tokenOut: getAddress(tokenOut), amount, mode, slippageBps, maxImpactBps };
}

export function executionImpact(amountIn: bigint, amountOut: bigint, sqrtPrice: bigint, zeroForOne: boolean, fee: number) {
  const ratioSquared = sqrtPrice ** 2n;
  const [numerator, denominator] = zeroForOne ? [ratioSquared, Q192] : [Q192, ratioSquared];
  const reference = amountIn * numerator * BigInt(1_000_000 - fee);
  const actual = amountOut * denominator * 1_000_000n;
  return Number((reference - actual) * 1_000_000n / reference) / 100;
}

export function volatileInputForOutput(output: bigint, reserveIn: bigint, reserveOut: bigint, feeBps: bigint) {
  if (output <= 0n || reserveIn <= 0n || output >= reserveOut || feeBps < 0n || feeBps >= 10_000n) return null;
  const denominator = reserveOut - output;
  const net = (output * reserveIn + denominator - 1n) / denominator;
  return (net - 1n) * 10_000n / (10_000n - feeBps) + 1n;
}

interface VenueRoute {
  venue: "Uniswap v3" | "Aerodrome volatile";
  pool: Address;
  feeTierBps: number;
  amountIn: bigint;
  amountOut: bigint;
  ticksCrossed: number | null;
  quoterGas: string | null;
  activeLiquidity: string | null;
  priceImpactBps: number;
  quoteAt(size: bigint): Promise<{ output: bigint; impact: number } | null>;
}

export async function simulateTrade(input: QuoteInput) {
  const client = createPublicClient({
    chain: base,
    transport: http(process.env.ARCADIAN_BASE_RPC_URL || "https://mainnet.base.org", { timeout: 6000, retryCount: 0 }),
  });
  const chainId = await client.getChainId();
  if (chainId !== base.id) throw new Error("RPC reported an unexpected chain.");
  const head = await client.getBlockNumber();
  // Public RPC load balancers can serve adjacent heads from different nodes.
  const blockNumber = head > 6n ? head - 6n : head;
  const block = await client.getBlock({ blockNumber });
  if (block.number !== blockNumber || !block.hash) throw new Error("Could not pin a confirmed block.");
  const getToken = (address: Address) => client.readContract({ address, abi: erc20Abi, functionName: "decimals", blockNumber });
  const [decimalsIn, decimalsOut] = await Promise.all([getToken(input.tokenIn), getToken(input.tokenOut)]);
  const exactIn = input.mode === "exact-input";
  const decimals = exactIn ? decimalsIn : decimalsOut;
  if ((input.amount.split(".")[1]?.length ?? 0) > decimals) throw new RangeError(`This token supports up to ${decimals} decimal places.`);
  const amount = parseUnits(input.amount, decimals);
  if (amount > 2n ** 255n - 1n) throw new RangeError("Amount exceeds the quote range.");
  function quoteExactInput(fee: number, amountIn: bigint) {
    return client.simulateContract({ address: QUOTER, abi: QUOTER_ABI, functionName: "quoteExactInputSingle",
      args: [{ tokenIn: input.tokenIn, tokenOut: input.tokenOut, fee, amountIn, sqrtPriceLimitX96: 0n }], blockNumber });
  }
  function completeFill(counterAmount: bigint, sqrtAfter: bigint) {
    // A quote at the global price limit may represent a partial fill.
    return counterAmount > 0n && sqrtAfter > 4295128740n && sqrtAfter < 1461446703485210103287273052203988822378723970341n;
  }
  const zeroForOne = input.tokenIn.toLowerCase() < input.tokenOut.toLowerCase();
  const v3 = FEES.map(async (fee): Promise<VenueRoute | null> => {
    const pool = await client.readContract({
      address: FACTORY, abi: FACTORY_ABI, functionName: "getPool", args: [input.tokenIn, input.tokenOut, fee], blockNumber,
    });
    if (pool === zeroAddress) return null;
    const params = { tokenIn: input.tokenIn, tokenOut: input.tokenOut, fee, sqrtPriceLimitX96: 0n };
    const [[sqrtPrice], activeLiquidity, { result }] = await Promise.all([
      client.readContract({ address: pool, abi: POOL_ABI, functionName: "slot0", blockNumber }),
      client.readContract({ address: pool, abi: POOL_ABI, functionName: "liquidity", blockNumber }),
      exactIn
        ? quoteExactInput(fee, amount)
        : client.simulateContract({ address: QUOTER, abi: QUOTER_ABI, functionName: "quoteExactOutputSingle", args: [{ ...params, amount }], blockNumber }),
    ]);
    const [counterAmount, sqrtAfter, ticksCrossed, quoterGas] = result;
    if (sqrtPrice === 0n || !completeFill(counterAmount, sqrtAfter)) return null;
    const amountIn = exactIn ? amount : counterAmount;
    const amountOut = exactIn ? counterAmount : amount;
    return {
      venue: "Uniswap v3", pool, feeTierBps: fee / 100, amountIn, amountOut, ticksCrossed, quoterGas: quoterGas.toString(),
      activeLiquidity: activeLiquidity.toString(),
      priceImpactBps: executionImpact(amountIn, amountOut, sqrtPrice, zeroForOne, fee),
      async quoteAt(size) {
        const { result: [output, after] } = await quoteExactInput(fee, size);
        return completeFill(output, after) ? { output, impact: executionImpact(size, output, sqrtPrice, zeroForOne, fee) } : null;
      },
    };
  });
  async function aerodrome(): Promise<VenueRoute | null> {
    const pool = await client.readContract({ address: AERODROME_FACTORY, abi: AERODROME_FACTORY_ABI, functionName: "getPool",
      args: [input.tokenIn, input.tokenOut, false], blockNumber });
    if (pool === zeroAddress) return null;
    const [[reserve0, reserve1], fee] = await Promise.all([
      client.readContract({ address: pool, abi: AERODROME_POOL_ABI, functionName: "getReserves", blockNumber }),
      client.readContract({ address: AERODROME_FACTORY, abi: AERODROME_FACTORY_ABI, functionName: "getFee", args: [pool, false], blockNumber }),
    ]);
    const [reserveIn, reserveOut] = zeroForOne ? [reserve0, reserve1] : [reserve1, reserve0];
    if (reserveIn === 0n || reserveOut === 0n || fee >= 10_000n) return null;
    async function quoteAt(size: bigint) {
      const output = await client.readContract({ address: pool, abi: AERODROME_POOL_ABI,
        functionName: "getAmountOut", args: [size, input.tokenIn], blockNumber });
      const net = size - size * fee / 10_000n;
      const spot = net * reserveOut;
      if (output <= 0n || spot === 0n) return null;
      return { output, impact: Number((spot - output * reserveIn) * 1_000_000n / spot) / 100 };
    }
    const amountIn = exactIn ? amount : volatileInputForOutput(amount, reserveIn, reserveOut, fee);
    if (amountIn === null || amountIn > 2n ** 255n - 1n) return null;
    const quote = await quoteAt(amountIn);
    if (!quote || (!exactIn && quote.output < amount)) return null;
    return { venue: "Aerodrome volatile", pool, feeTierBps: Number(fee), amountIn,
      amountOut: exactIn ? quote.output : amount, ticksCrossed: null, quoterGas: null, activeLiquidity: null,
      priceImpactBps: quote.impact, quoteAt };
  }
  const outcomes = await Promise.allSettled([...v3, aerodrome()]);
  const routes = outcomes.flatMap(outcome => outcome.status === "fulfilled" && outcome.value ? [outcome.value] : []);
  routes.sort((a, b) => exactIn ? (a.amountOut > b.amountOut ? -1 : a.amountOut < b.amountOut ? 1 : 0) :
    (a.amountIn < b.amountIn ? -1 : a.amountIn > b.amountIn ? 1 : 0));
  const best = routes[0];
  const curve = best && exactIn ? await Promise.all([25n, 50n, 100n, 200n, 400n, 800n].map(async scale => {
    const size = amount * scale / 100n;
    const amountIn = formatUnits(size, decimalsIn);
    if (size <= 0n || size > 2n ** 255n - 1n) return { amountIn, amountOut: null, priceImpactBps: null };
    if (size === amount) return { amountIn, amountOut: formatUnits(best.amountOut, decimalsOut), priceImpactBps: best.priceImpactBps };
    try {
      const quote = await best.quoteAt(size);
      if (quote) return { amountIn, amountOut: formatUnits(quote.output, decimalsOut), priceImpactBps: quote.impact };
    } catch {
      // A failed call stays missing in the sampled curve.
    }
    return { amountIn, amountOut: null, priceImpactBps: null };
  })) : [];
  const largestTestedInput = [...curve].reverse().find(point => point.priceImpactBps !== null && point.priceImpactBps <= input.maxImpactBps)?.amountIn ?? null;
  const canonical = await client.getBlock({ blockNumber });
  if (canonical.hash !== block.hash) throw new Error("The quote block was reorganized.");
  const slippage = BigInt(input.slippageBps);
  return {
    source: "Base on-chain pool quotes", chain: "Base", chainId, block: blockNumber.toString(), blockHash: block.hash,
    observedAt: new Date(Number(block.timestamp) * 1000).toISOString(), expiresAt: new Date(Number(block.timestamp) * 1000 + 60_000).toISOString(),
    ...input, attemptedFeeTiers: FEES.map(fee => fee / 100),
    unquotedFeeTiers: FEES.filter((_, index) => outcomes[index].status === "rejected").map(fee => fee / 100),
    unavailableVenues: outcomes[FEES.length].status === "rejected" ? ["Aerodrome volatile"] : [],
    curve, largestTestedInput,
    routes: routes.map(({ amountIn, amountOut, quoteAt: _quoteAt, ...route }) => ({
      ...route, amountIn: formatUnits(amountIn, decimalsIn), amountOut: formatUnits(amountOut, decimalsOut),
      limit: exactIn ? formatUnits(amountOut * (10_000n - slippage) / 10_000n, decimalsOut)
        : formatUnits((amountIn * (10_000n + slippage) + 9999n) / 10_000n, decimalsIn),
    })),
    limitations: ["Direct Uniswap v3 and Aerodrome volatile pools on Base. Exact-output Aerodrome quotes report the minimum input with at least the target output.", "Gas units reflect the quoter call. Wallet execution, approvals, token restrictions and final transaction fees require separate verification."],
  };
}

export type SimulationResult = Awaited<ReturnType<typeof simulateTrade>>;
