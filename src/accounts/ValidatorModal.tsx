import type { ReactNode } from 'react'
import { isHex } from '@polkadot/util'
import {
  useFacts,
  useFeesEstimate,
  useHead,
  useReadKeys,
  useValidatorFacts,
  useSymbol,
  useValidatorOf,
  useValidators,
} from '@/chain/queries'
import type { AccountBalance, ChainFacts, Operation } from '@/chain/types'
import {
  GATES,
  gatesFor,
  type ValidatorFacts,
  type ValidatorLock,
  type ValidatorRecord,
  type ValidatorSet,
} from '@/chain/validator'
import { publicKeyOf } from '@/lib/address'
import { amountOrZero, formatAmount } from '@/lib/balance'
import { waitFor, waitToTheMinute } from '@/lib/blocks'
import { Card, CardDescription } from '@/components/ui/card'
import { Empty } from '@/components/ui/empty'
import { FieldError } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { CopyButton } from '@/ui/CopyButton'
import { Facts } from '@/ui/Facts'
import { Field } from '@/ui/Field'
import { ModalFrame } from '@/ui/Modal'
import { TabBar, TabPanel, Tabs, type TabOption } from '@/ui/Tabs'
import { useDraft } from '@/ui/draft'
import { CallPage, SignerField, useCall, useSigning } from './Authorize'
import type { Account } from './types'

interface ValidatorModalProps {
  account: Account
  balance: AccountBalance | undefined
  signers: Account[]
  onClose: () => void
}

/** Everything a seat is worked out from, once the chain has answered for all of it. */
interface Chain {
  facts: ChainFacts & ValidatorFacts
  set: ValidatorSet
  record: ValidatorRecord
  height: number
}

type Page = 'seat' | 'keys'

const PAGES: TabOption<Page>[] = [
  { id: 'seat', label: 'Seat' },
  { id: 'keys', label: 'Session keys' },
]

const WARNING = 'mt-2.5 text-[12.5px] text-destructive'

const coins = (planck: bigint, symbol: string) => `${formatAmount(planck, { precision: 4 })} ${symbol}`

const blockAt = (block: number, height: number, blockSeconds: number | undefined) =>
  `block ${block.toLocaleString('en-US')}${
    blockSeconds && block > height ? `, ${waitToTheMinute(block - height, blockSeconds)}` : ''
  }`

export function ValidatorModal(props: ValidatorModalProps) {
  const [draft, patch] = useDraft(`validator:${props.account.address}`, { page: 'seat' as Page })
  const tabs = <TabBar options={PAGES} className="w-fit" />

  return (
    <Tabs value={draft.page} onChange={(page) => patch({ page })}>
      <ModalFrame onClose={props.onClose}>
        <TabPanel value="seat">
          <Seat {...props} tabs={tabs} />
        </TabPanel>
        <TabPanel value="keys">
          <Keys {...props} tabs={tabs} />
        </TabPanel>
      </ModalFrame>
    </Tabs>
  )
}

