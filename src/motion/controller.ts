import { clamp, coverDisplacement, pointerTilt, scrollProgress } from './math.ts';

function startMotion(scope: HTMLElement) {
  scope.dataset.motion = 'full';
  const desktop = window.matchMedia('(min-width: 801px)');
  const finePointer = window.matchMedia('(hover: hover) and (pointer: fine)');
  const hero = scope.querySelector<HTMLElement>('.hero-section');
  const covers = [...scope.querySelectorAll<HTMLElement>('.project-cover')];
  const visibleCovers = new Set<HTMLElement>();
  const animations = new Set<Animation>();
  let heroVisible = true;
  let frame = 0;
  let pointer: { element: HTMLElement; x: number; y: number } | null = null;
  let activeCover: HTMLElement | null = null;
  let heroPointer = { x: 0, y: 0 };

  const resetCover = (element: HTMLElement) => {
    element.style.removeProperty('--tilt-x');
    element.style.removeProperty('--tilt-y');
    element.style.removeProperty('--light-x');
    element.style.removeProperty('--light-y');
    element.classList.remove('is-pointer-active');
  };
  const clearPointer = () => {
    pointer = null;
    heroPointer = { x: 0, y: 0 };
    if (activeCover) resetCover(activeCover);
    activeCover = null;
  };

  // One scheduled frame per input batch. Read geometry before writing styles.
  const update = () => {
    frame = 0;
    if (document.visibilityState === 'hidden') return;
    const height = window.innerHeight;
    const progress = scrollProgress(window.scrollY, document.documentElement.scrollHeight, height);
    const heroRect = heroVisible && hero ? hero.getBoundingClientRect() : null;
    const coverFrames = desktop.matches ? [...visibleCovers].map(element => ({ element, rect: element.getBoundingClientRect() })) : [];
    const pointerRect = pointer && finePointer.matches && desktop.matches ? pointer.element.getBoundingClientRect() : null;
    scope.style.setProperty('--scroll-progress', progress.toFixed(4));
    scope.dataset.parallax = desktop.matches ? 'on' : 'off';
    if (hero && heroRect) {
      const distance = desktop.matches ? clamp(-heroRect.top, -height, height) : 0;
      hero.style.setProperty('--hero-drift', `${(distance * .12).toFixed(2)}px`);
      hero.style.setProperty('--hero-copy-shift', `${clamp(distance * .025, -12, 20).toFixed(2)}px`);
      hero.style.setProperty('--orbit-turn', `${(distance * .025).toFixed(2)}deg`);
      hero.style.setProperty('--hero-x', `${heroPointer.x.toFixed(2)}px`);
      hero.style.setProperty('--hero-y', `${heroPointer.y.toFixed(2)}px`);
    }
    for (const { element, rect } of coverFrames) {
      element.style.setProperty('--cover-shift', `${coverDisplacement(rect.top, rect.height, height).toFixed(2)}px`);
    }
    if (pointer && pointerRect) {
      const tilt = pointerTilt(pointer.x - pointerRect.left, pointer.y - pointerRect.top, pointerRect.width, pointerRect.height);
      pointer.element.style.setProperty('--tilt-x', `${tilt.x.toFixed(2)}deg`);
      pointer.element.style.setProperty('--tilt-y', `${tilt.y.toFixed(2)}deg`);
      pointer.element.style.setProperty('--light-x', `${tilt.lightX.toFixed(2)}%`);
      pointer.element.style.setProperty('--light-y', `${tilt.lightY.toFixed(2)}%`);
      pointer.element.classList.add('is-pointer-active');
    }
  };
  const schedule = () => {
    if (!frame && document.visibilityState !== 'hidden') frame = requestAnimationFrame(update);
  };

  const revealObserver = new IntersectionObserver(entries => {
    for (const entry of entries) {
      if (!entry.isIntersecting) continue;
      const element = entry.target as HTMLElement;
      revealObserver.unobserve(element);
      if (element.dataset.revealed) continue;
      element.dataset.revealed = 'true';
      const siblings = [...(element.parentElement?.children ?? [])].filter(child => child.hasAttribute('data-reveal'));
      const delay = Math.min(Math.max(siblings.indexOf(element), 0), 3) * 75;
      const animation = element.animate([
        { opacity: 0, transform: 'translate3d(0, 26px, 0)' },
        { opacity: 1, transform: 'translate3d(0, 0, 0)' },
      ], { duration: 750, delay, easing: 'cubic-bezier(.22, 1, .36, 1)', fill: 'backwards' });
      animations.add(animation);
      animation.onfinish = animation.oncancel = () => animations.delete(animation);
    }
  }, { threshold: .08 });
  scope.querySelectorAll('[data-reveal]').forEach(element => revealObserver.observe(element));

  const visibilityObserver = new IntersectionObserver(entries => {
    for (const entry of entries) {
      const element = entry.target as HTMLElement;
      if (element === hero) heroVisible = entry.isIntersecting;
      else {
        if (entry.isIntersecting) visibleCovers.add(element);
        else visibleCovers.delete(element);
        element.classList.toggle('is-parallax-visible', entry.isIntersecting);
      }
    }
    schedule();
  }, { rootMargin: '100px 0px' });
  if (hero) visibilityObserver.observe(hero);
  covers.forEach(element => visibilityObserver.observe(element));

  const move = (event: PointerEvent) => {
    if (event.pointerType === 'touch' || !finePointer.matches || !desktop.matches) return;
    const target = event.target instanceof Element ? event.target : null;
    const cover = target?.closest<HTMLElement>('.project-cover') ?? null;
    if (activeCover && activeCover !== cover) resetCover(activeCover);
    activeCover = cover;
    pointer = cover ? { element: cover, x: event.clientX, y: event.clientY } : null;
    heroPointer = hero && target && hero.contains(target) ? {
      x: (event.clientX / window.innerWidth - .5) * 22,
      y: (event.clientY / window.innerHeight - .5) * 16,
    } : { x: 0, y: 0 };
    schedule();
  };
  const leave = () => { clearPointer(); schedule(); };
  const focus = (event: FocusEvent) => {
    leave();
    const element = event.target instanceof Element ? event.target.closest('[data-reveal]') : null;
    if (element) element.getAnimations().forEach(animation => animation.cancel());
  };
  const resize = () => { clearPointer(); schedule(); };
  const visibility = () => {
    clearPointer();
    if (document.visibilityState === 'hidden') {
      cancelAnimationFrame(frame);
      frame = 0;
    } else schedule();
  };
  const resizeObserver = new ResizeObserver(schedule);
  resizeObserver.observe(scope);
  window.addEventListener('scroll', schedule, { passive: true });
  window.addEventListener('resize', resize, { passive: true });
  window.addEventListener('blur', leave);
  scope.addEventListener('pointermove', move, { passive: true });
  scope.addEventListener('pointerleave', leave);
  scope.addEventListener('focusin', focus);
  scope.addEventListener('load', schedule, true);
  document.addEventListener('visibilitychange', visibility);
  desktop.addEventListener('change', resize);
  finePointer.addEventListener('change', resize);
  schedule();

  return () => {
    cancelAnimationFrame(frame);
    revealObserver.disconnect();
    visibilityObserver.disconnect();
    resizeObserver.disconnect();
    animations.forEach(animation => animation.cancel());
    window.removeEventListener('scroll', schedule);
    window.removeEventListener('resize', resize);
    window.removeEventListener('blur', leave);
    scope.removeEventListener('pointermove', move);
    scope.removeEventListener('pointerleave', leave);
    scope.removeEventListener('focusin', focus);
    scope.removeEventListener('load', schedule, true);
    document.removeEventListener('visibilitychange', visibility);
    desktop.removeEventListener('change', resize);
    finePointer.removeEventListener('change', resize);
    covers.forEach(element => {
      resetCover(element);
      element.style.removeProperty('--cover-shift');
      element.classList.remove('is-parallax-visible');
    });
    ['--hero-drift', '--hero-copy-shift', '--hero-x', '--hero-y', '--orbit-turn'].forEach(property => hero?.style.removeProperty(property));
    scope.style.removeProperty('--scroll-progress');
    delete scope.dataset.motion;
    delete scope.dataset.parallax;
  };
}

export function mountPortfolioMotion(scope: HTMLElement) {
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
  let stop = () => {};
  const configure = () => {
    stop();
    if (reduced.matches || !('IntersectionObserver' in window) || !('ResizeObserver' in window)) {
      scope.dataset.motion = 'reduced';
      stop = () => { delete scope.dataset.motion; };
    } else stop = startMotion(scope);
  };
  configure();
  reduced.addEventListener('change', configure);
  return () => { reduced.removeEventListener('change', configure); stop(); };
}
