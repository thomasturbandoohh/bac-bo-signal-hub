(() => {
  if (window.__bacboPainel) return;
  window.__bacboPainel = true;

  const KEY = "bacbo:" + location.hostname; // lembra o estado por site (o casino)
  const SIZES = [
    { w: 0.92, h: 0.42 }, // compacto: o jogo continua visível
    { w: 0.96, h: 0.62 },
    { w: 1, h: 1 },       // ecrã inteiro
  ];
  let st = { open: false, min: false, x: null, y: null, size: 0 };

  const host = document.createElement("div");
  host.style.cssText = "all:initial;position:fixed;inset:0;pointer-events:none;z-index:2147483647";
  const root = host.attachShadow({ mode: "closed" });
  root.innerHTML = `
  <style>
    *{box-sizing:border-box;font-family:system-ui,-apple-system,Segoe UI,Roboto,sans-serif}
    .win{position:fixed;display:none;flex-direction:column;pointer-events:auto;background:#0b0f19;border:1px solid rgba(96,165,250,.35);border-radius:16px;overflow:hidden;box-shadow:0 18px 50px rgba(0,0,0,.55),0 0 0 1px rgba(0,0,0,.4)}
    .bar{display:flex;align-items:center;gap:6px;height:38px;padding:0 6px 0 10px;background:linear-gradient(180deg,#141b2d,#0f1524);border-bottom:1px solid rgba(148,163,184,.15);touch-action:none;cursor:grab;user-select:none;-webkit-user-select:none}
    .bar img{width:20px;height:20px;border-radius:6px}
    .t{flex:1;color:#e2e8f0;font-size:13px;font-weight:600;letter-spacing:.2px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
    .t small{color:#60a5fa;font-weight:600;margin-left:4px}
    button{all:unset;display:grid;place-items:center;width:30px;height:30px;border-radius:9px;color:#cbd5e1;font-size:15px;cursor:pointer}
    button:active{background:rgba(148,163,184,.18)}
    iframe{flex:1;width:100%;border:0;background:#0b0f19}
    .shield{position:absolute;inset:38px 0 0;display:none}
    .bubble{position:fixed;display:none;pointer-events:auto;width:56px;height:56px;border-radius:50%;padding:0;background:radial-gradient(circle at 30% 30%,#1e3a8a,#0b0f19);border:1px solid rgba(96,165,250,.6);box-shadow:0 8px 24px rgba(0,0,0,.5),0 0 18px rgba(59,130,246,.45);touch-action:none;cursor:grab}
    .bubble img{width:100%;height:100%;border-radius:50%;object-fit:cover;pointer-events:none}
  </style>
  <div class="win">
    <div class="bar">
      <img alt="" src="${chrome.runtime.getURL("icon-48.png")}">
      <div class="t">Bac Bo Signal Hub<small>● ao vivo</small></div>
      <button data-a="reload" title="Recarregar">↻</button>
      <button data-a="size" title="Tamanho">⤢</button>
      <button data-a="min" title="Minimizar">–</button>
      <button data-a="close" title="Fechar">✕</button>
    </div>
    <iframe allow="clipboard-write; autoplay; fullscreen"></iframe>
    <div class="shield"></div>
  </div>
  <button class="bubble" title="Abrir o painel"><img alt="Robô" src="${chrome.runtime.getURL("icon-128.png")}"></button>`;

  const win = root.querySelector(".win");
  const bar = root.querySelector(".bar");
  const frame = root.querySelector("iframe");
  const shield = root.querySelector(".shield");
  const bubble = root.querySelector(".bubble");

  const vw = () => window.innerWidth, vh = () => window.innerHeight;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

  function save() { chrome.storage.local.set({ [KEY]: st }); }

  function layout() {
    const s = SIZES[st.size] || SIZES[0];
    const w = Math.round(Math.min(vw() * s.w, s.w === 1 ? vw() : 520));
    const h = Math.round(vh() * s.h);
    if (st.x == null || st.size === 2) { st.x = Math.round((vw() - w) / 2); }
    if (st.y == null || st.size === 2) { st.y = s.h === 1 ? 0 : vh() - h - 12; }
    st.x = clamp(st.x, 0, Math.max(0, vw() - w));
    st.y = clamp(st.y, 0, Math.max(0, vh() - 38));
    Object.assign(win.style, { width: w + "px", height: h + "px", left: st.x + "px", top: st.y + "px", borderRadius: st.size === 2 ? "0" : "16px" });
    const bx = clamp(st.bx ?? vw() - 72, 0, vw() - 56), by = clamp(st.by ?? vh() * 0.55, 0, vh() - 56);
    Object.assign(bubble.style, { left: bx + "px", top: by + "px" });
  }

  function render() {
    if (st.open && !frame.src) frame.src = chrome.runtime.getURL("panel.html");
    win.style.display = st.open && !st.min ? "flex" : "none";
    bubble.style.display = st.open && st.min ? "block" : "none";
    layout();
  }

  function draggable(el, handle, onMove, onTap) {
    let sx, sy, ox, oy, moved = false, id = null;
    handle.addEventListener("pointerdown", (e) => {
      if (e.target.closest && e.target.closest("button") && e.target !== bubble) return;
      id = e.pointerId; moved = false; sx = e.clientX; sy = e.clientY;
      const r = el.getBoundingClientRect(); ox = r.left; oy = r.top;
      handle.setPointerCapture(id); shield.style.display = "block";
    });
    handle.addEventListener("pointermove", (e) => {
      if (e.pointerId !== id) return;
      const dx = e.clientX - sx, dy = e.clientY - sy;
      if (!moved && Math.hypot(dx, dy) < 6) return;
      moved = true; onMove(ox + dx, oy + dy);
    });
    const end = (e) => {
      if (e.pointerId !== id) return;
      id = null; shield.style.display = "none";
      if (moved) save(); else if (onTap) onTap();
    };
    handle.addEventListener("pointerup", end);
    handle.addEventListener("pointercancel", end);
  }

  draggable(win, bar, (x, y) => { if (st.size === 2) return; st.x = x; st.y = y; layout(); });
  draggable(bubble, bubble, (x, y) => { st.bx = x; st.by = y; layout(); }, () => { st.min = false; save(); render(); });

  root.querySelectorAll(".bar button").forEach((b) => b.addEventListener("click", (e) => {
    e.stopPropagation();
    const a = b.dataset.a;
    if (a === "close") st.open = false;
    if (a === "min") st.min = true;
    if (a === "size") { st.size = (st.size + 1) % SIZES.length; st.x = st.y = null; }
    if (a === "reload") frame.contentWindow && frame.contentWindow.postMessage({ type: "bacbo-reload" }, "*");
    save(); render();
  }));

  chrome.runtime.onMessage.addListener((m) => {
    if (!m || m.type !== "bacbo-toggle") return;
    if (st.open && st.min) st.min = false; else st.open = !st.open, st.min = false;
    save(); render();
  });

  window.addEventListener("resize", () => st.open && layout());

  const mount = () => (document.body || document.documentElement).appendChild(host);
  chrome.storage.local.get(KEY, (r) => {
    if (r && r[KEY]) st = { ...st, ...r[KEY] };
    mount(); render();
  });
})();
