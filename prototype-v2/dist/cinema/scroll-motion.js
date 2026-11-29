export function mountScrollMotion() {
  const reduced = matchMedia("(prefers-reduced-motion: reduce)"),
    cleanups = [];
  let dead = false;
  async function build() {
    while (cleanups.length) cleanups.pop()();
    if (dead || reduced.matches) return;
    await import("../vendor/motion-gallery/motion.js");
    const { animate, scroll } = globalThis.Motion;
    const panels = [...document.querySelectorAll(".transform-panel")],
      section = document.querySelector(".knowledge-scroll");
    function attach(el, properties, settings) {
      const animation = animate(el, properties, {
        duration: 1,
        ease: "linear",
      });
      const off = scroll(animation, settings);
      cleanups.push(() => {
        off();
        animation.cancel();
      });
    }
    panels.forEach((panel, i) =>
      attach(
        panel,
        {
          transform: [
            `translate3d(${[85, 0, -75][i]}px,${[30, 80, 120][i]}px,0) rotate(${[-6, 7, -5][i]}deg) scale(.88)`,
            "translate3d(0,0,0) rotate(0deg) scale(1)",
          ],
        },
        { target: section, offset: ["start 95%", "start 24%"] },
      ),
    );
    attach(
      document.querySelector(".hero-type"),
      { transform: ["translate3d(0,0,0)", "translate3d(0,-65px,0)"] },
      {
        target: document.querySelector(".hero"),
        offset: ["start start", "end start"],
      },
    );
    attach(
      document.querySelector(".lab-image"),
      {
        clipPath: [
          "polygon(0% 0%, 80% 0%, 100% 100%, 0% 100%)",
          "polygon(0% 0%, 100% 0%, 100% 100%, 0% 100%)",
        ],
      },
      {
        target: document.querySelector(".idea-section"),
        offset: ["start end", "start 12%"],
      },
    );
    attach(
      document.querySelector(".lab-image img"),
      {
        transform: [
          "scale(1.12) translateY(3%)",
          "scale(1.04) translateY(-3%)",
        ],
      },
      {
        target: document.querySelector(".idea-section"),
        offset: ["start end", "end start"],
      },
    );
  }
  function error() {
    document.body.dataset.scrollMotion = "static";
  }
  build().catch(error);
  reduced.addEventListener("change", build);
  return () => {
    dead = true;
    while (cleanups.length) cleanups.pop()();
    reduced.removeEventListener("change", build);
  };
}
