// Shows the original post as a clean list: one row per line, price on the right,
// sold items crossed out, your games highlighted. Fixed rules only (no AI).
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Banknote, ChevronDown, ExternalLink, Heart, Store, Truck } from 'lucide-react';
import { cx } from './ui';
import { GameInfo } from './GameInfo';
import type { GameStats, NewPrice } from '../lib/types';
import { saving } from '../../../shared/prices.js';
import { normalize } from '../../../shared/match.js';
import { isBareMode, parseLine } from '../lib/postFormat';

const PREVIEW = 8;

/** Lines of the post body (first line = seller). */
export function splitPost(text: string) {
  const [first = '', ...rest] = text.split('\n').map((l) => l.trim());
  return { author: first, body: rest.filter(Boolean) };
}

export function PostBody({ body, terms, lineGames, stats, priceOf, full }: {
  body: string[];
  /** Show every line (no "N more lines"). */
  full?: boolean;
  terms: string[];
  lineGames?: Record<string, string>;
  stats?: (bggId: string) => GameStats | undefined;
  /** New shop price for a BGG id. */
  priceOf?: (bggId: string) => NewPrice | undefined;
}) {
  const [open, setOpen] = useState(false);
  if (!body.length) return null;
  const bare = isBareMode(body);
  const rows = body.map((l) => {
    const game = lineGames?.[l] ? stats?.(lineGames[l]) : undefined;
    const names = [...terms, ...(game ? [normalize(game.name), normalize(game.name.split(':')[0])] : [])];
    const r = parseLine(l, terms, names, bare);
    const np = lineGames?.[l] ? priceOf?.(lineGames[l]) : undefined;
    return { ...r, game, np: np?.price ? np : undefined, item: !!(r.price || game || r.mine || r.sold) };
  });
  const mine = rows.filter((r) => r.mine && !r.sold);
  const rest = rows.map((r, i) => ({ r, i })).filter(({ r }) => !(r.mine && !r.sold)).map((x, j) => ({ ...x, j }));
  // Collapsed: first lines only (your games are always shown in their own block).
  const long = !full && rest.length > PREVIEW + 2;
  const shown = rest.filter(({ i }, k) => open || !long || k < PREVIEW || !mine.length && rows[i].mine);
  const hidden = rest.length - shown.length;
  const restItems = rest.filter(({ r }) => r.item).length;

  return (
    <div className="mt-3">
      {mine.length > 0 && (
        <>
          <Label className="text-indigo-500 dark:text-indigo-300">
            <Heart size={11} className="fill-current" /> On your list · {mine.length}
          </Label>
          <ul className="mb-4 select-text divide-y divide-indigo-200/60 rounded-xl bg-indigo-50 px-3 py-0.5 ring-1 ring-indigo-200 dark:divide-indigo-400/15 dark:bg-indigo-500/10 dark:ring-indigo-400/25">
            {mine.map((r, k) => <Row key={k} r={r} />)}
          </ul>
          {restItems > 0 && <Label className="text-zinc-400 dark:text-zinc-500">Also for sale · {restItems}</Label>}
        </>
      )}
      <ul className="select-text">
        {shown.map(({ r, i, j }, k) => {
          const gap = k > 0 && shown[k - 1].j !== j - 1; // lines hidden above
          const sep = gap && 'mt-2 border-t border-dashed border-zinc-200 pt-2 dark:border-zinc-800';
          if (!r.item)
            return (
              <li key={i} className={cx('py-1 text-[13px] leading-relaxed text-zinc-500 dark:text-zinc-400', sep)}>
                {r.text}
              </li>
            );
          return <Row key={i} r={r} className={sep || undefined} />;
        })}
      </ul>
      {long && (
        <button
          onClick={() => setOpen(!open)}
          className="mt-1.5 inline-flex cursor-pointer items-center gap-1 text-[13px] font-medium text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100"
        >
          {open ? 'Show less' : `${hidden} more line${hidden === 1 ? '' : 's'}`}
          <ChevronDown size={14} className={cx('transition', open && 'rotate-180')} />
        </button>
      )}
    </div>
  );
}

