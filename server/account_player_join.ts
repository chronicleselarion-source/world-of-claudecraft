import { PERSONAL_HUNTER_BOW_ID } from '../src/sim/content/personal_hunter_bow';
import type { Sim } from '../src/sim/sim';

/** Load character state, then stamp authenticated account identity. The identity
 * belongs to this host and must never be sourced from the saved character blob. */
export function addAccountPlayer(
  sim: Sim,
  accountId: number,
  characterId: number,
  cls: Parameters<Sim['addPlayer']>[0],
  name: string,
  state: NonNullable<Parameters<Sim['addPlayer']>[2]>['state'] | null,
  meta: Pick<
    NonNullable<Parameters<Sim['addPlayer']>[2]>,
    'accountLedger' | 'accountBuddyOwned' | 'bankBonus' | 'appearance'
  >,
): number {
  const pid = sim.addPlayer(cls, name, {
    state: state ?? undefined,
    characterId,
    accountLedger: meta.accountLedger,
    accountBuddyOwned: meta.accountBuddyOwned,
    bankBonus: meta.bankBonus,
    appearance: meta.appearance ?? null,
    tutorialGreetingSent: state === null,
  });
  const joined = sim.meta(pid)!;
  joined.accountId = accountId;
  // Opt-in on the private realm only. This is the authenticated, realm-unique
  // character name, not a value accepted by a gameplay command or saved blob.
  const owner = process.env.WOC_PERSONAL_BOW_CHARACTER?.trim().toLowerCase();
  if (process.env.WOC_TEST_ACCESS && owner && name.toLowerCase() === owner && cls === 'hunter') {
    // Stamp and balance travel together in the normal character save.
    if (joined.privateRealmGoldGrant !== 2) {
      // Legacy true means the first 250g was already delivered.
      const goldAlreadyGranted = joined.privateRealmGoldGrant === true ? 250 : 0;
      joined.copper += (5_250 - goldAlreadyGranted) * 10_000;
      joined.privateRealmGoldGrant = 2;
    }
    if (!joined.deedStats.itemsDiscovered.has(PERSONAL_HUNTER_BOW_ID)) {
      sim.addItemInstance(PERSONAL_HUNTER_BOW_ID, { boundTo: pid }, pid, 1, {
        source: 'private_realm:personal_grant',
      });
    }
  }
  return pid;
}
