// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { PERSONAL_HUNTER_BOW } from '../src/sim/content/personal_hunter_bow';
import { BagItemActionMenu } from '../src/ui/bag_item_action_menu';
import { itemCombatTooltipLines } from '../src/ui/item_combat_tooltip_view';
import {
  closeItemDetailsDialogForOwner,
  openItemDetailsDialog,
} from '../src/ui/item_details_dialog';
import type { IWorld } from '../src/world_api';

const id = '#item-details-dialog';

function mount() {
  document.body.innerHTML =
    '<div id="prompt-stack"></div><div id="ctx-menu"></div><div class="window" id="bags"><button>Bow</button></div><div class="window" id="char-window"><button>Equipped bow</button></div>';
  return {
    bags: document.getElementById('bags')!,
    char: document.getElementById('char-window')!,
    item: document.querySelector<HTMLButtonElement>('#bags button')!,
    worn: document.querySelector<HTMLButtonElement>('#char-window button')!,
    menu: document.getElementById('ctx-menu')!,
  };
}

afterEach(() => {
  for (const owner of document.querySelectorAll<HTMLElement>('.window')) {
    closeItemDetailsDialogForOwner(owner);
  }
  document.body.innerHTML = '';
});

describe('tap-to-inspect item details', () => {
  it('opens the actual current bow details from the phone action menu without equipping', () => {
    const { bags, item, menu } = mount();
    const equip = vi.fn();
    const action = new BagItemActionMenu({
      ctxMenu: {
        element: () => menu,
        place: () => {},
        bind: (activate) => {
          for (const row of menu.querySelectorAll<HTMLElement>('[data-act]')) {
            row.addEventListener('click', () => activate(row.dataset.act!));
          }
        },
      },
      world: () => ({ inventory: [] }) as unknown as IWorld,
      confirmDialog: vi.fn(),
      slotName: () => '',
      isMobileLayout: () => true,
      afterAction: vi.fn(),
    });
    action.open(
      PERSONAL_HUNTER_BOW,
      PERSONAL_HUNTER_BOW.id,
      {
        index: -1,
        opener: item,
        inspect: () =>
          openItemDetailsDialog(itemCombatTooltipLines(PERSONAL_HUNTER_BOW, undefined, 20), item),
        refuseNotHeld: vi.fn(),
      },
      50,
      50,
      equip,
    );
    menu.querySelector<HTMLElement>('[data-act="itemDetails"]')!.click();
    expect(equip).not.toHaveBeenCalled();
    expect(menu.style.display).toBe('none');
    const card = document.querySelector(id)!;
    expect(card.getAttribute('role')).toBe('dialog');
    expect(card.textContent).toContain('Auto Shot damage ×2');
    expect(card.textContent).toContain('Ranged skill damage ×3');
    expect(card.textContent).toContain('+1365 Attack Power');
    expect(bags.inert).toBe(true);
    card.querySelector('button')!.click();
    expect(document.querySelector(id)).toBeNull();
    expect(bags.inert).toBe(false);
    expect(document.activeElement).toBe(item);
  });

  it('supports equipped items and clears the modal when its own panel closes', () => {
    const { bags, char, worn } = mount();
    openItemDetailsDialog('<div>Equipped weapon stats</div>', worn);
    closeItemDetailsDialogForOwner(bags);
    expect(document.querySelector(id)?.textContent).toContain('Equipped weapon stats');
    closeItemDetailsDialogForOwner(char);
    expect(document.querySelector(id)).toBeNull();
    expect(char.inert).toBe(false);
  });
});