/** Joins while the account holds no running seat, and leaves once it does. */
function Seat({
  account,
  balance,
  signers,
  tabs,
  onClose,
}: ValidatorModalProps & { tabs: ReactNode }) {
  const { data: base, isError: baseError } = useFacts()
  const { data: validator, isError: validatorError } = useValidatorFacts()
  const { data: set, isError: setError } = useValidators()
  const { data: record, isError: recordError } = useValidatorOf(account.address)
  const head = useHead()
  const [draft, patch] = useDraft(`validatorBond:${account.address}`, { amount: null as string | null })
  const call = useCall(onClose)
  const { signer, bench, choose, wrap, submit, needsPassword } = useSigning(account, signers)
  const symbol = useSymbol()

  const failed = baseError || validatorError || setError || recordError
  const chain = !failed && base && validator && set && record && head
    ? { facts: { ...base, ...validator }, set, record, height: head.number } : null
  const active = record?.lock?.status === 'Active' ? record.lock : null
  const value = draft.amount ?? (validator ? formatAmount(validator.minBond, { precision: 18, pad: false, grouped: false }) : '')
  const amount = amountOrZero(value)
  const joining = chain && !record?.lock && balance ? gatesFor({
    address: account.address, set: chain.set, record: chain.record,
    transferable: balance.transferable, amount, height: chain.height,
    minBond: chain.facts.minBond, maxValidators: chain.facts.maxValidators,
  }) : null
  const eligible = Boolean(chain && (active || (joining && GATES.every(gate => joining[gate]))))
  const operation: Operation = active ? { kind: 'requestExit' } : { kind: 'lockStake', amount }
  const wrapped = eligible ? wrap(operation) : null
  const fee = useFeesEstimate(wrapped ? [{ from: signer.address, operation: wrapped }] : [])
  const affordable = balance !== undefined && fee !== undefined &&
    balance.transferable >= (active ? 0n : amount) + fee
  const allowed = eligible && affordable

  return (
    <CallPage
      title="Validator seat"
      submitLabel={active ? 'Leave the set' : 'Join the set'}
      danger={active !== null}
      busy={call.busy}
      disabled={!allowed}
      aside={tabs}
      from={signer.address}
      needsPassword={needsPassword}
      operation={wrapped}
      password={call.password}
      onPassword={call.setPassword}
      error={call.error}
      onClose={onClose}
      onSubmit={() => allowed ? call.run(submit(operation, call.password)) : call.refuse('Validator data or eligibility is unavailable')}
    >
      {failed ? (
        <Empty className="mt-0 p-6">Validator information is unavailable. Check the RPC or update the wallet before signing.</Empty>
      ) : chain && record?.lock ? (
        <BondDetails chain={chain} lock={record.lock} address={account.address} />
      ) : joining && chain && balance ? (
        <>
          <Field label={`Bond amount (${symbol})`}>
            <Input inputMode="decimal" value={value} onChange={event => patch({ amount: event.target.value })} />
          </Field>
          <Card variant="muted" size="sm">
            <Facts rows={[
              { name: 'minimum bond', value: coins(chain.facts.minBond, symbol), bad: !joining.minimum },
              { name: 'transferable', value: coins(balance.transferable, symbol), bad: !joining.balance },
              { name: 'session keys', value: joining.keys ? 'registered' : 'none, set them under Session keys', bad: !joining.keys },
              { name: 'seats', value: `${chain.set.elected.length + chain.set.queued.length} / ${chain.facts.maxValidators}`, bad: !joining.seats },
              { name: 'membership', value: joining.membership ? 'not in the set' : 'already sitting or queued', bad: !joining.membership },
              { name: 'cooldown', value: joining.cooldown ? 'none' : blockAt(chain.record.cooldown!, chain.height, chain.facts.blockSeconds), bad: !joining.cooldown },
            ]} />
          </Card>
          <p className={WARNING}>Bonded funds move into escrow. After leaving, unbonding takes {waitFor(chain.facts.unbondingDuration, chain.facts.blockSeconds)}; keep your node online until departure. Leave enough transferable balance for fees. The runtime decides eligibility and session assignment.</p>
        </>
      ) : (
        <Empty className="mt-0 p-6">Reading the chain…</Empty>
      )}
      {eligible && !affordable && <FieldError>{fee === undefined ? "Waiting for the runtime fee estimate." : "Insufficient transferable balance for the bond and fee."}</FieldError>}
      <SignerField account={account} signer={signer} bench={bench} onChange={choose} />
    </CallPage>
  )
}

function BondDetails({ chain, lock, address }: { chain: Chain; lock: ValidatorLock; address: string }) {
  const symbol = useSymbol()
  const { facts, record, set, height } = chain
  const at = (block: number) => blockAt(block, height, facts.blockSeconds)
  const membership = set.sitting.includes(address) ? 'sitting' : set.elected.includes(address) ? 'elected' : set.queued.includes(address) ? 'pending' : 'not in the set'
  return (
    <>
      <Card variant="muted" size="sm">
        <Facts rows={[
          { name: 'bond', value: coins(lock.amount, symbol) },
          { name: 'status', value: lock.status },
          { name: 'membership', value: membership },
          ...(record.voted === null ? [] : [{ name: 'verified GRANDPA vote', value: record.voted ? 'recorded this session' : 'not recorded yet' }]),
          { name: 'unlock block', value: lock.until === null ? 'not scheduled yet' : at(lock.until) },
          { name: 'cooldown', value: record.cooldown === null || record.cooldown <= height ? 'none' : at(record.cooldown) },
        ]} />
      </Card>
      <p className={WARNING}>
        {lock.status === 'Active' ? 'Requesting exit does not immediately release the bond. A sitting or queued validator must finish its committed session. ' : 'The existing bond is still held in escrow. This wallet waits for payout before offering another bond. '}
        Unbonding takes {waitFor(facts.unbondingDuration, facts.blockSeconds)} after departure. The runtime schedules the exact unlock block and payout. Keep the node online while it is still sitting.
      </p>
    </>
  )
}

