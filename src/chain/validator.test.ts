import { describe, expect, it } from 'vitest'
import { UNIT } from './config'
import {
  gatesFor,
  handoverAt,
  nextBoundary,
  parseSessionKeys,
  type Candidate,
  type ValidatorRecord,
  type ValidatorSet,
} from './validator'

const ME = 'nu3oNksEGXV3Tsr4sBeRUpcfA5zYp4VvZ7t9uKVPMAe2UCo98'
const OTHER = 'nu2uaQWzSyDzXHrgd78sQL2871qL2LpPU6kHeeb4ETtXfnASg'
const STAKE = 200_000n * UNIT

const set = (over: Partial<ValidatorSet> = {}): ValidatorSet => ({
  sitting: [OTHER],
  elected: [OTHER],
  queued: [],
  ...over,
})

const record = (over: Partial<ValidatorRecord> = {}): ValidatorRecord => ({
  lock: null,
  cooldown: null,
  keys: { grandpa: '0x01' },
  voted: null,
  ...over,
})

describe('the next session boundary', () => {
  it('is the next multiple of the period, never the block the head is on', () => {
    expect(nextBoundary(0, 60, 0)).toBe(60)
    expect(nextBoundary(59, 60, 0)).toBe(60)
    expect(nextBoundary(60, 60, 0)).toBe(120)
    expect(nextBoundary(61, 60, 0)).toBe(120)
  })

  it('counts from the offset, which is the first boundary there is', () => {
    expect(nextBoundary(0, 60, 5)).toBe(5)
    expect(nextBoundary(4, 60, 5)).toBe(5)
    expect(nextBoundary(5, 60, 5)).toBe(65)
  })
})

describe('when a change signed now reaches the votes', () => {
  it('waits a session past the boundary for an account already picked', () => {
    expect(handoverAt(set({ elected: [ME] }), ME, 120, 60)).toBe(180)
  })

  it('comes at the boundary for one that sits and is not picked again', () => {
    expect(handoverAt(set({ sitting: [ME] }), ME, 120, 60)).toBe(120)
  })

  it('never comes for one that is not voting', () => {
    expect(handoverAt(set({ queued: [ME] }), ME, 120, 60)).toBeNull()
  })
})

describe('the current session key format', () => {
  it('accepts exactly a single 32-byte GRANDPA key', () => {
    const key = `0x${'ab'.repeat(32)}`
    expect(parseSessionKeys(key)).toEqual({ grandpa: key })
    expect(() => parseSessionKeys(key + 'cd'.repeat(32))).toThrow()
    expect(() => parseSessionKeys('0x1234')).toThrow()
    expect(() => parseSessionKeys(key.slice(2))).toThrow()
  })
})

describe('the checks lock runs before it takes an account', () => {
  const candidate = (over: Partial<Candidate> = {}): Candidate => ({
    address: ME,
    set: set(),
    record: record(),
    transferable: STAKE + UNIT,
    minBond: STAKE,
    amount: STAKE,
    height: 1_000,
    maxValidators: 1_000,
    ...over,
  })

  const failing = (over: Partial<Candidate>) =>
    Object.entries(gatesFor(candidate(over)))
      .filter(([, passes]) => !passes)
      .map(([gate]) => gate)

  it('all pass for a candidate that has done everything', () => {
    expect(failing({})).toEqual([])
  })

  it('turns away an account already picked or queued', () => {
    expect(failing({ set: set({ elected: [ME] }) })).toEqual(['membership'])
    expect(failing({ set: set({ queued: [ME] }) })).toEqual(['membership'])
  })

  it('blocks a sitting account from a second bond', () => {
    expect(failing({ set: set({ sitting: [ME] }) })).toEqual(['membership'])
  })

  it('counts the queue against the seats', () => {
    expect(failing({ set: set({ queued: [OTHER] }), maxValidators: 2 })).toEqual(['seats'])
  })

  it('requires keys, minimum bond and transferable funds with room for fees', () => {
    expect(failing({ record: record({ keys: null }) })).toEqual(['keys'])
    expect(failing({ amount: STAKE - 1n })).toEqual(['minimum'])
    expect(failing({ transferable: STAKE })).toEqual(['balance'])
    expect(failing({ record: record({ lock: { amount: STAKE, until: null, status: 'ExitRequested' } }) })).toEqual(['bond'])
  })

  it('bars a kicked account through the last block of its cooldown', () => {
    expect(failing({ record: record({ cooldown: 1_001 }) })).toEqual(['cooldown'])
    expect(failing({ record: record({ cooldown: 1_000 }) })).toEqual([])
  })
})
