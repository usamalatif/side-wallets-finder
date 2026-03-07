export const DETECTION = {
  FRESH_WALLET_TX_THRESHOLD: 10,
  BUNDLE_WALLET_MIN: 3,
  BUNDLE_BLOCK_WINDOW: 3,
  CONFIDENCE_ALERT_THRESHOLD: 70,
  BIRDEYE_CACHE_TTL: 60,
  BIRDEYE_DAILY_LIMIT: 1000,
  // Minimum SOL for a transfer to be considered wallet funding (not rent/fees)
  // Token account rent = ~0.002 SOL, real side wallet funding is 0.05+ SOL
  MIN_SOL_OUT_AMOUNT: 0.05,
} as const;

/**
 * Known Solana program addresses that are NOT user wallets.
 * SOL transfers to these should never be treated as side wallet funding.
 */
export const KNOWN_PROGRAMS = new Set([
  '11111111111111111111111111111111',            // System Program
  'TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA', // SPL Token Program
  'Token2022Jm3hRjXmXb3KMSmTGc2CkVbLDBQNhpR9',  // Token-2022
  'ATokenGPvbdGVxr1b2hvZbsiqW5xWH25efTNsLJe1bKP', // Associated Token Account
  'ComputeBudget111111111111111111111111111111',  // Compute Budget
  'metaqbxxUerdq28cj1RbAWkYQm3ybzjb6a8bt518x1s', // Metaplex Token Metadata
  'MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr', // Memo Program
  'Stake11111111111111111111111111111111111111',  // Stake Program
  'Vote111111111111111111111111111111111111111h8', // Vote Program
  // DEX / AMM programs
  '675kPX9MHTjS2zt1qfr1NYHuzeLXfQM9H24wFSUt1Mp8', // Raydium AMM v4
  'CAMMCzo5YL8w4VFF8KVHrK22GGUsp5VTaW7grrKgrWqK', // Raydium CLMM
  'whirLbMiicVdio4qvUfM5KAg6Ct8VwpYzGff3uctyCc',  // Orca Whirlpool
  '9W959DqEETiGZocYWCQPaJ6sBmUzgfxXfqGeTEdp3aQP', // Orca v2
  'JUP6LkbZbjS1jKKwapdHNy74zcZ3tLUZoi5QNyVTaV4',  // Jupiter v6
  'JUP4Fb2cqiRUcaTHdrPC8h2gNsA2ETXiPDD33WcGuJB',  // Jupiter v4
  '6EF8rrecthR5Dkzon8Nwu78hRvfCKubJ14M5uBEwF6P',  // Pump.fun
  'srmqPvymJeFKQ4zGQed1GFppgkRHL9kaELCbyksJtPX',  // Serum DEX v3
  'EhhTKczWMGQt46ynNeRX1WfeagwwJd7ufHvCDjRxjo5Q',  // Drift v2
  'PhoeNiXZ8ByJGLkxNfZRnkUfjvmuYqLR89jjFHGqdXY',  // Phoenix DEX
  'MFv2hWf31Z9kbCa1snEPdcgp168W4CkLcnEQ1FqKe8K',  // Marginfi
]);

export const CONFIDENCE_WEIGHTS = {
  FUNDED_BY_KOL: 35,
  BUNDLE_CO_OCCURRENCE: 25,
  BEHAVIORAL_SIMILARITY: 20,
  COMMON_FUNDER: 12,
  SUPPLY_RECEIPT: 8,
} as const;
