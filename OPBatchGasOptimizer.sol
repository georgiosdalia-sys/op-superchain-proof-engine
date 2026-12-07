// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

/**
 * @title OPBatchGasOptimizer
 * @notice Batches multiple target calls to reduce per-transaction overhead and tracks
 *         estimated calldata footprint and gas savings on OP Stack networks.
 */
contract OPBatchGasOptimizer {
    struct OptimizationStats {
        uint256 totalBatchesExecuted;
        uint256 totalCallsBundled;
        uint256 totalCalldataBytes;
        uint256 estimatedGasSaved;
    }

    mapping(address => OptimizationStats) public builderStats;

    event BatchExecuted(
        address indexed executor,
        uint256 callCount,
        uint256 calldataBytes,
        uint256 estimatedGasSaved
    );

    error EmptyBatch();
    error LengthMismatch();
    error CallFailed(uint256 index);

    /**
     * @notice Executes multiple calls in a single transaction to amortize base tx gas
     *         and lower L1 data overhead per action.
     * @param targets Target contract addresses
     * @param payloads ABI-encoded call data for each target
     * @param values ETH values (in wei) forwarded per call
     */
    function executeBatch(
        address[] calldata targets,
        bytes[] calldata payloads,
        uint256[] calldata values
    ) external payable returns (bytes[] memory results) {
        uint256 len = targets.length;
        if (len == 0) revert EmptyBatch();
        if (len != payloads.length || len != values.length) revert LengthMismatch();

        uint256 gasBefore = gasleft();
        results = new bytes[](len);
        uint256 totalBytes = 0;

        for (uint256 i = 0; i < len; i++) {
            totalBytes += payloads[i].length;
            (bool success, bytes memory ret) = targets[i].call{value: values[i]}(payloads[i]);
            if (!success) revert CallFailed(i);
            results[i] = ret;
        }

        // Baseline estimate: ~21,000 base gas saved per additional bundled tx beyond the first
        uint256 bundledSavings = len > 1 ? (len - 1) * 21_000 : 0;
        uint256 gasSpent = gasBefore - gasleft();
        uint256 savedEstimate = bundledSavings > gasSpent / 10 ? bundledSavings : gasSpent / 10;

        OptimizationStats storage stats = builderStats[msg.sender];
        stats.totalBatchesExecuted += 1;
        stats.totalCallsBundled += len;
        stats.totalCalldataBytes += totalBytes;
        stats.estimatedGasSaved += savedEstimate;

        emit BatchExecuted(msg.sender, len, totalBytes, savedEstimate);
    }

    /**
     * @notice Estimates calldata byte size for a list of encoded payloads.
     */
    function estimateCalldataBytes(bytes[] calldata payloads) external pure returns (uint256 totalBytes) {
        for (uint256 i = 0; i < payloads.length; i++) {
            totalBytes += payloads[i].length;
        }
    }
}
