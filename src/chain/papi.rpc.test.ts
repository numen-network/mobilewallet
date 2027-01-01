import { afterAll, describe, expect, it } from 'vitest'
import { NETWORKS, UNIT } from './config'
import { createPapiRepository } from './papi'

// Public development address only. No secret, signer or submit call is used.
const ADDRESS = 'nu7SVAyQhPoGBJfFg7di66oYTV2KVBBeCw3Gt9qTRE2zpSUyb'
const repository = createPapiRepository(NETWORKS.mainnet)
afterAll(() => repository.disconnect())

describe('mainnet read-only runtime compatibility', () => {
  it('reads network facts independently from validator features', async () => {
    const facts = await repository.facts()
    expect(facts.evmChainId).toBe(32026)
    expect(facts.symbol).toBe('NUMN')
    expect(facts.decimals).toBe(18)
    console.info('Runtime facts OK:', facts.symbol, facts.evmChainId, facts.blockSeconds)
  })

  it('reads validator bond rules and state', async () => {
    const facts = await repository.validatorFacts()
    expect(facts.minBond).toBeGreaterThan(0n)
    expect(facts.unbondingDuration).toBeGreaterThan(0)
    const [set, entry] = await Promise.all([repository.validators(), repository.validatorOf(ADDRESS)])
    expect(Array.isArray(set.sitting)).toBe(true)
    expect(entry).toHaveProperty('lock')
    console.info('Validator minimum:', String(facts.minBond / UNIT), 'NUMN; unbonding blocks:', facts.unbondingDuration, 'sitting:', set.sitting.length)
  })

  it('decodes a GRANDPA key, rejects the old 64-byte layout, and estimates fees without broadcast', async () => {
    const key = `0x${'ab'.repeat(32)}`
    expect(await repository.readKeys(key)).toEqual({ grandpa: key })
    await expect(repository.readKeys(key + 'cd'.repeat(32))).rejects.toThrow()
    const facts = await repository.validatorFacts()
    const transfer = await repository.estimateFee(ADDRESS, { kind: 'transfer', to: ADDRESS, amount: UNIT })
    const bond = await repository.estimateFee(ADDRESS, { kind: 'lockStake', amount: facts.minBond })
    expect(transfer).toBeGreaterThan(0n)
    expect(bond).toBeGreaterThan(0n)
    console.info('Read-only fee estimates:', transfer.toString(), bond.toString())
  })

  it('reads governance and EVM token metadata', async () => {
    const [tracks, referenda, issuance, tokens] = await Promise.all([
      repository.tracks(), repository.referenda(), repository.activeIssuance(), repository.tokens(),
    ])
    expect(tracks.length).toBeGreaterThan(0)
    expect(Array.isArray(referenda)).toBe(true)
    expect(issuance).toBeGreaterThan(0n)
    expect(Array.isArray(tokens)).toBe(true)
  })

  it('obtains an actual balance subscription without a signer', async () => {
    const balance = await new Promise<bigint>((resolve, reject) => {
      const timer = setTimeout(() => { unsubscribe(); reject(new Error('Balance timeout')) }, 20_000)
      const unsubscribe = repository.subscribeBalance(ADDRESS, (value) => {
        clearTimeout(timer)
        unsubscribe()
        resolve(value.free)
      })
    })
    expect(balance).toBeGreaterThanOrEqual(0n)
  })
})
