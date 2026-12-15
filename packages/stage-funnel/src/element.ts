import { CSV_BYTE_ORDER_MARK } from '../../chart-core/src/csv.js';
import { ModalController } from '../../chart-core/src/ui/modal-controller.js';
import { setDisclosure, toggleDisclosure } from '../../chart-core/src/ui/disclosure.js';
import { renderSafeHtml, safeHtmlToText } from '../../chart-core/src/content.js';
import { upgradeOwnProperties } from '../../chart-core/src/ui/upgrade-properties.js';
import {
  buildStageFunnelCsv,
  buildStageFunnelModel,
  buildStageFunnelTable,
  formatMessage,
  resolveConfig,
  validateStageFunnelData,
  type A11yStageFunnelConfig,
  type A11yStageFunnelGroup,
  type A11yStageFunnelStage,
  type A11yStageFunnelUnitLabel,
  type A11yStageFunnelValueFormatter,
  type MessageDictionary,
  type MessageKey,
  type StageFunnelGroupRow,
  type StageFunnelLoss,
  type StageFunnelModel,
  type StageFunnelStageRow,
  type StageFunnelValidationFailure
} from './core.js';

export interface A11yStageFunnelTheme {
  color?: string;
  track?: string;
  text?: string;
  muted?: string;
  border?: string;
  focus?: string;
  surface?: string;
  highlight?: string;
  space?: string;
  font?: string;
  fontSize?: string;
  titleFontSize?: string;
  lineHeight?: string;
  barHeight?: string;
  borderRadius?: string;
  buttonRadius?: string;
}

export interface A11yStageFunnelStageChangeDetail {
  stageId: string | null;
  stage: A11yStageFunnelStage | null;
}

const TAG = 'a11y-stage-funnel';
const DATA_VIEW_VALUES = ['dialog', 'inline', 'none'];
const PERCENT_SCALE_VALUES = ['whole', 'fraction'];
let serial = 0;

// Authored rich text (context, explanation, definitions, data note) carries no focus keys of its own.
// Its focusable elements are remembered by their scope and position, so a rerender can return focus.
const FOCUSABLE = 'a[href], button, input, select, textarea, [tabindex]:not([tabindex="-1"])';
function authoredFocusKey(active: HTMLElement | null): string | undefined {
  const scope = active?.closest<HTMLElement>('[data-focus-scope]');
  if (!active || !scope) return undefined;
  return `authored:${scope.dataset.focusScope}:${Array.from(scope.querySelectorAll(FOCUSABLE)).indexOf(active)}`;
}
function findAuthoredFocus(host: HTMLElement, key: string): HTMLElement | undefined {
  const match = /^authored:(.*):(-?\d+)$/.exec(key);
  if (!match) return undefined;
  const scope = Array.from(host.querySelectorAll<HTMLElement>('[data-focus-scope]')).find(node => node.dataset.focusScope === match[1]);
  if (!scope) return undefined;
  const items = Array.from(scope.querySelectorAll<HTMLElement>(FOCUSABLE)).filter(node => !node.closest('[hidden]'));
  // Fall back to the scope's last focusable item, or none, so the heading fallback can run.
  return items[Number(match[2])] ?? items[items.length - 1];
}

export class A11yStageFunnelElement extends HTMLElement {
  static readonly observedAttributes = [
    'chart-title', 'subtitle', 'locale', 'filtered', 'suppressed', 'heading-level',
    'data-view', 'percent-scale', 'messages', 'selected-stage'
  ];
  #data: A11yStageFunnelStage[] = [];
  #dataError: StageFunnelValidationFailure | null = null;
  #groups: A11yStageFunnelGroup[] | undefined;
  #allLabel = '';
  #unitLabel: A11yStageFunnelUnitLabel | undefined;
  #config: A11yStageFunnelConfig = {};
  #messages: MessageDictionary = {};
  #theme: A11yStageFunnelTheme = {};
  #formatValue: A11yStageFunnelValueFormatter | undefined;
  #context = '';
  #explanation = '';
  #dataNote = '';
  #modal: ModalController | undefined;
  #dialog: HTMLDialogElement | undefined;
  #dialogLayer = document.createElement('div');
  #opener: HTMLButtonElement | undefined;
  #openReasons = new Set<string>();
  #resetExplanation = false;
  #resetGlossary = false;
  #inlineDataOpen = false;
  #messagesInvalid = false;
  #queued = false;
  #reopenDialog = false;
  #hasRendered = false;
  #dirtyData = false;
  #announceSelection = false;
  #liveGeneration = 0;
  #id = ++serial;
  readonly instanceId = `${TAG}-${this.#id}`;
  #live = document.createElement('div');
  #themeProperties = new Set<string>();
  #root = document.createElement('div');

