import { createPublicClient, http, formatEther } from 'viem';
import { mainnet, optimism, base } from 'viem/chains';

// Public clients for OP Stack chains
const opClient = createPublicClient({ chain: optimism, transport: http() });
const baseClient = createPublicClient({ chain: base, transport: http() });

export interface RouteEstimate {
  chainName: string;
  gasPriceGwei: string;
  estimatedTxCostEth: string;
  isRecommended: boolean;
}

/**
 * Calculates live gas execution estimates for Optimism Superchain routes
 */
export async function getSuperchainGasComparison(): Promise<RouteEstimate[]> {
  try {
    const [opGas, baseGas] = await Promise.all([
      opClient.getGasPrice(),
      baseClient.getGasPrice(),
    ]);

    const opGwei = formatEther(opGas * 21000n);
    const baseGwei = formatEther(baseGas * 21000n);

    const isOpCheaper = BigInt(opGas) <= BigInt(baseGas);

    return [
      {
        chainName: 'Optimism Mainnet',
        gasPriceGwei: (Number(opGas) / 1e9).toFixed(4),
        estimatedTxCostEth: opGwei,
        isRecommended: isOpCheaper,
      },
      {
        chainName: 'Base (OP Stack)',
        gasPriceGwei: (Number(baseGas) / 1e9).toFixed(4),
        estimatedTxCostEth: baseGwei,
        isRecommended: !isOpCheaper,
      },
    ];
  } catch (error) {
    console.error('Failed to fetch Superchain gas routes:', error);
    return [];
  }
}
