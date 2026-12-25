import type { Card } from '../systems/Progression';

export interface Choice extends Card { pick: () => void }
export class UpgradePanel {
  private root = document.getElementById('upgrade-panel')!;
  private list = document.getElementById('upgrade-list')!;
  private back = document.getElementById('upgrade-back')!;
  private reroll = document.getElementById('upgrade-roll')!;

  show(title:string, note:string, choices:Choice[], cancel?:()=>void, roll?:()=>void) {
    document.getElementById('upgrade-title')!.textContent = title;
    document.getElementById('upgrade-note')!.textContent = note;
    this.list.replaceChildren();
    choices.forEach((item,i) => {
      const button = document.createElement('button');
      button.className = 'upgrade-card';
      button.style.setProperty('--ink',item.color);
      for (const [tag,value] of [['small','0'+(i+1)+'  /  '+item.category],['strong',item.name],['span',item.detail]]) {
        const el = document.createElement(tag);
        el.textContent = value;
        button.appendChild(el);
      }
      button.onclick = item.pick;
      this.list.appendChild(button);
    });
    this.back.hidden = !cancel;
    this.back.onclick = cancel ?? null;
    this.reroll.hidden = !roll;
    this.reroll.onclick = roll ?? null;
    this.root.classList.remove('hidden');
    window.addEventListener('keydown',this.key);
    this.list.querySelector('button')?.focus();
  }

  private key = (event:KeyboardEvent) => {
    if (event.repeat) return;
    const index = ['Digit1','Digit2','Digit3'].indexOf(event.code);
    if (index >= 0) (this.list.children[index] as HTMLButtonElement)?.click();
    if (event.code === 'Escape' && !this.back.hidden) this.back.click();
    if (event.code === 'KeyR' && !this.reroll.hidden) this.reroll.click();
  };

  close() {
    window.removeEventListener('keydown',this.key);
    this.root.classList.add('hidden');
    this.list.replaceChildren();
    this.back.onclick = this.reroll.onclick = null;
  }
}
