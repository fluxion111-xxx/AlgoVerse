export function mountScrollMotion() {
  const reduced = matchMedia("(prefers-reduced-motion: reduce)"),
    cleanups = [];
  let revision = 0;
  async function build() {
    const current = ++revision;
    while (cleanups.length) cleanups.pop()();
    if (reduced.matches) return;
    await import("../vendor/motion-gallery/motion.js");
    if (current !== revision) return;
    const { animate, scroll } = globalThis.Motion;
    const panels = [...document.querySelectorAll(".transform-panel")],
      section = document.querySelector(".knowledge-scroll");
    function attach(el, properties, settings) {
      const inline = Object.fromEntries(
        Object.keys(properties).map(name => [name, el.style[name]]),
      );
      const animation = animate(el, properties, {
        duration: 1,
        ease: "linear",
      });
      const off = scroll(animation, settings);
      cleanups.push(() => {
        off();
        animation.cancel();
        Object.assign(el.style, inline);
      });
    }

    const knowledge = document.querySelector("#knowledge");
    const opening = knowledge.querySelector(".opening-light");
    const incoming = { target: knowledge, offset: ["start end", "start 28%"] };
    attach(opening.querySelector("i"), {
      transform: ["translate3d(14%,-22%,0) scale(.92)", "translate3d(-10%,10%,0) scale(1.15)"],
      opacity: [0.3, 0.9, 0.46],
    }, incoming);
    attach(opening.querySelector("b"), {
      transform: ["translate3d(-14%,-8%,0)", "translate3d(9%,14%,0)"],
      opacity: [0.62, 0.34],
    }, incoming);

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
    const courseReveal = { target: section, offset: ["start 94%", "start 36%"] };
    attach(section.querySelector(".course-frame"), {
      clipPath: [
        "polygon(0 14%, 74% 4%, 97% 48%, 90% 100%, 0 100%)",
        "polygon(0 0, 100% 0, 100% 50%, 100% 100%, 0 100%)",
      ],
    }, courseReveal);
    attach(section.querySelector(".course-depth"), {
      transform: [
        "translate3d(0,7%,0) scale(1.15)",
        "translate3d(0,0,0) scale(1)",
      ],
    }, { target: section, offset: ["start end", "end 42%"] });

    const edge = document.querySelector(".edge-interlude");
    const across = { target: edge, offset: ["start 86%", "end 17%"] };
    attach(edge.querySelector("i"), {
      transform: ["translate3d(-58%,18%,0)", "translate3d(56%,-18%,0)"],
      opacity: [0.55, 1, 0.68],
    }, across);
    attach(edge.querySelector("b"), {
      transform: ["translate3d(45%,-10%,0)", "translate3d(-40%,10%,0)"],
      opacity: [0.46, 0.78],
    }, across);

    for (const heading of document.querySelectorAll(".experiment-heading h2, .idea-copy h2")) {
      heading.querySelectorAll(".reveal-line > span").forEach((line, i) => {
        attach(line, {
          transform: ["translate3d(0,105%,0)", "translate3d(0,0,0)"],
        }, {
          target: heading,
          offset: i === 0 ? ["start 97%", "start 78%"] : ["start 90%", "start 70%"],
        });
      });
    }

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
  const sync = () => build().catch(error);
  sync();
  reduced.addEventListener("change", sync);
  return () => {
    revision++;
    while (cleanups.length) cleanups.pop()();
    reduced.removeEventListener("change", sync);
  };
}
