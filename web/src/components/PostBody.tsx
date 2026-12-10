// Shows the original post as a clean list: one row per line, price on the right,
// sold items crossed out, your games highlighted. Fixed rules only (no AI).
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Banknote, ChevronDown, ExternalLink, Heart, Store, Truck } from 'lucide-react';
import { cx } from './ui';
import { GameInfo, ShopChip, euro } from './GameInfo';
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

  return (
    <div className="mt-3">
      <div className="select-text overflow-hidden rounded-xl ring-1 ring-zinc-200 dark:ring-zinc-800">
        <div className={cx(GRID, 'border-b border-zinc-200 bg-zinc-50 py-2 text-[10.5px] font-semibold uppercase tracking-wider text-zinc-500 dark:border-zinc-800 dark:bg-zinc-800/50')}>
          <span />
          <span>Game</span>
          <span className="text-right">Used</span>
          <span className="text-right">New</span>
        </div>
        <ul className="divide-y divide-zinc-200 dark:divide-zinc-800">
          {mine.map((r, k) => <Row key={`m${k}`} r={r} />)}
          {shown.map(({ r, i, j }, k) => {
            const gap = k > 0 && shown[k - 1].j !== j - 1; // lines hidden above
            const sep = gap ? 'border-dashed' : undefined;
            if (!r.item)
              return (
                <li key={i} className={cx('px-3 py-1.5 text-[13px] leading-relaxed text-zinc-500 dark:text-zinc-400', sep)}>
                  {r.text}
                </li>
              );
            return <Row key={i} r={r} className={sep} />;
          })}
        </ul>
      </div>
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

/** Table columns: heart · game · used · new. */
const GRID = 'grid grid-cols-[14px_minmax(0,1fr)_64px_80px] items-baseline gap-x-2.5 px-3';

/** Edition/language tags like "(Eng)" at the end of a line: hidden for now. */
const LANG = /\s*[([](?:eng?|english|en|gr|greek|el|ελ|ελλ|ελληνικ[όοα]|αγγλικ[όοα]|ger|german|de|deu|fr|it|ita|es|esp|multi)[)\]]\s*$/i;

/** One table row: heart (your games), name, used price, new price. Hovering the row shows the game card. */
function Row({ r, className }: { r: RowData; className?: string }) {
  const text = r.text.replace(LANG, '');
  const mine = r.mine && !r.sold;
  return (
    <li className={cx('text-[14px]', mine && 'bg-indigo-50 dark:bg-indigo-500/10', className)}>
      <GameInfo
        game={r.game}
        np={r.np}
        className={cx(GRID, 'py-2', r.game && 'transition-colors duration-150 hover:bg-zinc-900/[.04] dark:hover:bg-white/[.05]')}
      >
        <span className="self-center text-indigo-400 dark:text-indigo-300">{mine && <Heart size={12} className="fill-current" />}</span>
        <span
          className={cx(
            'min-w-0 break-words',
            r.sold ? 'text-zinc-400 line-through dark:text-zinc-600' : 'text-zinc-800 dark:text-zinc-200',
          )}
        >
          {text}
        </span>
        <span className={cx('text-right font-semibold tabular-nums', r.sold ? 'text-zinc-300 line-through dark:text-zinc-600' : 'text-zinc-900 dark:text-zinc-100')}>
          {r.price}
        </span>
        <span className="flex justify-end">
          {r.sold ? (
            <span className="text-[11px] font-medium uppercase tracking-wide text-zinc-400">Sold</span>
          ) : (
            r.np && <NewPriceTag np={r.np} used={r.price} tip={!r.game} />
          )}
        </span>
      </GameInfo>
    </li>
  );
}

/** New price under the used one: coloured arrow (▼ deal, ▲ dearer, ≈ same) + grey number.
 *  Details are in the line's game card; `tip` = own small price card (lines with no BGG data). */
function NewPriceTag({ np, used, tip }: { np: NewPrice; used: string | null; tip: boolean }) {
  const ref = useRef<HTMLElement>(null);
  const [rect, setRect] = useState<DOMRect | null>(null);
  const timer = useRef<number>(undefined);
  const show = () => {
    clearTimeout(timer.current);
    if (tip && matchMedia('(hover: hover)').matches && ref.current) setRect(ref.current.getBoundingClientRect());
  };
  const hide = () => {
    clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setRect(null), 300); // time to move the mouse onto the card
  };
  const u = used ? Number(used.replace('€', '').replace(',', '.')) : 0;
  const s = saving(u, np.price);
  // ▼ = used is clearly cheaper than new (good), ▲ = dearer than new, ≈ = about the same.
  const mark = s == null ? null : s >= 0.1 ? { t: '▼', c: 'text-emerald-400 dark:text-emerald-300' } : s < 0 ? { t: '▲', c: 'text-rose-400 dark:text-rose-300' } : { t: '≈', c: 'text-zinc-400' };
  const abroad = np.country && np.country !== 'GR' ? np.country : '';
  // With a game card the line itself is the hover/tap target, so the price is plain text.
  const href = tip ? np.shop_url || np.url : null;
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
        className={cx('flex items-center whitespace-nowrap text-[12px] tabular-nums text-zinc-500', href && 'hover:text-zinc-300')}
      >
        {mark && <span className={cx('mr-1 text-[9px]', mark.c)}>{mark.t}</span>}
        {euro(np.price!)}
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
