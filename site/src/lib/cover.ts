import type { Book } from './catalog.ts';
import { h } from './dom.ts';

/** A drawn cover, for books that have no image. Shapes use a 200 by 300 box. */
interface Design {
  ground: string;
  ink: string;
  shapes: { d: string; fill?: string; stroke?: string }[];
}

const repeat = (n: number, fn: (i: number) => string): string =>
  Array.from({ length: n }, (_, i) => fn(i)).join('');
const wave = (y: number) =>
  `M-10 ${y}C40 ${y - 26} 70 ${y + 26} 110 ${y}S180 ${y - 22} 215 ${y + 4}`;
const diamond = (x: number, y: number, r: number) =>
  `M${x} ${y - r}L${x + r} ${y}L${x} ${y + r}L${x - r} ${y}Z`;
const circle = (x: number, y: number, r: number) =>
  `M${x - r} ${y}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0Z`;
const arch = (x: number, w: number, top: number) =>
  `M${x} 300V${top + w / 2}Q${x} ${top + 8} ${x + w / 2} ${top}` +
  `Q${x + w} ${top + 8} ${x + w} ${top + w / 2}V300Z`;
const grid = (r: number) =>
  repeat(9, (i) => diamond(40 + (i % 3) * 60, 150 + Math.floor(i / 3) * 55, r));

const DESIGNS: Record<string, Design> = {
  waves: {
    ground: '#1E5F74',
    ink: '#FFFFFF',
    shapes: [{ d: repeat(5, (i) => wave(150 + i * 30)), stroke: '#BFE3E0' }],
  },
  diamonds: {
    ground: '#A3203B',
    ink: '#FFFFFF',
    shapes: [
      { d: grid(24), fill: '#F4A62A' },
      { d: grid(10), fill: '#A3203B' },
    ],
  },
  hills: {
    ground: '#F0C93A',
    ink: '#27331B',
    shapes: [
      { d: circle(140, 165, 26), fill: '#FFF3C4' },
      { d: 'M0 225Q70 190 200 215V300H0Z', fill: '#55702C' },
    ],
  },
  envelope: {
    ground: '#E9DCC6',
    ink: '#3A2A20',
    shapes: [
      { d: 'M28 165H172V262H28Z', fill: '#FFFFFF', stroke: '#B5533C' },
      { d: 'M28 165L100 222L172 165Z', fill: '#B5533C' },
    ],
  },
  arches: {
    ground: '#2B2A4C',
    ink: '#FFFFFF',
    shapes: [
      { d: arch(24, 68, 150) + arch(108, 68, 150), fill: '#E58B4A' },
      { d: arch(40, 36, 185) + arch(124, 36, 185), fill: '#2B2A4C' },
    ],
  },
  plate: {
    ground: '#D9603B',
    ink: '#FFFFFF',
    shapes: [
      { d: circle(100, 212, 66), fill: '#F6E7D2' },
      {
        d: circle(76, 192, 18) + circle(124, 192, 18) + circle(76, 236, 18) + circle(124, 236, 18),
        fill: '#7C2F1D',
      },
    ],
  },
  blocks: {
    ground: '#7CC4C4',
    ink: '#17393E',
    shapes: [
      { d: 'M30 160H92V222H30ZM108 160H170V222H108Z', fill: '#FFFFFF' },
      { d: `${circle(61, 191, 18)}${diamond(139, 191, 22)}M30 238H170V290H30Z`, fill: '#E4572E' },
    ],
  },
  wheat: {
    ground: '#3E5C3A',
    ink: '#FFFFFF',
    shapes: [
      { d: repeat(4, (i) => `M${40 + i * 40} 300V160`), stroke: '#E9C46A' },
      {
        d: repeat(4, (i) =>
          repeat(5, (j) => diamond(32 + i * 40, 165 + j * 18, 8) + diamond(48 + i * 40, 165 + j * 18, 8)),
        ),
        fill: '#E9C46A',
      },
    ],
  },
};

/** Only patterns that say nothing about the subject, so none is wrong for a book. */
const NEUTRAL = ['waves', 'diamonds', 'hills', 'arches', 'blocks'];

function designFor(book: Book): Design {
  const named = book.placeholder && Object.hasOwn(DESIGNS, book.placeholder);
  if (named) return DESIGNS[book.placeholder!]!;
  const sum = [...book.id].reduce((n, c) => (n * 31 + c.codePointAt(0)!) >>> 0, 0);
  return DESIGNS[NEUTRAL[sum % NEUTRAL.length]!]!;
}

function drawnCover(book: Book): HTMLElement {
  const { ground, ink, shapes } = designFor(book);
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('viewBox', '0 0 200 300');
  for (const { d, fill = 'none', stroke = 'none' } of shapes) {
    const path = document.createElementNS(ns, 'path');
    path.setAttribute('d', d);
    path.setAttribute('fill', fill);
    path.setAttribute('stroke', stroke);
    path.setAttribute('stroke-width', '5');
    svg.append(path);
  }
  const words = h(
    'span',
    { class: 'cover-words' },
    h('span', { class: 'cover-title' }, book.title),
    h('span', { class: 'cover-author' }, book.author),
  );
  const cover = h('span', { class: 'cover', 'aria-hidden': 'true' }, svg, words);
  cover.style.background = ground;
  cover.style.color = ink;
  return cover;
}

/** The book's image, or a drawn cover if it has none or the image fails to load. */
export function coverFor(book: Book): HTMLElement {
  if (!book.cover) return drawnCover(book);
  const img = h('img', { src: book.cover, alt: '', loading: 'lazy', decoding: 'async' });
  const cover = h('span', { class: 'cover cover-photo', 'aria-hidden': 'true' }, img);
  img.addEventListener('error', () => cover.replaceWith(drawnCover(book)), { once: true });
  return cover;
}
