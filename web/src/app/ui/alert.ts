import { Component, computed, input } from '@angular/core';
import { Icon, IconName } from './icon';

type Tone = 'info' | 'success' | 'danger';

const ICONS: Record<Tone, IconName> = {
  info: 'info',
  success: 'circle-check',
  danger: 'circle-alert',
};

/** Form-level message. Danger alerts are announced at once (role=alert), the others politely (role=status). */
@Component({
  selector: 'app-alert',
  imports: [Icon],
  template: `
    <app-icon [name]="icon()" />
    <div class="text"><ng-content /></div>
  `,
  styleUrl: './alert.scss',
  host: {
    '[class]': "'alert alert--' + tone()",
    '[attr.role]': "tone() === 'danger' ? 'alert' : 'status'",
  },
})
export class Alert {
  readonly tone = input<Tone>('info');
  protected readonly icon = computed(() => ICONS[this.tone()]);
}
