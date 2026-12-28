import type { Card } from '../systems/Progression';

export interface Choice extends Card { swatch?:number; disabled?:boolean; pick: () => void }
export class UpgradePanel {
  private pack=false;
  private root = document.getElementById('upgrade-panel')!;
  private list = document.getElementById('upgrade-list')!;
  private back = document.getElementById('upgrade-back')!;
  private reroll = document.getElementById('upgrade-roll')!;

  show(title:string, note:string, choices:Choice[], cancel?:()=>void, roll?:()=>void, pack=false,discard=false) {
    this.pack=pack;
    this.list.classList.toggle('pack',pack);
    document.getElementById('choice-kind')!.textContent=pack?'FIELD PACK':'FIELD UPGRADES';
    this.reroll.textContent=pack?(discard?'[R] USE MODE':'[R] DISCARD MODE'):'[R] REROLL · 500 PTS';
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
      if(item.swatch){
        const sample=document.createElement('i');
        sample.className='finish-sample';
        sample.style.setProperty('--finish','#'+item.swatch.toString(16).padStart(6,'0'));
        button.appendChild(sample);
      }
      button.disabled=!!item.disabled;
      button.onclick = item.pick;
      this.list.appendChild(button);
    });
    this.back.hidden = !cancel;
    this.back.onclick = cancel ?? null;
    this.reroll.hidden = !roll;
    this.reroll.onclick = roll ?? null;
    this.root.classList.remove('hidden');
    window.addEventListener('keydown',this.key);
    (this.list.querySelector<HTMLButtonElement>('button:not(:disabled)')??this.back).focus();
  }

  private key = (event:KeyboardEvent) => {
    if (event.repeat) return;
    const index = /^Digit[1-9]$/.test(event.code)?Number(event.code.slice(-1))-1:-1;
    if (index >= 0) (this.list.children[index] as HTMLButtonElement)?.click();
    if ((event.code === 'Escape'||this.pack&&event.code==='KeyI') && !this.back.hidden) this.back.click();
    if (event.code === 'KeyR' && !this.reroll.hidden) this.reroll.click();
  };

  close() {
    window.removeEventListener('keydown',this.key);
    this.root.classList.add('hidden');
    this.list.replaceChildren();
    this.back.onclick = this.reroll.onclick = null;
  }
}