type RowData = ReturnType<typeof parseLine> & { game?: GameStats; np?: NewPrice };

/** Small section title above a group of rows. */
function Label({ className, children }: { className?: string; children: React.ReactNode }) {
  return <div className={cx('mb-1.5 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider', className)}>{children}</div>;
}

/** Edition/language tags like "(Eng)" at the end of a line: hidden for now. */
const LANG = /\s*[([](?:eng?|english|en|gr|greek|el|ελ|ελλ|ελληνικ[όοα]|αγγλικ[όοα]|ger|german|de|deu|fr|it|ita|es|esp|multi)[)\]]\s*$/i;

/** One sale line: name (BGG card on hover) on the left, used price + new price on the right. */
function Row({ r, className }: { r: RowData; className?: string }) {
  const text = r.text.replace(LANG, '');
  const name = r.game ? (
    <GameInfo game={r.game} className="decoration-zinc-300 decoration-dotted underline-offset-4 hover:underline dark:decoration-zinc-600">
      {text}
    </GameInfo>
  ) : text;
  return (
    <li className={cx('flex items-baseline gap-3 py-2 text-[14px]', className)}>
      <span
        className={cx(
          'min-w-0 flex-1 break-words',
          r.sold ? 'text-zinc-400 line-through dark:text-zinc-600' : r.mine ? 'font-medium text-indigo-950 dark:text-indigo-50' : 'text-zinc-800 dark:text-zinc-200',
        )}
      >
        {name}
      </span>
      {r.sold && <span className="shrink-0 text-[11px] font-medium uppercase tracking-wide text-zinc-400">Sold</span>}
      {(r.price || r.np) && (
        <span className="flex shrink-0 flex-col items-end">
          {r.price && (
            <span className={cx('font-semibold tabular-nums', r.sold ? 'text-zinc-300 line-through dark:text-zinc-600' : 'text-zinc-900 dark:text-zinc-100')}>
              {r.price}
            </span>
          )}
          {r.np && !r.sold && <NewPriceTag np={r.np} used={r.price} />}
        </span>
      )}
    </li>
  );
}

const euro = (n: number) => `${Number.isInteger(n) ? n : n.toFixed(2).replace('.', ',')}€`;

/** "new 36€ · Shop · −25%" under the used price. Green = good deal, red = dearer than new. Links to the shop. */
function NewPriceTag({ np, used }: { np: NewPrice; used: string | null }) {
  const ref = useRef<HTMLElement>(null);
  const [rect, setRect] = useState<DOMRect | null>(null);
  const timer = useRef<number>(undefined);
  const show = () => {
    clearTimeout(timer.current);
    if (matchMedia('(hover: hover)').matches && ref.current) setRect(ref.current.getBoundingClientRect());
  };
  const hide = () => {
    clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setRect(null), 300); // time to move the mouse onto the card
  };
  const u = used ? Number(used.replace('€', '').replace(',', '.')) : 0;
  const s = saving(u, np.price);
  const pct = s == null ? null : Math.round(s * 100);
  const abroad = np.country && np.country !== 'GR' ? np.country : '';
  const where = [np.shop, abroad].filter(Boolean).join(' · ');
  const href = np.shop_url || np.url;
  const Tag = href ? 'a' : 'span';
  useEffect(() => {
    if (!rect) return;
    const close = () => setRect(null);
    window.addEventListener('scroll', close, true);
    return () => window.removeEventListener('scroll', close, true);
  }, [rect]);
  return (
    <>
      <Tag
        ref={ref as never}
        {...(href ? { href, target: '_blank', rel: 'noreferrer' } : {})}
        onMouseEnter={show}
        onMouseLeave={hide}
        className="mt-0.5 flex max-w-[16rem] items-center whitespace-nowrap text-[11px] tabular-nums text-zinc-500 hover:text-zinc-300"
      >
        <span className="truncate">new {euro(np.price!)}{where && ` · ${where}`}</span>
        {pct != null && pct !== 0 && (
          <span className={cx('ml-1 shrink-0 rounded px-1 py-px font-semibold', pct >= 30 ? 'bg-emerald-500/15 text-emerald-300' : pct > 0 ? 'text-zinc-300' : 'bg-rose-500/15 text-rose-300')}>
            {pct > 0 ? `−${pct}%` : `+${-pct}%`}
          </span>
        )}
      </Tag>
      {rect && createPortal(<PriceTip np={np} abroad={abroad} rect={rect} onEnter={() => clearTimeout(timer.current)} onLeave={hide} />, document.body)}
    </>
  );
}

