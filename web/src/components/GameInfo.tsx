// Game hover card (BGG stats + new price). Desktop: shows on hover. Phone: tap opens it as a bottom sheet.
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { Clock, ExternalLink, Store, Truck, Users, X } from 'lucide-react';
import { cx } from './ui';
import type { GameStats as Game, NewPrice } from '../lib/types';

const canHover = () => window.matchMedia('(hover: hover)').matches;

/** Closes the card that's open now, so moving to another line hides it at once. */
let closeOpen: (() => void) | null = null;

export function GameInfo({ game, np, children, className }: { game: Game | undefined; np?: NewPrice; children: ReactNode; className?: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  const [rect, setRect] = useState<DOMRect | null>(null);
  const [leaving, setLeaving] = useState(false);
  const [sheet, setSheet] = useState(false);
  const timer = useRef<number>(undefined);

  // Short fade out, then gone.
  const close = useRef(() => {
    clearTimeout(timer.current);
    setLeaving(true);
    timer.current = window.setTimeout(() => {
      setRect(null);
      setLeaving(false);
    }, 100);
    if (closeOpen === close.current) closeOpen = null;
  });
  const show = () => {
    clearTimeout(timer.current);
    if (closeOpen && closeOpen !== close.current) closeOpen();
    setLeaving(false);
    timer.current = window.setTimeout(() => {
      if (!ref.current) return;
      setRect(ref.current.getBoundingClientRect());
      closeOpen = close.current;
    }, 250);
  };
  const hide = () => {
    clearTimeout(timer.current);
    timer.current = window.setTimeout(close.current, 300); // time to move the mouse onto the card
  };
  useEffect(() => {
    if (!rect) return;
    const onScroll = () => setRect(null);
    window.addEventListener('scroll', onScroll, true);
    return () => window.removeEventListener('scroll', onScroll, true);
  }, [rect]);
  useEffect(() => () => {
    clearTimeout(timer.current);
    if (closeOpen === close.current) closeOpen = null;
  }, []);

  if (!game) return <span className={className}>{children}</span>;

  return (
    <>
      <span
        ref={ref}
        className={cx('cursor-pointer', className)}
        onMouseEnter={() => canHover() && show()}
        onMouseLeave={() => canHover() && hide()}
        onClick={(e) => {
          if (canHover()) return;
          e.stopPropagation();
          setSheet(true);
        }}
      >
        {children}
      </span>

      {rect &&
        createPortal(
          <div
            onMouseEnter={() => {
              clearTimeout(timer.current);
              setLeaving(false);
            }}
            onMouseLeave={hide}
            style={position(rect)}
            className={cx('fixed z-[70] w-[340px] animate-[fadeIn_.12s_ease-out] transition-opacity duration-100', leaving && 'opacity-0')}
          >
            <StatsCard game={game} np={np} />
          </div>,
          document.body,
        )}

      {sheet &&
        createPortal(
          <div className="fixed inset-0 z-[70] flex items-end bg-zinc-950/40 backdrop-blur-[2px]" onClick={() => setSheet(false)}>
            <div className="w-full pb-[env(safe-area-inset-bottom)]" onClick={(e) => e.stopPropagation()}>
              <StatsCard game={game} np={np} onClose={() => setSheet(false)} sheet />
            </div>
          </div>,
          document.body,
        )}
    </>
  );
}

/** Above the line when there's room, else below. The gap is transparent padding on the card,
 *  so the mouse goes straight from the line onto the card without crossing another line. */
function position(r: DOMRect): React.CSSProperties {
  const W = 340, H = 300, gap = 8;
  const left = Math.min(Math.max(8, r.left), window.innerWidth - W - 8);
  const above = r.top - gap - H > 0;
  return above
    ? { left, bottom: window.innerHeight - r.top, paddingBottom: gap }
    : { left, top: r.bottom, paddingTop: gap };
}

// ---------- the card ----------

/** Rating bands, BGG-like pastel colours (dark text on top). */
const RATING = [
  { min: 8, word: 'Excellent', bg: '#8fd3ad' },
  { min: 7, word: 'Very good', bg: '#8ec5ec' },
  { min: 6, word: 'Good', bg: '#b9b4f0' },
  { min: 5, word: 'OK', bg: '#f9a66c' },
  { min: -Infinity, word: 'Weak', bg: '#f4a0a6' },
];
const ratingBand = (r: number) => RATING.find((b) => r >= b.min)!;
/** BGG weight bands (1–5 in even steps), same pastel colours from light to heavy. */
const WEIGHT = [
  { max: 1.8, word: 'Light', c: '#8fd3ad' },
  { max: 2.6, word: 'Medium-light', c: '#8ec5ec' },
  { max: 3.4, word: 'Medium', c: '#b9b4f0' },
  { max: 4.2, word: 'Medium-heavy', c: '#f9a66c' },
  { max: Infinity, word: 'Heavy', c: '#f4a0a6' },
];
const weightBand = (w: number) => WEIGHT.find((b) => w < b.max)!;
export const euro = (n: number) => `${Number.isInteger(n) ? n : n.toFixed(2).replace('.', ',')}€`;

/** One hover card: coloured rating spine on the left, game facts, then the new price band. */
function StatsCard({ game, np, onClose, sheet }: { game: Game; np?: NewPrice; onClose?: () => void; sheet?: boolean }) {
  // Database numbers can arrive as text; make sure they're numbers.
  const n = (v: unknown) => (v == null || v === '' ? null : Number(v));
  const g = { ...game, rating: n(game.rating), weight: n(game.weight) };
  const time = g.min_time && g.max_time && g.min_time !== g.max_time ? `${g.min_time}–${g.max_time}` : g.max_time || g.min_time;
  const players = g.min_players ? (g.min_players === g.max_players || !g.max_players ? `${g.min_players}` : `${g.min_players}–${g.max_players}`) : '';
  const best = g.best_players?.length ? g.best_players.join(', ') : '';
  const band = g.rating != null ? ratingBand(g.rating) : null;
  // Band from the shown (1-decimal) value, so 1.76 reads "1.8 Medium-light", not "1.8 Light".
  const wb = g.weight != null ? weightBand(Number(g.weight.toFixed(1))) : null;

  return (
    <div className={cx('flex min-h-[210px] overflow-hidden bg-white shadow-2xl ring-1 ring-zinc-200 dark:bg-zinc-900 dark:ring-zinc-800', sheet ? 'rounded-t-2xl' : 'rounded-2xl')}>
      {/* Rating spine */}
      <div
        className="flex w-[52px] shrink-0 flex-col items-center justify-between gap-3 py-3 text-zinc-900"
        style={{ background: band ? band.bg : '#d4d4d8' }}
      >
        <b className="text-[19px] leading-none tabular-nums">{g.rating != null ? g.rating.toFixed(1) : '–'}</b>
        <span className="rotate-180 text-[10.5px] font-bold uppercase tracking-[.18em] [writing-mode:vertical-rl]">{band ? band.word : 'No rating'}</span>
        <span className="text-[10.5px] font-semibold tabular-nums">{g.bgg_rank ? `#${g.bgg_rank.toLocaleString()}` : ''}</span>
      </div>

      <div className="flex min-w-0 flex-1 flex-col">
        {/* Game */}
        <div className="flex flex-col gap-3 px-4 py-4">
          <div className="flex items-start gap-2">
            <div className="min-w-0 flex-1">
              {g.bgg_id ? (
                <a href={`https://boardgamegeek.com/boardgame/${g.bgg_id}`} target="_blank" rel="noopener" className="text-[15px] font-semibold leading-snug hover:underline">{g.name}</a>
              ) : (
                <div className="text-[15px] font-semibold leading-snug">{g.name}</div>
              )}
              {g.year && <div className="text-xs text-zinc-500">{g.year}</div>}
            </div>
            {onClose && (
              <button onClick={onClose} className="-mr-1 grid h-7 w-7 shrink-0 place-items-center rounded-full text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800" aria-label="Close">
                <X size={16} />
              </button>
            )}
          </div>
          {wb || time || players ? (
            <div className="flex flex-col gap-1.5 text-[12.5px]">
              {wb && (
                <div className="flex items-center gap-2">
                  <span>
                    <b className="tabular-nums" style={{ color: wb.c }}>{g.weight!.toFixed(1)}</b>
                    <span className="text-zinc-500">/5 {wb.word}</span>
                  </span>
                  <span className="flex gap-[3px]">
                    {[1, 2, 3, 4, 5].map((i) => (
                      <span key={i} className="h-1 w-3.5 rounded-full bg-zinc-200 dark:bg-zinc-700" style={g.weight! >= i - 0.5 ? { background: wb.c } : undefined} />
                    ))}
                  </span>
                </div>
              )}
              {(time || players) && (
                <div className="flex gap-3.5 text-zinc-500 dark:text-zinc-400">
                  {time && <span className="flex items-center gap-1.5"><Clock size={14} /> {time} min</span>}
                  {players && <span className="flex items-center gap-1.5"><Users size={14} /> {players}{best && ` · best ${best}`}</span>}
                </div>
              )}
            </div>
          ) : (
            <p className="text-[11px] text-zinc-400">Complexity and player counts appear once a BGG API token is added.</p>
          )}
        </div>

        {/* New copy */}
        {np?.price != null && <NewBand np={np} />}
      </div>
    </div>
  );
}

/** "New" band: price, shipping, shop chip. */
function NewBand({ np }: { np: NewPrice }) {
  const abroad = np.country && np.country !== 'GR' ? np.country : '';
  const href = np.shop_url || np.url;
  const ship = np.shipping == null ? 'Unknown' : np.shipping ? euro(np.shipping) : 'Free';
  return (
    <div className="flex flex-col gap-2.5 border-t border-zinc-100 bg-indigo-50/50 px-4 py-3.5 dark:border-zinc-800 dark:bg-indigo-400/[.07]">
      <div className="flex items-baseline justify-between">
        <span className="text-[10.5px] font-semibold uppercase tracking-[.08em] text-zinc-500">New</span>
        <span className="text-[10.5px] text-zinc-400">via boardgameprices.eu</span>
      </div>
      <div className="flex items-center gap-3 text-[12px] tabular-nums leading-4">
        <span className="font-semibold text-zinc-900 dark:text-zinc-100">{euro(np.price!)}</span>
        <span className={cx('flex items-center gap-1.5', np.shipping === 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-zinc-500 dark:text-zinc-400')}>
          <Truck size={14} /> {ship}
        </span>
      </div>
      <div className="flex items-center gap-2">
        <ShopChip href={href}>
          <Store size={12} /> {np.shop || (abroad ? 'Shop' : 'Greek shop')}
          {href && <ExternalLink size={11} className="opacity-60" />}
        </ShopChip>
        {abroad && <span className="text-xs text-zinc-500">{abroad}</span>}
        {np.in_stock === false && <span className="text-xs text-rose-500">Out of stock</span>}
      </div>
    </div>
  );
}

/** Shop chip; a link to the game at that shop when we have it. */
export function ShopChip({ href, children }: { href: string | null | undefined; children: ReactNode }) {
  const cls = 'flex items-center gap-1 whitespace-nowrap rounded-full bg-indigo-50 px-2 py-0.5 text-xs font-medium text-indigo-700 ring-1 ring-indigo-200 dark:bg-indigo-950/50 dark:text-indigo-200 dark:ring-indigo-900';
  return href ? (
    <a href={href} target="_blank" rel="noreferrer" className={cx(cls, 'transition hover:bg-indigo-100 hover:ring-indigo-300 dark:hover:bg-indigo-900/60')}>{children}</a>
  ) : (
    <span className={cls}>{children}</span>
  );
}