/**
 * The keys a node votes with. The node makes them along with a proof bound to
 * this account, and the dialog only carries both to the chain.
 */
function Keys({ account, signers, tabs, onClose }: ValidatorModalProps & { tabs: ReactNode }) {
  const [draft, patch, drop] = useDraft(`sessionKeys:${account.address}`, { keys: '', proof: '' })
  const { data: base, isError: baseError } = useFacts()
  const { data: validator, isError: validatorError } = useValidatorFacts()
  const facts = base && validator ? { ...base, ...validator } : null
  const { data: set, isError: setError } = useValidators()
  const { data: record, isError: recordError } = useValidatorOf(account.address)
  const call = useCall(onClose)
  const { signer, bench, choose, wrap, submit, needsPassword } = useSigning(account, signers)

  const keys = draft.keys.trim()
  const proof = draft.proof.trim()
  const { data: pasted, isError: unreadable } = useReadKeys(keys)
  const proven = isHex(proof) && proof.length > 2 && proof.length % 2 === 0
  const ready = Boolean(facts && set && record && !baseError && !validatorError && !setError && !recordError)
  const operation: Operation | null = ready && pasted && proven ? { kind: 'setKeys', keys, proof } : null

  const command = `curl -H "Content-Type: application/json" -d '{"id":1,"jsonrpc":"2.0","method":"author_rotateKeysWithOwner","params":["${publicKeyOf(account.address)}"]}' http://localhost:9944`

  const form = () => {
    if (!ready) return call.refuse('Validator information is unavailable')
    if (!pasted) return call.refuse('Paste the keys the node answered with')
    if (!proven) return call.refuse('Paste the proof the node answered with')

    return call.run(submit({ kind: 'setKeys', keys, proof }, call.password), { sent: drop })
  }

  return (
    <CallPage
      title="Session keys"
      submitLabel="Sign and send"
      busy={call.busy}
      aside={tabs}
      from={signer.address}
      needsPassword={needsPassword}
      disabled={!operation}
      operation={operation && wrap(operation)}
      password={call.password}
      onPassword={call.setPassword}
      error={call.error}
      onClose={onClose}
      onSubmit={form}
    >
      <Card variant="muted" size="sm">
        <CardDescription>Registered now</CardDescription>
        <Facts
          rows={
            !record
              ? [{ name: 'keys', value: 'reading the chain…' }]
              : record.keys
                ? [
                    { name: 'grandpa', value: record.keys.grandpa },
                  ]
                : [{ name: 'keys', value: 'none' }]
          }
        />
      </Card>

      <Card variant="muted" size="sm" className="mt-2.5">
        <CardDescription>Run on the validator node</CardDescription>
        <div className="flex items-start gap-1.5">
          <code className="min-w-0 flex-1 font-mono text-[12px] break-all text-muted-foreground">
            {command}
          </code>
          <CopyButton text={command} label="Copy the command" />
        </div>
      </Card>

      <Field label="Keys" className="mt-3.5">
        <Input
          className="font-mono"
          value={draft.keys}
          placeholder="0x…"
          autoComplete="off"
          spellCheck={false}
          onChange={(event) => patch({ keys: event.target.value })}
        />
      </Field>
      <FieldError>{unreadable && 'Not the session keys this chain takes'}</FieldError>

      <Field label="Proof">
        <Input
          className="font-mono"
          value={draft.proof}
          placeholder="0x…"
          autoComplete="off"
          spellCheck={false}
          onChange={(event) => patch({ proof: event.target.value })}
        />
      </Field>
      <FieldError>{proof !== '' && !proven && 'Not a 0x hex string'}</FieldError>

      {pasted && (
        <Card variant="muted" size="sm" className="mt-2.5">
          <CardDescription>Pasted</CardDescription>
          <Facts
            rows={[
              { name: 'grandpa', value: pasted.grandpa },
            ]}
          />
        </Card>
      )}

      {set && (set.sitting.includes(account.address) || set.elected.includes(account.address) || set.queued.includes(account.address)) && (
        <p className={WARNING}>
          Keep the node holding the current keys running until the new keys are actually active in the validator session.
        </p>
      )}

      <SignerField account={account} signer={signer} bench={bench} onChange={choose} />
    </CallPage>
  )
}
