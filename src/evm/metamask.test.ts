import { afterEach, describe, expect, it, vi } from 'vitest'
import { NETWORKS, UNIT } from '@/chain/config'
import { createMockRepository } from '@/chain/mock'
import { publicKeyOf } from '@/lib/address'
import { withdrawCall, withdrawFee } from './metamask'

const ALICE = 'nu7SVAyQhPoGBJfFg7di66oYTV2KVBBeCw3Gt9qTRE2zpSUyb'
const KEY = 'd43593c715fdd31c61141abd04a99fd6822c8558854ccde39a5684e7a56da27d'

describe('the call that brings funds back from the EVM', () => {
  it('is withdraw(bytes32,uint256) over the account and the amount', () => {
    expect(withdrawCall(publicKeyOf(ALICE), UNIT)).toBe(
      `0x040cf020${KEY}${'0de0b6b3a7640000'.padStart(64, '0')}`,
    )
  })

  it('pads both arguments to a full word, whatever they are', () => {
    const call = withdrawCall(`0x${KEY}`, 1n)

    expect(call).toHaveLength(2 + 8 + 64 + 64)
    expect(call.endsWith(`${'0'.repeat(63)}1`)).toBe(true)
  })

  it('takes the key with or without its prefix, since both name the same account', () => {
    expect(withdrawCall(KEY, UNIT)).toBe(withdrawCall(`0x${KEY}`, UNIT))
  })
})

describe('read-only fee estimation', () => {
  const FROM = '0xf24FF3a9CF04c71Dbc94D0b566f7A27B94566cac'
  afterEach(() => vi.unstubAllGlobals())

  for (const chainId of ['0x1', '0x7d1a']) {
    it(`prices directly through the selected Numen RPC without contacting MetaMask (${chainId})`, async () => {
      const facts = await createMockRepository().facts()
      const request = vi.fn(async () => chainId)
      vi.stubGlobal('ethereum', { request })
      const fetch = vi.fn(async (_url: string, options: RequestInit) => {
        const { method } = JSON.parse(String(options.body))
        return { ok: true, json: async () => ({ result: method === 'eth_estimateGas' ? '0x6086' : '0x3b9aca00' }) }
      })
      vi.stubGlobal('fetch', fetch)
      expect(await withdrawFee(NETWORKS.local, facts, FROM, `0x${KEY}`)).toBe(0x6086n * 0x3b9aca00n)
      expect(request).not.toHaveBeenCalled()
      expect(fetch.mock.calls.map(([url]) => url)).toEqual(['http://127.0.0.1:9944', 'http://127.0.0.1:9944'])
      expect(fetch.mock.calls.map(([, options]) => JSON.parse(String(options.body)).method)).toEqual(['eth_estimateGas', 'eth_gasPrice'])
    })
  }
})
