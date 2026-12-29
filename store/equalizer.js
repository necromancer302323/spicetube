// NAME: Equalizer
// AUTHOR: Spicetube
// DESCRIPTION: 6-band equalizer with presets such as Bass Boost, Vocal and Treble. Button in the player bar.
(() => {
  const { h, Player, LocalStorage, PopupModal, showNotification } = Spicetube;
  const BANDS = [60, 170, 400, 1000, 3500, 10000];
  const PRESETS = { Off: [0, 0, 0, 0, 0, 0], "Bass Boost": [8, 6, 2, 0, 0, 0], Vocal: [-3, -1, 2, 4, 3, 0], Treble: [0, 0, 0, 1, 4, 7], Electronic: [6, 4, 0, -1, 3, 5], Acoustic: [3, 2, 1, 1, 2, 3], "Late Night": [-4, -1, 1, 2, 1, -2] };
  let gains = JSON.parse(LocalStorage.get("equalizer") || "null") || PRESETS.Off;
  let ctx = null, source = null, wired = null, filters = [], pre = null, waiting = false;
  const isOff = () => gains.every((g) => g === 0);
  function apply() {
    filters.forEach((f, i) => f.gain.setTargetAtTime(gains[i], ctx.currentTime, 0.03));
    // Turn the input down by the biggest boost so loud songs don't distort
    pre?.gain.setTargetAtTime(10 ** (-Math.max(0, ...gains) / 20), ctx.currentTime, 0.03);
    btn.active = !isOff();
  }
  async function wire() {
    const video = document.querySelector("#movie_player video");
    if (isOff() && !source || !video) return;
    if (wired === video) return apply();
    ctx ??= new AudioContext();
    // Audio routed into a suspended context is silent, so never connect before it is running
    if (ctx.state !== "running") {
      if (!waiting) {
        waiting = true;
        const go = async () => { await ctx.resume(); if (ctx.state === "running") { ["pointerdown", "keydown"].forEach((t) => removeEventListener(t, go, true)); waiting = false; wire(); } };
        ["pointerdown", "keydown"].forEach((t) => addEventListener(t, go, true));
        go();
      }
      return;
    }
    try { source = ctx.createMediaElementSource(video); } catch (e) { return showNotification("The equalizer can't connect because something else is already processing the audio", true); }
    wired = video;
    pre = ctx.createGain();
    filters = BANDS.map((f, i) => new BiquadFilterNode(ctx, { frequency: f, Q: 1, type: i === 0 ? "lowshelf" : i === BANDS.length - 1 ? "highshelf" : "peaking" }));
    [source, pre, ...filters, ctx.destination].reduce((a, b) => (a.connect(b), b));
    apply();
  }
  const set = (g) => { gains = [...g]; LocalStorage.set("equalizer", JSON.stringify(gains)); btn.active = !isOff(); wire(); };
  function open() {
    const label = (f) => (f >= 1000 ? `${f / 1000} kHz` : `${f} Hz`);
    const sliders = BANDS.map((f, i) => {
      const out = h("span", { style: { width: "52px", textAlign: "right" } }, `${gains[i]} dB`);
      const input = h("input", { type: "range", min: -12, max: 12, step: 1, value: gains[i], ariaLabel: label(f), style: { flex: 1, accentColor: "var(--spice-button)" }, oninput: () => { const g = [...gains]; g[i] = +input.value; out.textContent = `${g[i]} dB`; set(g); } });
      return h("label", { style: { display: "flex", alignItems: "center", gap: "12px", padding: "5px 0" } }, h("span", { style: { width: "60px" } }, label(f)), input, out);
    });
    PopupModal.display({ title: "Equalizer", content: h("div", {},
      h("div", { style: { display: "flex", flexWrap: "wrap", gap: "8px", marginBottom: "16px" } }, Object.entries(PRESETS).map(([n, g]) =>
        h("button", { className: `spicetube-btn${g.join() === gains.join() ? " active" : ""}`, style: { border: "1px solid currentColor", padding: "0 14px" }, onclick: () => { set(g); open(); } }, n))), sliders) });
  }
  const btn = new Spicetube.Playbar.Button("Equalizer", '<svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor"><path d="M10 20h4V4h-4v16zm-6 0h4v-8H4v8zM16 9v11h4V9h-4z"/></svg>', open);
  Player.addEventListener("songchange", wire);
  btn.active = !isOff();
  wire();
})();
