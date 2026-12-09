// Cinna web — shared behaviour: mobile menu, scroll reveals, hero parallax.
(() => {
  const btn = document.querySelector('.menu-btn');
  const links = document.querySelector('.nav .links');
  if (btn && links) btn.addEventListener('click', () => links.classList.toggle('open'));

  const io = new IntersectionObserver((entries) => {
    entries.forEach((e) => { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); } });
  }, { threshold: 0.12 });
  document.querySelectorAll('.reveal').forEach((el) => io.observe(el));

  const hero = document.querySelector('.hero');
  if (hero && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
    const onScroll = () => {
      const p = Math.min(1, window.scrollY / hero.offsetHeight);
      hero.style.setProperty('--p', p.toFixed(3));
    };
    addEventListener('scroll', onScroll, { passive: true });
    onScroll();
  }
})();

// Unsplash photos (free licence) used across the site, matching the app.
window.CINNA_PHOTO = (id, w = 1200) => `https://images.unsplash.com/photo-${id}?w=${w}&q=72&auto=format&fit=crop`;
