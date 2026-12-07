import { createPublicClient, http, formatEther, type Hex } from 'viem';
import { optimism, base } from 'viem/chains';

const BASE_TX_GAS = 21_000n;
const BATCH_WRAPPER_OVERHEAD_GAS = 18_000n;

export interface BatchSavingsReport {
  network: string;
  actionsCount: number;
  totalCalldataBytes: number;
  gasPriceGwei: string;
  standaloneCostEth: string;
  batchedCostEth: string;
  estimatedSavingsEth: string;
  savingsPercentage: string;
}

/**
 * Estimates gas and ETH savings when bundling N actions into a single transaction
 * instead of submitting N separate transactions.
 */
export async function estimateBatchOptimization(
  network: 'optimism' | 'base',
  payloads: Hex[],
  avgExecutionGasPerAction = 45_000n
): Promise<BatchSavingsReport> {
  const chain = network === 'optimism' ? optimism : base;
  const client = createPublicClient({ chain, transport: http() });

  const gasPrice = await client.getGasPrice();
  const actionsCount = BigInt(payloads.length);

  const totalCalldataBytes = payloads.reduce((acc, p) => {
    const cleanHex = p.startsWith('0x') ? p.slice(2) : p;
    return acc + cleanHex.length / 2;
  }, 0);

  // Separate txs: each pays 21k base gas + execution gas
  const standaloneGas = actionsCount * (BASE_TX_GAS + avgExecutionGasPerAction);

  // Batched tx: pays one 21k base gas + wrapper overhead + execution gas
  const batchedGas =
    BASE_TX_GAS + BATCH_WRAPPER_OVERHEAD_GAS + actionsCount * avgExecutionGasPerAction;

  const savedGas = standaloneGas > batchedGas ? standaloneGas - batchedGas : 0n;

  const standaloneCostWei = standaloneGas * gasPrice;
  const batchedCostWei = batchedGas * gasPrice;
  const savedCostWei = savedGas * gasPrice;

  const savingsPct =
    standaloneCostWei > 0n
      ? ((Number(savedCostWei) / Number(standaloneCostWei)) * 100).toFixed(2)
      : '0.00';

  return {
    network: chain.name,
    actionsCount: payloads.length,
    totalCalldataBytes,
    gasPriceGwei: (Number(gasPrice) / 1e9).toFixed(4),
    standaloneCostEth: formatEther(standaloneCostWei),
    batchedCostEth: formatEther(batchedCostWei),
    estimatedSavingsEth: formatEther(savedCostWei),
    savingsPercentage: `${savingsPct}%`,
  };
}