  constructor() {
    super();
    this.#root.className = `${TAG}__root`;
    this.#dialogLayer.className = `${TAG}__dialog-layer`;
    this.#live.className = `${TAG}__visually-hidden`;
    this.#live.setAttribute('role', 'status');
    this.#live.setAttribute('aria-live', 'polite');
  }

  get chartTitle() { return this.getAttribute('chart-title') ?? ''; }
  set chartTitle(v: string) { this.setAttribute('chart-title', v ?? ''); }
  get subtitle() { return this.getAttribute('subtitle') ?? ''; }
  set subtitle(v: string) { this.setAttribute('subtitle', v ?? ''); }
  get locale() { return this.getAttribute('locale')?.trim() || this.#config.locale || 'en-US'; }
  set locale(v: string) { if (v) this.setAttribute('locale', v); else this.removeAttribute('locale'); }
  get filtered() { return this.hasAttribute('filtered'); }
  set filtered(v: boolean) { this.toggleAttribute('filtered', !!v); }
  get suppressed() { return this.hasAttribute('suppressed'); }
  set suppressed(v: boolean) { this.toggleAttribute('suppressed', !!v); }
  get selectedStageId(): string | null { return this.getAttribute('selected-stage') || null; }
  set selectedStageId(v: string | null) { if (v) this.setAttribute('selected-stage', v); else this.removeAttribute('selected-stage'); }

  /** Stages as supplied, with suppressed zeros reported as null so protected values never leave the chart. */
  get data(): A11yStageFunnelStage[] {
    const hide = (value: number | null) => this.suppressed && value === 0 ? null : value;
    return this.#data.map(stage => ({ ...stage, value: hide(stage.value),
      ...(stage.reasons ? { reasons: stage.reasons.map(reason => ({ ...reason, value: hide(reason.value) })) } : {}) }));
  }
  set data(v: A11yStageFunnelStage[]) {
    const result = validateStageFunnelData(v);
    if (result.valid && !this.#dataError && JSON.stringify(result.data) === JSON.stringify(this.#data)) return;
    this.#dirtyData = true;
    if (result.valid) {
      this.#data = result.data;
      this.#dataError = null;
    } else {
      this.#data = [];
      this.#dataError = result;
      this.#dispatchError(result.code, formatMessage(result.code, this.#messages, result.params));
    }
    this.#queue();
  }
  get groups(): A11yStageFunnelGroup[] | undefined { return this.#groups ? structuredClone(this.#groups) : undefined; }
  set groups(v: A11yStageFunnelGroup[] | undefined) {
    this.#groups = Array.isArray(v) ? structuredClone(v) : undefined;
    this.#dirtyData = true;
    this.#queue();
  }
  get allLabel() { return this.#allLabel; }
  set allLabel(v: string) { this.#allLabel = v ?? ''; this.#queue(); }
  get unitLabel(): A11yStageFunnelUnitLabel | undefined { return this.#unitLabel ? { ...this.#unitLabel } : undefined; }
  set unitLabel(v: A11yStageFunnelUnitLabel | undefined) {
    this.#unitLabel = v && typeof v === 'object' && typeof v.other === 'string' ? { ...v } : undefined;
    this.#queue();
  }
  get config(): A11yStageFunnelConfig { return { ...this.#config }; }
  set config(v: A11yStageFunnelConfig) {
    this.#resetExplanation = v?.explanationExpanded !== this.#config.explanationExpanded;
    this.#resetGlossary = v?.glossaryExpanded !== this.#config.glossaryExpanded;
    this.#config = v && typeof v === 'object' ? { ...v } : {};
    this.#queue();
  }
  get messages(): MessageDictionary { return { ...this.#messages }; }
  set messages(v: MessageDictionary) {
    this.#messagesInvalid = false;
    this.#messages = v && typeof v === 'object' ? { ...v } : {};
    this.#queue();
  }
  get theme(): A11yStageFunnelTheme { return { ...this.#theme }; }
  set theme(v: A11yStageFunnelTheme) { this.#theme = v && typeof v === 'object' ? { ...v } : {}; this.#queue(); }
  get formatValue() { return this.#formatValue; }
  set formatValue(v: A11yStageFunnelValueFormatter | undefined) { this.#formatValue = v; this.#queue(); }
  get context() { return this.#context; }
  set context(v: string) { this.#context = v ?? ''; this.#queue(); }
  get explanation() { return this.#explanation; }
  set explanation(v: string) { this.#explanation = v ?? ''; this.#queue(); }
  get dataNote() { return this.#dataNote; }
  set dataNote(v: string) { this.#dataNote = v ?? ''; this.#queue(); }

  connectedCallback() {
    upgradeOwnProperties(this);
    if (!this.#root.isConnected) this.append(this.#root, this.#dialogLayer, this.#live);
    this.#queue();
  }
  disconnectedCallback() {
    this.#reopenDialog = this.#modal?.isOpen ?? false;
    this.#modal?.destroy();
  }
  attributeChangedCallback(name: string, old: string | null, value: string | null) {
    if (old === value) return;
    if (name === 'suppressed') this.#dirtyData = true;
    if (name === 'messages') {
      try {
        const parsed: unknown = value ? JSON.parse(value) : {};
        if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed) || Object.values(parsed).some(v => typeof v !== 'string'))
          throw new Error('Invalid messages');
        this.#messages = parsed as MessageDictionary;
        this.#messagesInvalid = false;
      } catch {
        this.#messages = {};
        this.#messagesInvalid = true;
        this.#dispatchError('invalid-messages', formatMessage('invalidMessages', this.#messages));
      }
    }
    this.#queue();
  }

  #dispatch<T>(name: string, detail: T) {
    this.dispatchEvent(new CustomEvent(`${TAG}-${name}`, { bubbles: true, detail }));
  }
  #dispatchError(code: string, message: string) { this.#dispatch('error', { code, message }); }
  #queue() {
    if (!this.isConnected || this.#queued) return;
    this.#queued = true;
    queueMicrotask(() => {
      this.#queued = false;
      if (this.isConnected) this.#render();
    });
  }

  #select(stageId: string | null) {
    if (stageId === this.selectedStageId) return;
    this.selectedStageId = stageId;
    this.#announceSelection = true;
    const stage = stageId ? this.data.find(item => item.id === stageId) ?? null : null;
    this.#dispatch<A11yStageFunnelStageChangeDetail>('stage-change', { stageId, stage });
  }

  #render() {
    const root = this.#root;
    const active = this.contains(document.activeElement) ? document.activeElement as HTMLElement : null;
    const wasOpen = this.#reopenDialog || !!this.#modal?.isOpen;
    const explanationButton = root.querySelector('[data-focus-key=explanation]');
    const glossaryButton = root.querySelector('[data-focus-key=glossary]');
    const explanationOpen = explanationButton?.getAttribute('aria-expanded') === 'true';
    const glossaryOpen = glossaryButton?.getAttribute('aria-expanded') === 'true';
    this.#reopenDialog = false;
    const focusKey = active?.dataset.focusKey ?? authoredFocusKey(active) ?? (active?.closest('dialog') ? 'data' : undefined);
    if (!wasOpen) {
      this.#modal?.destroy();
      this.#modal = undefined;
      this.#dialog = undefined;
      this.#dialogLayer.replaceChildren();
    }
    root.replaceChildren();
    // Every render clears the live region and cancels any pending announcement, so a value
    // announced earlier never outlives the model that produced it, whatever announceChanges says.
    const liveGeneration = ++this.#liveGeneration;
    this.#live.textContent = '';
    // Take this render's flags now, so changes made by event listeners below stay pending for the next render.
    const dirtyData = this.#dirtyData;
    const announceSelection = this.#announceSelection;
    this.#dirtyData = false;
    this.#announceSelection = false;
    const attr = (name: string) => this.getAttribute(name);
    const c = resolveConfig({
      ...this.#config,
      ...(this.hasAttribute('locale') ? { locale: attr('locale')! } : {}),
      ...(this.hasAttribute('heading-level') ? { headingLevel: Number(attr('heading-level')) as 1 | 2 | 3 | 4 | 5 | 6 } : {}),
      // A valid attribute takes precedence over config; invalid values fall through to config.
      ...(DATA_VIEW_VALUES.includes(attr('data-view') ?? '') ? { dataView: attr('data-view') as 'dialog' | 'inline' | 'none' } : {}),
      ...(PERCENT_SCALE_VALUES.includes(attr('percent-scale') ?? '') ? { percentScale: attr('percent-scale') as 'whole' | 'fraction' } : {})
    });
    const t = (key: MessageKey, values?: Record<string, unknown>) => formatMessage(key, this.#messages, values);
    const model = buildStageFunnelModel(this.#data, {
      config: c,
      messages: this.#messages,
      suppressed: this.suppressed,
      filtered: this.filtered,
      selectedStageId: c.mode === 'single' ? this.selectedStageId : null,
      ...(this.#groups ? { groups: this.#groups } : {}),
      ...(this.#allLabel ? { allLabel: this.#allLabel } : {}),
      ...(this.#unitLabel ? { unitLabel: this.#unitLabel } : {}),
      ...(this.#formatValue ? { formatValue: this.#formatValue } : {})
    });
    const el = <K extends keyof HTMLElementTagNameMap>(tag: K, text?: string, className?: string) => {
      const node = document.createElement(tag);
      if (text !== undefined) node.textContent = text;
      if (className) node.className = `${TAG}__${className}`;
      return node;
    };
    const hidden = (text: string) => el('span', text, 'visually-hidden');

    for (const name of this.#themeProperties) this.style.removeProperty(name);
    this.#themeProperties.clear();
    for (const [key, value] of Object.entries(this.#theme)) {
      if (typeof value !== 'string') continue;
      const property = `--${TAG}-${key.replace(/[A-Z]/g, letter => `-${letter.toLowerCase()}`)}`;
      this.style.setProperty(property, value);
      this.#themeProperties.add(property);
    }

    const wrap = el('section', undefined, 'chart');
    if (model.stages.length > 5) wrap.dataset.manyStages = '';
    root.append(wrap);
    const heading = el(`h${c.headingLevel}` as 'h2', this.chartTitle || t('title'), 'title');
    heading.tabIndex = -1;
    if (this.chartTitle) {
      wrap.append(heading);
      wrap.setAttribute('aria-labelledby', heading.id = `${this.instanceId}-title`);
    }
    if (this.#messagesInvalid) {
      const alert = el('p', t('invalidMessages'));
      alert.setAttribute('role', 'alert');
      wrap.append(alert);
    }
    if (this.subtitle) wrap.append(el('p', this.subtitle, 'subtitle'));
    if (this.filtered) wrap.append(el('p', t('filtered'), 'flag'));
    if (this.suppressed) wrap.append(el('p', t('suppressed'), 'flag'));
    if (c.showContext && this.#context) {
      const context = el('div', undefined, 'context');
      context.dataset.focusScope = 'context';
      context.append(renderSafeHtml(this.#context));
      wrap.append(context);
    }

    const errorText = this.#dataError ? t(this.#dataError.code, this.#dataError.params) : model.error;
    if (errorText) {
      this.#modal?.close(false);
      this.#modal?.destroy();
      this.#modal = undefined;
      this.#dialog = undefined;
      this.#dialogLayer.replaceChildren();
      const error = el('p', errorText, 'error');
      error.setAttribute('role', 'alert');
      error.tabIndex = -1;
      wrap.append(error);
      if (model.errorCode && !this.#dataError) this.#dispatchError(model.errorCode, errorText);
      if (active) error.focus();
      if (this.#hasRendered && dirtyData) this.#dispatch('data-change', { data: this.data, model: null });
      return;
    }

    if (c.showSummary) wrap.append(el('p', model.summary, 'summary'));
    if (model.warning) wrap.append(el('p', model.warning, 'warning'));
    const selectable = c.selectable && c.mode === 'single';
    if (model.selected) wrap.append(el('p', model.selected.sentence, 'selected-summary'));

    const definitions: HTMLElement[] = [];
    // DOM IDs come from counters, not data IDs, which may contain spaces that would split aria-controls.
    let reasonsCount = 0;
    const addDefinition = (parent: HTMLElement, html: string) => {
      if (!html || !(c.showGlossary && c.showActions)) return;
      const definition = el('div', undefined, 'definition');
      definition.id = `${this.instanceId}-definition-${definitions.length + 1}`;
      definition.dataset.focusScope = `definition-${definitions.length + 1}`;
      definition.append(renderSafeHtml(html));
      parent.append(definition);
      definitions.push(definition);
    };

    const figures = (stage: StageFunnelStageRow, first: StageFunnelStageRow) => {
      const p = el('p', undefined, 'figures');
      p.append(el('span', stage.countText, 'count'));
      if (stage.status === 'reported') {
        const share = stage.isStart ? t('startingGroup')
          : stage.shareOfStart !== null ? t('shareOfStartPhrase', { share: stage.shareOfStartText, start: first.valueText }) : '';
        if (share) p.append(hidden(', '), el('span', share, 'share'));
      }
      return p;
    };
    const bar = (ratio: number) => {
      const track = el('div', undefined, 'bar');
      track.setAttribute('aria-hidden', 'true');
      const fill = el('span', undefined, 'fill');
      fill.style.width = `${Math.max(0, Math.min(1, ratio)) * 100}%`;
      track.append(fill);
      return track;
    };
    const lossBlock = (loss: StageFunnelLoss) => {
      const block = el('div', undefined, 'loss');
      if (loss.isBiggest) block.dataset.biggest = '';
      const line = el('p', undefined, 'loss-line');
      const glyph = el('span', loss.isBiggest ? '▼' : '↓', 'loss-glyph');
      glyph.setAttribute('aria-hidden', 'true');
      line.append(glyph, el('span', loss.sentence));
      block.append(line);
      if (c.showReasons && loss.reasons.length) {
        const key = `reasons:${loss.toId}`;
        const button = el('button', t('reasonsToggle', { label: loss.label }), 'reasons-toggle');
        button.type = 'button';
        button.dataset.focusKey = key;
        const list = el('ul', undefined, 'reasons');
        list.setAttribute('role', 'list');
        list.id = `${this.instanceId}-reasons-${++reasonsCount}`;
        button.setAttribute('aria-controls', list.id);
        for (const reason of loss.reasons) {
          const item = el('li', reason.sentence);
          addDefinition(item, reason.definition);
          list.append(item);
        }
        setDisclosure(button, list, this.#openReasons.has(loss.toId));
        button.addEventListener('click', () => {
          const expanded = toggleDisclosure(button, list);
          if (expanded) this.#openReasons.add(loss.toId); else this.#openReasons.delete(loss.toId);
        });
        block.append(button, list);
        if (loss.reasonsNote) block.append(el('p', loss.reasonsNote, 'reasons-note'));
      }
      return block;
    };

    const visual = el('div', undefined, 'visual');
    wrap.append(visual);
    if (c.mode === 'single') visual.append(this.#renderStages(model, { el, hidden, figures, bar, lossBlock, addDefinition, t, selectable }));
    else if (model.comparison) {
      visual.append(this.#renderComparisonTable(model, { el, bar, t }), this.#renderComparisonBlocks(model.comparison.groups, { el, figures, bar, t }));
      const glossary = el('div', undefined, 'glossary');
      for (const stage of model.stages) {
        if (!stage.definition) continue;
        const item = el('div');
        item.append(el('strong', stage.label));
        addDefinition(item, stage.definition);
        glossary.append(item);
      }
      if (glossary.childElementCount) visual.append(glossary);
    }

    // Reading order: title, summary, chart, then the actions that explain or export it.
    const toolbar = el('div', undefined, 'toolbar');
    wrap.append(toolbar);
    if (c.showActions && c.showExplanation) {
      const button = el('button', t('explain'));
      button.type = 'button';
      button.dataset.focusKey = 'explanation';
      const content = el('div', undefined, 'plain-language');
      content.setAttribute('role', 'group');
      content.id = `${this.instanceId}-explanation`;
      const title = el(`h${Math.min(6, c.headingLevel + 1)}` as 'h3', t('plainLanguageSummary'), 'plain-language-title');
      title.id = `${content.id}-title`;
      content.setAttribute('aria-labelledby', title.id);
      content.append(title);
      content.dataset.focusScope = 'explanation';
      if (this.#explanation) content.append(renderSafeHtml(this.#explanation));
      else content.append(el('p', [model.summary, model.warning].filter(Boolean).join(' ')));
      button.setAttribute('aria-controls', content.id);
      setDisclosure(button, content, explanationButton && !this.#resetExplanation ? explanationOpen : c.explanationExpanded);
      button.addEventListener('click', () => {
        this.#dispatch('disclosure-change', { disclosure: 'explanation', expanded: toggleDisclosure(button, content) });
      });
      toolbar.append(button);
      toolbar.after(content);
    }
    if (definitions.length) {
      const button = el('button', t('glossary'));
      button.type = 'button';
      button.dataset.focusKey = 'glossary';
      button.setAttribute('aria-controls', definitions.map(definition => definition.id).join(' '));
      const setGlossary = (expanded: boolean) => { for (const definition of definitions) setDisclosure(button, definition, expanded); };
      setGlossary(glossaryButton && !this.#resetGlossary ? glossaryOpen : c.glossaryExpanded);
      button.addEventListener('click', () => {
        const expanded = button.getAttribute('aria-expanded') !== 'true';
        setGlossary(expanded);
        this.#dispatch('disclosure-change', { disclosure: 'glossary', expanded });
      });
      toolbar.append(button);
    }
    if (this.#dataNote) {
      const note = el('div', undefined, 'data-note');
      note.dataset.focusScope = 'data-note';
      note.append(renderSafeHtml(this.#dataNote));
      wrap.append(note);
    }

    const dataContent = this.#renderDataContent(model, c, { el, t });
    if (c.dataView !== 'none') {
      const background = el('div', undefined, 'visually-hidden');
      background.append(dataContent.querySelector('table')!.cloneNode(true));
      wrap.append(background);
    }
    if (c.dataView !== 'inline') {
      if (this.#inlineDataOpen) this.#dispatch('data-view-change', { open: false, dataView: 'inline' });
      this.#inlineDataOpen = false;
    }
    if (c.dataView === 'inline') {
      const details = el('details', undefined, 'inline-data');
      details.open = this.#inlineDataOpen;
      const summary = el('summary', t('dataInlineSummary'));
      summary.dataset.focusKey = 'inline-summary';
      details.append(summary, dataContent);
      details.addEventListener('toggle', () => {
        if (this.#inlineDataOpen === details.open) return;
        this.#inlineDataOpen = details.open;
        this.#dispatch('data-view-change', { open: details.open, dataView: 'inline' });
      });
      wrap.append(details);
    } else if (c.dataView === 'dialog' && c.showActions) {
      this.#renderDialog(dataContent, toolbar, wrap, wasOpen, { el, t });
    }
    if (this.#modal?.isOpen && (c.dataView !== 'dialog' || !c.showActions)) {
      this.#modal.close(false);
      this.#modal.destroy();
      this.#modal = undefined;
      this.#dialog = undefined;
      this.#dialogLayer.replaceChildren();
    }
    this.#resetExplanation = false;
    this.#resetGlossary = false;

    const wasRendered = this.#hasRendered;
    if (!wasRendered) {
      this.#hasRendered = true;
      this.#dispatch('ready', { instanceId: this.instanceId });
    } else if (dirtyData) {
      this.#dispatch('data-change', { data: this.data, model: structuredClone(model) });
    }
    // Announce only what this chart itself changed: its data, or the stage someone chose in it.
    const announcement = announceSelection
      ? (model.selected?.sentence ?? t('noStageSelected'))
      : dirtyData && c.announceChanges && wasRendered ? t('announcementDataUpdated') : '';
    if (announcement && c.announceChanges) {
      queueMicrotask(() => { if (this.isConnected && liveGeneration === this.#liveGeneration) this.#live.textContent = announcement; });
    }

    if (focusKey && !(wasOpen && this.#modal?.isOpen && active?.isConnected)) {
      const found = Array.from(this.querySelectorAll<HTMLElement>('[data-focus-key]')).find(node => node.dataset.focusKey === focusKey)
        ?? findAuthoredFocus(this, focusKey)
        ?? (focusKey.startsWith('stage:') ? this.querySelector<HTMLElement>(`input[name="${this.instanceId}-stage"]:checked`) ?? undefined : undefined);
      if (found) found.focus();
      else if (heading.isConnected) heading.focus();
      else { this.tabIndex = -1; this.focus(); }
    }
  }

  #renderStages(model: StageFunnelModel, tools: {
    el: <K extends keyof HTMLElementTagNameMap>(tag: K, text?: string, className?: string) => HTMLElementTagNameMap[K];
    hidden: (text: string) => HTMLElement;
    figures: (stage: StageFunnelStageRow, first: StageFunnelStageRow) => HTMLElement;
    bar: (ratio: number) => HTMLElement;
    lossBlock: (loss: StageFunnelLoss) => HTMLElement;
    addDefinition: (parent: HTMLElement, html: string) => void;
    t: (key: MessageKey, values?: Record<string, unknown>) => string;
    selectable: boolean;
  }): HTMLElement {
    const { el, figures, bar, lossBlock, addDefinition, t, selectable } = tools;
    const first = model.stages[0]!;
    const list = el('ol', undefined, 'stages');
    // Styled lists lose their list role in Safari; an explicit role keeps "list, 4 items" for VoiceOver.
    list.setAttribute('role', 'list');
    const name = `${this.instanceId}-stage`;
    const radio = (value: string, labelText: string, checked: boolean) => {
      const input = el('input');
      input.type = 'radio';
      input.name = name;
      input.value = value;
      input.checked = checked;
      input.dataset.focusKey = `stage:${value}`;
      input.addEventListener('change', () => { if (input.checked) this.#select(value || null); });
      const label = el('label', undefined, 'choice');
      label.append(input, el('span', labelText, 'stage-label'));
      return label;
    };
    for (const stage of model.stages) {
      const item = el('li', undefined, 'stage');
      item.dataset.stageId = stage.id;
      const selected = model.selected?.id === stage.id;
      if (selected) item.dataset.selected = '';
      const head = el('div', undefined, 'stage-head');
      if (selectable) head.append(radio(stage.id, stage.label, selected));
      else head.append(el('strong', stage.label, 'stage-label'));
      if (selected) {
        const badge = el('span', undefined, 'selected-badge');
        const check = el('span', '✓ ');
        check.setAttribute('aria-hidden', 'true');
        badge.append(check, t('selected'));
        // The checked radio already says "selected"; the badge is for sighted readers then.
        if (selectable) badge.setAttribute('aria-hidden', 'true');
        head.append(badge);
      }
      item.append(head);
      addDefinition(item, stage.definition);
      item.append(figures(stage, first), bar(stage.ratio));
      if (stage.lossToNext) item.append(lossBlock(stage.lossToNext));
      list.append(item);
    }
    if (!selectable) return list;
    const fieldset = el('fieldset', undefined, 'stage-choice');
    fieldset.append(el('legend', t('chooseStage')), radio('', t('noStageSelected'), !model.selected), list);
    return fieldset;
  }

  #renderComparisonTable(model: StageFunnelModel, tools: {
    el: <K extends keyof HTMLElementTagNameMap>(tag: K, text?: string, className?: string) => HTMLElementTagNameMap[K];
    bar: (ratio: number) => HTMLElement;
    t: (key: MessageKey, values?: Record<string, unknown>) => string;
  }): HTMLElement {
    const { el, bar, t } = tools;
    const comparison = model.comparison!;
    const wide = el('div', undefined, 'compare-wide');
    const table = el('table', undefined, 'compare-table');
    const caption = el('caption', this.chartTitle || t('title'), 'visually-hidden');
    const head = el('thead');
    const headRow = el('tr');
    const corner = el('th', t('csvGroupHeader'));
    corner.scope = 'col';
    headRow.append(corner);
    for (const stage of model.stages) {
      const th = el('th', stage.label);
      th.scope = 'col';
      headRow.append(th);
    }
    head.append(headRow);
    const body = el('tbody');
    for (const group of comparison.groups) {
      const row = el('tr');
      if (group.isAll) row.dataset.all = '';
      const th = el('th', group.label);
      th.scope = 'row';
      if (group.isSmall) th.append(el('span', t('smallGroup'), 'small-group'));
      row.append(th);
      for (const stage of group.stages) {
        const td = el('td');
        td.append(el('span', stage.valueText, 'count'));
        if (stage.status === 'reported') {
          td.append(el('span', stage.isStart ? t('startingGroup') : stage.shareOfStart !== null ? t('shareOfStartShort', { share: stage.shareOfStartText, start: group.stages[0]!.valueText }) : stage.shareOfStartText, 'share'));
          td.append(bar(stage.ratio));
        }
        row.append(td);
      }
      body.append(row);
    }
    table.append(caption, head, body);
    wide.append(table);
    return wide;
  }

  #renderComparisonBlocks(groups: StageFunnelGroupRow[], tools: {
    el: <K extends keyof HTMLElementTagNameMap>(tag: K, text?: string, className?: string) => HTMLElementTagNameMap[K];
    figures: (stage: StageFunnelStageRow, first: StageFunnelStageRow) => HTMLElement;
    bar: (ratio: number) => HTMLElement;
    t: (key: MessageKey, values?: Record<string, unknown>) => string;
  }): HTMLElement {
    const { el, figures, bar, t } = tools;
    const narrow = el('ul', undefined, 'compare-narrow');
    narrow.setAttribute('role', 'list');
    for (const group of groups) {
      const item = el('li', undefined, 'group');
      if (group.isAll) item.dataset.all = '';
      const title = el('p', undefined, 'group-title');
      title.append(el('strong', group.label));
      if (group.isSmall) title.append(el('span', t('smallGroup'), 'small-group'));
      item.append(title, el('p', group.sentence, 'group-sentence'));
      const stages = el('ol', undefined, 'group-stages');
      stages.setAttribute('role', 'list');
      for (const stage of group.stages) {
        const row = el('li', undefined, 'group-stage');
        row.append(el('span', stage.label, 'stage-label'), figures(stage, group.stages[0]!), bar(stage.ratio));
        stages.append(row);
      }
      item.append(stages);
      narrow.append(item);
    }
    return narrow;
  }

  #renderDataContent(model: StageFunnelModel, c: ReturnType<typeof resolveConfig>, tools: {
    el: <K extends keyof HTMLElementTagNameMap>(tag: K, text?: string, className?: string) => HTMLElementTagNameMap[K];
    t: (key: MessageKey, values?: Record<string, unknown>) => string;
  }): HTMLElement {
    const { el, t } = tools;
    const content = el('div', undefined, 'data-content');
    for (const [label, authored] of [[t('contextLabel'), this.#context], [t('explanationLabel'), this.#explanation], [t('dataNoteLabel'), this.#dataNote]] as const) {
      if (!authored) continue;
      const section = el('div');
      section.dataset.focusScope = `data-${label}`;
      section.append(el('strong', label));
      section.append(renderSafeHtml(authored));
      content.append(section);
    }
    if (this.suppressed) content.append(el('p', t('suppressionNote'), 'suppression-note'));
    content.append(el('p', t('roundingNote'), 'rounding-note'));
    const data = buildStageFunnelTable(model, this.#messages);
    const table = el('table', undefined, 'data-table');
    table.append(el('caption', t('dataTableCaption', { title: this.chartTitle || t('title') })));
    const head = el('thead');
    const headRow = el('tr');
    for (const header of data.headers) {
      const th = el('th', header);
      th.scope = 'col';
      headRow.append(th);
    }
    head.append(headRow);
    const body = el('tbody');
    for (const row of data.rows) {
      const tr = el('tr');
      if (row.kind === 'reason') tr.dataset.reason = '';
      row.cells.forEach((cell, index) => {
        if (index === 0) {
          const th = el('th', cell);
          th.scope = 'row';
          tr.append(th);
        } else tr.append(el('td', cell));
      });
      body.append(tr);
    }
    table.append(head, body);
    content.append(table);
    if (c.showExport && c.dataView !== 'none') {
      const tools = el('div', undefined, 'data-tools');
      const button = el('button', t('exportCsv'));
      button.type = 'button';
      button.dataset.focusKey = 'export:csv';
      button.addEventListener('click', () => {
        const csv = buildStageFunnelCsv(model, {
          chartTitle: this.chartTitle, messages: this.#messages,
          contextText: safeHtmlToText(this.#context), explanationText: safeHtmlToText(this.#explanation), dataNoteText: safeHtmlToText(this.#dataNote)
        });
        // The byte-order mark lets spreadsheet apps detect UTF-8 when the file is opened.
        const url = URL.createObjectURL(new Blob([CSV_BYTE_ORDER_MARK + csv], { type: 'text/csv;charset=utf-8' }));
        const link = el('a');
        link.href = url;
        link.download = 'chart.csv';
        link.click();
        setTimeout(() => URL.revokeObjectURL(url), 0);
      });
      tools.append(button);
      content.append(tools);
    }
    return content;
  }

  #renderDialog(dataContent: HTMLElement, toolbar: HTMLElement, wrap: HTMLElement, wasOpen: boolean, tools: {
    el: <K extends keyof HTMLElementTagNameMap>(tag: K, text?: string, className?: string) => HTMLElementTagNameMap[K];
    t: (key: MessageKey, values?: Record<string, unknown>) => string;
  }) {
    const { el, t } = tools;
    const label = t('dataDialogTitle', { title: this.chartTitle || t('title') });
    const opener = el('button', t('showData'));
    opener.type = 'button';
    opener.dataset.focusKey = 'data';
    this.#opener = opener;
    toolbar.append(opener);
    if (this.#dialog && this.#modal?.isOpen) {
      this.#dialog.setAttribute('aria-label', label);
      const close = this.#dialog.querySelector<HTMLElement>(`.${TAG}__close-dialog`);
      if (close) close.textContent = t('close');
      this.#dialog.querySelector(`.${TAG}__data-content`)?.replaceWith(dataContent);
    } else {
      this.#dialogLayer.replaceChildren();
      const dialog = el('dialog');
      dialog.setAttribute('aria-label', label);
      const close = el('button', t('close'), 'close-dialog');
      close.type = 'button';
      dialog.append(close, dataContent);
      this.#dialogLayer.append(dialog);
      this.#dialog = dialog;
      this.#modal = new ModalController({
        dialog, host: this, getOpener: () => this.#opener,
        onStateChange: open => this.#dispatch('data-view-change', { open, dataView: 'dialog' })
      });
      close.addEventListener('click', () => this.#modal?.close());
      if (wasOpen) this.#modal.open(close);
    }
    opener.addEventListener('click', () => {
      const result = this.#modal?.open(this.#dialog?.querySelector<HTMLButtonElement>(`.${TAG}__close-dialog`) ?? undefined);
      if (result === 'unsupported' || result === 'failed') {
        const code = result === 'unsupported' ? 'dialogUnsupported' : 'dialogUnavailable';
        this.#dispatchError(code, t(code));
        wrap.querySelector(`.${TAG}__modal-error`)?.remove();
        const alert = el('p', t(code), 'modal-error');
        alert.setAttribute('role', 'alert');
        toolbar.after(alert);
      }
    });
  }
}
