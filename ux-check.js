/* UX check: open any page with ?uxcheck in the address, or run uxCheck() in the console */
function uxCheck() {
  const root = document.documentElement,
    W = root.clientWidth,
    H = innerHeight,
    found = [];
  const css = e => getComputedStyle(e),
    box = e => e.getBoundingClientRect();
  const rtl = css(root).direction === 'rtl' || css(document.body).direction === 'rtl';
  const name = e =>
    e.tagName.toLowerCase() +
    (e.id ? '#' + e.id : '') +
    [...e.classList]
      .slice(0, 2)
      .map(c => '.' + c)
      .join('');
  const add = (type, e, note) => found.push({ type, where: e ? name(e) : 'page', note, e });
  const shown = e => {
    const r = box(e),
      s = css(e);
    return r.width > 0 && r.height > 0 && s.visibility !== 'hidden' && +s.opacity > 0;
  };
  const up = (e, f) => {
    for (let p = e.parentElement; p && p !== document.body; p = p.parentElement)
      if (f(css(p), p)) return p;
    return null;
  };
  const all = [...document.body.querySelectorAll('*')].filter(
    e => !e.closest('#ux-panel,script,style,svg *,noscript') && shown(e),
  );

  /* 1. the viewport tag */
  const v = document.querySelector('meta[name=viewport]');
  if (!v || !/width=device-width/.test(v.content))
    add('VIEWPORT', null, 'the tag is missing or wrong');
  else if (/user-scalable=(no|0)|maximum-scale=1(\.0)?\b/.test(v.content))
    add('VIEWPORT', null, 'zoom is blocked');

  /* 2. anything that pushes the page sideways. In Arabic pages it goes out from the left */
  const x = window.scrollX,
    side = root.scrollWidth - W;
  const past = e => {
    const r = box(e);
    return Math.round(rtl ? -(r.left + x) : r.right + x - W);
  };
  const out = all.filter(e => {
    const s = css(e),
      r = box(e);
    if (past(e) < 2) return false;
    if (s.position === 'fixed' || up(e, q => q.position === 'fixed'))
      return (
        side < 2 && r.right > 0 && r.left < W
      ); /* a loose page stretches fixed bars too */
    return !up(e, q => q.overflowX !== 'visible');
  });
  if (side > 1) add('SIDEWAYS', null, 'the page is ' + side + 'px wider than the screen');
  for (const e of out.filter(e => !out.includes(e.parentElement))) {
    let c = e,
      n;
    while (
      (n = [...c.children].filter(k => out.includes(k)).sort((a, b) => past(b) - past(a))[0])
    )
      c = n;
    add(
      'SIDEWAYS',
      e,
      past(c) + 'px outside' + (c === e ? '' : ', look at ' + name(c) + ' inside it'),
    );
  }

  /* the same inside a main area or a dialog that has its own scrolling */
  for (const e of all.filter(
    e => /auto|scroll/.test(css(e).overflowX) && box(e).width > W * 0.6,
  ))
    if (
      e.scrollWidth > e.clientWidth + 1 &&
      (e.matches('main') || e.scrollHeight > e.clientHeight + 1)
    )
      add('SIDEWAYS', e, 'its content is ' + (e.scrollWidth - e.clientWidth) + 'px too wide');

  /* 3. things to tap: 44 by 44, and 16px text in fields so iPhone does not zoom in */
  const taps = 'a[href],button,input,select,textarea,summary,[role=button],[onclick]';
  for (const e of all.filter(e => e.matches(taps))) {
    if (e.matches('a') && css(e).display === 'inline') continue;
    const t = (e.matches('[type=checkbox],[type=radio]') && e.closest('label')) || e,
      r = box(t);
    if (r.width < 43.5 || r.height < 43.5)
      add('SMALL', e, Math.round(r.width) + '×' + Math.round(r.height));
    if (
      e.matches('input:not([type=checkbox],[type=radio],[type=range]),select,textarea') &&
      parseFloat(css(e).fontSize) < 16
    )
      add('IOS ZOOM', e, 'font is ' + css(e).fontSize);
  }

  /* 4. text that is too small or cut */
  const text = all.filter(e =>
    [...e.childNodes].some(n => n.nodeType === 3 && n.data.trim()),
  );
  for (const e of text) {
    const s = css(e);
    if (parseFloat(s.fontSize) < 12) add('TINY TEXT', e, s.fontSize);
    if (
      s.display !== 'inline' &&
      e.scrollWidth > e.clientWidth + 1 &&
      s.textOverflow !== 'ellipsis' &&
      !/auto|scroll/.test(s.overflowX)
    )
      add('CUT TEXT', e, e.textContent.trim().slice(0, 30));
  }

  /* 5. a bottom bar that covers the end of the page */
  const bar = all.find(
    e =>
      css(e).position === 'fixed' &&
      box(e).bottom > H - 40 &&
      box(e).top > H * 0.6 &&
      box(e).width > W * 0.6,
  );
  if (bar) {
    /* the part that scrolls: a main area of its own, or the whole page */
    const area = all.find(
      e =>
        /auto|scroll/.test(css(e).overflowY) &&
        box(e).width > W * 0.6 &&
        box(e).height > H * 0.5 &&
        e.scrollHeight > e.clientHeight + 1,
    );
    const inside = text.filter(
      e =>
        (!area || area.contains(e)) &&
        css(e).position !== 'fixed' &&
        !up(e, q => q.position === 'fixed'),
    );
    const last = Math.max(0, ...inside.map(e => box(e).bottom));
    const room = area
      ? area.scrollHeight - area.scrollTop + box(area).top - last + H - box(area).bottom
      : Math.max(root.scrollHeight, H) - scrollY - last;
    const need = H - box(bar).top;
    if (room < need)
      add('COVERED', bar, 'hides the last ' + Math.round(need - room) + 'px of the page');
  }
  return found;
}
if (/[?&]uxcheck\b/.test(location.search)) {
  const show = () => {
    document.getElementById('ux-panel')?.remove();
    document.querySelectorAll('[data-ux]').forEach(e => {
      e.style.outline = '';
      e.removeAttribute('data-ux');
    });
    const l = uxCheck(),
      p = document.createElement('div');
    l.forEach(x => {
      if (x.e) {
        x.e.dataset.ux = x.type;
        x.e.style.outline = '3px solid red';
      }
    });
    const sum = {};
    l.forEach(x => (sum[x.type + ' | ' + x.where] ||= []).push(x.note));
    p.id = 'ux-panel';
    p.dir = 'ltr';
    const w = document.documentElement.clientWidth,
      k = Math.max(1, innerWidth / w); /* zoomed out? */
    p.style.cssText =
      'position:absolute;top:' +
      scrollY +
      'px;box-sizing:border-box;max-height:50vh;overflow:auto;' +
      'z-index:2147483647;background:#111;color:#fff;text-align:left;padding:12px;width:' +
      w * k +
      'px;' +
      (getComputedStyle(document.body).direction === 'rtl' ? 'right:0;' : 'left:0;') +
      'font:' +
      13 * k +
      'px/1.6 monospace';
    p.textContent =
      w +
      '×' +
      Math.round(innerHeight / k) +
      ': ' +
      (l.length ? l.length + ' problems (tap here to close)' : 'ALL GOOD');
    Object.entries(sum).forEach(([k, n]) => {
      const d = document.createElement('div');
      d.textContent = k + ' | ' + n[0] + (n.length > 1 ? ' ×' + n.length : '');
      p.append(d);
    });
    p.onclick = () => p.remove();
    document.body.append(p);
  };
  addEventListener('load', () => setTimeout(show, 600));
  addEventListener('resize', () => setTimeout(show, 300));
  /* apps that change screens without reloading: check again after every tap */
  addEventListener('click', e => e.target.closest('#ux-panel') || setTimeout(show, 700));
}
