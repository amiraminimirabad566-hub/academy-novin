(() => {
  const root = document.querySelector(".home-slider");
  if (!root) return;
  const slides = [...root.querySelectorAll(".hero-slide")];
  const dots = [...root.querySelectorAll(".slider-dot")];
  const previous = root.querySelector("#sliderPrev");
  const next = root.querySelector("#sliderNext");
  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  let active = 0;
  let timer = null;
  const show = (index) => {
    active = (index + slides.length) % slides.length;
    slides.forEach((slide, i) => {
      const selected = i === active;
      slide.classList.toggle("is-active", selected);
      slide.setAttribute("aria-hidden", String(!selected));
      slide.inert = !selected;
    });
    dots.forEach((dot, i) => {
      const selected = i === active;
      dot.classList.toggle("is-active", selected);
      dot.setAttribute("aria-pressed", String(selected));
    });
  };
  const stop = () => { if (timer) window.clearInterval(timer); timer = null; };
  const start = () => {
    stop();
    if (!reduceMotion && !document.hidden) timer = window.setInterval(() => show(active + 1), 6500);
  };
  dots.forEach(dot => dot.addEventListener("click", () => { show(Number(dot.dataset.go)); start(); }));
  previous?.addEventListener("click", () => { show(active - 1); start(); });
  next?.addEventListener("click", () => { show(active + 1); start(); });
  root.addEventListener("mouseenter", stop);
  root.addEventListener("mouseleave", start);
  root.addEventListener("focusin", stop);
  root.addEventListener("focusout", event => { if (!root.contains(event.relatedTarget)) start(); });
  document.addEventListener("visibilitychange", () => document.hidden ? stop() : start());
  show(0);
  start();
})();