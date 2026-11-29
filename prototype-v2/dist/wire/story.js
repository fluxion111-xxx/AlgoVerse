const pic = (src, alt) => `<img src="${src}" alt="${alt}" draggable="false">`;
const shots = [
  {
    label: "阵列",
    title: ["荒原上的", "一台望远镜。"],
    text: ["天线分散在平原上。", "它们一起观测同一片天空。"],
    file: "../assets/observatory.webp",
    alt: "新墨西哥州平原上一列射电望远镜",
    subject: "阵列全景 · braincontour / Pexels",
  },
  {
    label: "基线",
    title: ["换个位置，", "换一种尺度。"],
    text: ["运输车沿轨道移动天线。", "间距改变能分辨的细节。"],
    file: "media/transporter.webp",
    alt: "在甚大阵列移动天线的专用运输车",
    subject: "天线运输 · BriYYZ / CC BY-SA 2.0",
  },
  {
    label: "信号",
    title: ["多路信号，", "怎样合在一起？"],
    text: ["接收机采集各路信号。", "相关器比较成对的数据。"],
    file: "media/dish.webp",
    alt: "甚大阵列单台射电天线的反射面",
    subject: "单台接收端 · Cap'n Refsmmat / CC BY-SA 3.0",
  },
];
export function renderStory(root) {
  root.innerHTML = `<div class="reel-track"><section class="reel" aria-label="射电现场"><div class="film"><div class="frames">${shots.map((s, i) => `<div class="frame f${i}">${pic(s.file, s.alt)}</div>`).join("")}</div><div class="matte"></div><div class="filmcopy"><div class="eyeline">计算现场 <i></i> 新墨西哥州 · VLA</div><h1></h1><p id="synopsis"></p></div><div class="diagram" aria-hidden="true"><span>天线 A</span><i></i><b>相关器</b><i></i><span>天线 B</span></div><small class="subject"></small></div>
  <div class="reel-bar"><button id="play">连续播放</button><div class="shot-buttons" aria-label="选择镜头">${shots.map((s, i) => `<button data-shot="${i}"><small>0${i + 1}</small> ${s.label}</button>`).join("")}</div><a class="credit-link" href="credits.html">影像出处</a></div><div class="film-progress"><i></i></div></section></div>
  <section class="afterfilm"><div><p class="eyeline">现场手记</p><h2>天线之间，<br>也有数据。</h2></div><div><p>阵列留下各对天线的比较结果。<br>天文学家用这些测量重建图像。</p><a href="https://public.nrao.edu/telescopes/vla/" target="_blank" rel="noopener">查阅 NRAO 现场资料</a></div></section>
  <div class="exits"><a href="#/library/cs3-course"><small>开源课程</small><strong>翻开 CS3 目录</strong></a><a href="#/lab/join"><small>可运行实验</small><strong>打开样本台</strong></a></div>`;
  const track = root.querySelector(".reel-track"),
    stage = root.querySelector(".reel"),
    film = root.querySelector(".film"),
    frames = [...root.querySelectorAll(".frame")],
    controls = [...root.querySelectorAll("[data-shot]")],
    play = root.querySelector("#play");
  const reduce = matchMedia("(prefers-reduced-motion: reduce)");
  let active = -1,
    raf = 0,
    playing = false,
    progress = 0;
  const clamp = (x) => Math.min(1, Math.max(0, x));
  function geometry() {
    const top = document.querySelector(".bar").offsetHeight;
    return {
      start: track.offsetTop - top,
      span: Math.max(1, track.offsetHeight - stage.offsetHeight),
    };
  }
  function paint() {
    const g = geometry();
    progress = clamp((scrollY - g.start) / g.span);
    const i = progress < 0.305 ? 0 : progress < 0.655 ? 1 : 2;
    const incoming = [
      1,
      clamp((progress - 0.275) / 0.1),
      clamp((progress - 0.625) / 0.1),
    ];
    frames.forEach((f, j) => {
      const t = reduce.matches ? Number(j <= i) : incoming[j];
      f.style.setProperty("--reveal", String(100 * (1 - t)) + "%");
      f.style.setProperty(
        "--drift",
        reduce.matches ? "0%" : (progress - [0, 0.34, 0.69][j]) * 3.5 + "%",
      );
    });
    stage.style.setProperty("--length", progress);
    stage.dataset.shot = String(i);
    if (i === active) return;
    active = i;
    const s = shots[i];
    film.querySelector("h1").innerHTML = s.title
      .map((t) => `<span><b>${t}</b></span>`)
      .join("");
    film.querySelector("#synopsis").innerHTML = s.text.join("<br>");
    film.querySelector(".subject").textContent = s.subject;
    controls.forEach((c, n) => c.setAttribute("aria-pressed", String(n === i)));
  }
  function seek(p) {
    const g = geometry();
    window.scrollTo(0, g.start + p * g.span);
    paint();
  }
  function stop() {
    playing = false;
    cancelAnimationFrame(raf);
    play.textContent = "连续播放";
    play.setAttribute("aria-pressed", "false");
  }
  function start() {
    if (playing) {
      stop();
      return;
    }
    if (progress > 0.985) seek(0);
    playing = true;
    play.textContent = "暂停播放";
    play.setAttribute("aria-pressed", "true");
    const start = performance.now() - progress * 14500;
    function tick(now) {
      if (!playing) return;
      const p = clamp((now - start) / 14500);
      seek(p);
      if (p < 1) raf = requestAnimationFrame(tick);
      else stop();
    }
    raf = requestAnimationFrame(tick);
  }
  controls.forEach(
    (b, n) =>
      (b.onclick = () => {
        stop();
        seek([0, 0.43, 0.84][n]);
      }),
  );
  play.onclick = start;
  const key = (e) => {
    if (
      [
        "ArrowDown",
        "ArrowUp",
        "PageDown",
        "PageUp",
        "Home",
        "End",
        " ",
      ].includes(e.key) &&
      e.target !== play
    )
      stop();
  };
  const hidden = () => {
    if (document.hidden) stop();
  };
  const cancelOnInput = ["touchstart", "wheel"];
  cancelOnInput.forEach((ev) =>
    window.addEventListener(ev, stop, { passive: true }),
  );
  window.addEventListener("keydown", key);
  window.addEventListener("resize", paint);
  window.addEventListener("scroll", paint, { passive: true });
  document.addEventListener("visibilitychange", hidden);
  reduce.addEventListener("change", paint);
  paint();
  return () => {
    stop();
    cancelOnInput.forEach((ev) => window.removeEventListener(ev, stop));
    window.removeEventListener("keydown", key);
    window.removeEventListener("resize", paint);
    window.removeEventListener("scroll", paint);
    document.removeEventListener("visibilitychange", hidden);
    reduce.removeEventListener("change", paint);
  };
}
