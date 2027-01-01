/** Validator bonds are held in escrow, and unlock only after departure and unbonding. */
export type LockStatus = 'Active' | 'ExitRequested' | 'Kicked'

export interface ValidatorLock {
  amount: bigint
  /** Runtime-scheduled unlock block; null while not yet scheduled. */
  until: number | null
  status: LockStatus
}

export interface SessionKeys {
  grandpa: string
}

export interface ValidatorSet {
  sitting: string[]
  elected: string[]
  queued: string[]
}

export interface ValidatorRecord {
  lock: ValidatorLock | null
  cooldown: number | null
  keys: SessionKeys | null
  /** Verified GRANDPA vote in the current session; null outside the sitting set. */
  voted: boolean | null
}

export interface ValidatorFacts {
  minBond: bigint
  unbondingDuration: number
  maxValidators: number
  sessionPeriod: number
  sessionOffset: number
}

export function nextBoundary(height: number, period: number, offset: number): number {
  if (height < offset) return offset
  return offset + (Math.floor((height - offset) / period) + 1) * period
}

export function handoverAt(set: ValidatorSet, address: string, boundary: number, period: number): number | null {
  if (set.elected.includes(address)) return boundary + period
  if (set.sitting.includes(address)) return boundary
  return null
}

/** Only a single GRANDPA public key is registered by the current runtime. */
export function parseSessionKeys(hex: string): SessionKeys {
  const value = hex.trim()
  if (!/^0x[0-9a-f]{64}$/i.test(value)) throw new Error('Not the session keys this chain takes')
  return { grandpa: value.toLowerCase() }
}

export const GATES = ['membership', 'bond', 'seats', 'keys', 'cooldown', 'minimum', 'balance'] as const
export type Gate = (typeof GATES)[number]

export interface Candidate {
  address: string
  set: ValidatorSet
  record: ValidatorRecord
  transferable: bigint
  amount: bigint
  height: number
  minBond: bigint
  maxValidators: number
}

/**
 * Wallet preflight, not consensus. Existing exit/kicked bonds remain visible,
 * but re-bonding before payout is deliberately not offered by this wallet.
 * The chain itself is the final authority.
 */
export function gatesFor(candidate: Candidate): Record<Gate, boolean> {
  const { address, set, record } = candidate
  return {
    membership: !set.sitting.includes(address) && !set.elected.includes(address) && !set.queued.includes(address),
    bond: record.lock === null,
    seats: set.elected.length + set.queued.length < candidate.maxValidators,
    keys: record.keys !== null,
    cooldown: record.cooldown === null || record.cooldown <= candidate.height,
    minimum: candidate.amount >= candidate.minBond && candidate.amount < (1n << 128n),
    balance: candidate.transferable > candidate.amount,
  }
}