/** Hover card: price and shipping on top, shop chip (+ country) below. Stays open while the mouse is on it. */
function PriceTip({ np, abroad, rect, onEnter, onLeave }: { np: NewPrice; abroad: string; rect: DOMRect; onEnter: () => void; onLeave: () => void }) {
  const gap = 6;
  const right = Math.max(8, window.innerWidth - rect.right);
  const pos = rect.bottom + 120 < window.innerHeight ? { top: rect.bottom + gap } : { bottom: window.innerHeight - rect.top + gap };
  const ship = np.shipping == null ? 'Unknown' : np.shipping ? euro(np.shipping) : 'Free';
  return (
    <div
      style={{ right, ...pos }}
      onMouseEnter={onEnter}
      onMouseLeave={onLeave}
      className="fixed z-[70] min-w-44 animate-[fadeIn_.12s_ease-out] rounded-xl bg-white px-3 py-2.5 text-sm shadow-2xl ring-1 ring-zinc-200 dark:bg-zinc-900 dark:ring-zinc-800"
    >
      <div className="flex items-center gap-4 tabular-nums">
        <span className="flex items-center gap-1.5 font-semibold text-zinc-900 dark:text-zinc-100">
          <Banknote size={16} className="text-emerald-500" /> {euro(np.price!)}
        </span>
        <span className={cx('flex items-center gap-1.5', np.shipping === 0 ? 'font-medium text-emerald-600 dark:text-emerald-400' : 'text-zinc-600 dark:text-zinc-300')}>
          <Truck size={16} className="text-zinc-400" /> {ship}
        </span>
      </div>
      <div className="mt-2 flex items-center gap-2">
        <ShopChip href={np.shop_url || np.url}>
          <Store size={12} /> {np.shop || (abroad ? 'Shop' : 'Greek shop')}
          {(np.shop_url || np.url) && <ExternalLink size={11} className="opacity-60" />}
        </ShopChip>
        {abroad && <span className="text-xs text-zinc-500">{abroad}</span>}
        {np.in_stock === false && <span className="text-xs text-rose-500">Out of stock</span>}
      </div>
      <div className="mt-2 text-[10px] text-zinc-400">via boardgameprices.eu</div>
    </div>
  );
}

/** Shop chip; a link to the game at that shop when we have it. */
function ShopChip({ href, children }: { href: string | null | undefined; children: React.ReactNode }) {
  const cls = 'flex items-center gap-1 rounded-full bg-indigo-50 px-2 py-0.5 text-xs font-medium text-indigo-700 ring-1 ring-indigo-200 dark:bg-indigo-950/50 dark:text-indigo-200 dark:ring-indigo-900';
  return href ? (
    <a href={href} target="_blank" rel="noreferrer" className={cx(cls, 'transition hover:bg-indigo-100 hover:ring-indigo-300 dark:hover:bg-indigo-900/60')}>{children}</a>
  ) : (
    <span className={cls}>{children}</span>
  );
}
