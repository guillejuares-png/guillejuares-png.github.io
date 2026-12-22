// Pestañas por tema y botones «Ver todos», comunes a Mercado, Plazo fijo y Letras (van en el navegador).
export function iniciarPestanas() {
  // Pestañas: los temas de arriba y las vistas de cada tema. Con #id en la dirección se abre la que contiene ese elemento.
  const tabsDe = (lista: HTMLElement) => [...lista.querySelectorAll<HTMLButtonElement>('[role="tab"]')];
  const activar = (tab: HTMLButtonElement) => {
    for (const t of tabsDe(tab.closest<HTMLElement>('[role="tablist"]')!)) {
      const si = t === tab;
      t.setAttribute('aria-selected', String(si));
      t.tabIndex = si ? 0 : -1;
      document.getElementById(t.getAttribute('aria-controls')!)!.hidden = !si;
    }
    // El selector de período solo aparece en las vistas que lo usan
    const rangos = tab.closest('.fila-sub')?.querySelector<HTMLElement>('[data-ocultar-en]');
    if (rangos) rangos.hidden = rangos.dataset.ocultarEn === tab.getAttribute('aria-controls');
  };
  document.querySelectorAll<HTMLElement>('[role="tablist"]').forEach((lista) => {
    const tabs = tabsDe(lista);
    tabs.forEach((tab, i) => {
      tab.addEventListener('click', () => {
        activar(tab);
        history.replaceState(null, '', `#${tab.getAttribute('aria-controls')}`);
      });
      tab.addEventListener('keydown', (e) => {
        const n = e.key === 'ArrowRight' ? i + 1 : e.key === 'ArrowLeft' ? i - 1 : e.key === 'Home' ? 0 : e.key === 'End' ? tabs.length - 1 : null;
        if (n === null) return;
        e.preventDefault();
        const otra = tabs[(n + tabs.length) % tabs.length];
        otra.focus(); otra.click();
      });
    });
  });
  const desdeHash = () => {
    const destino = location.hash.length > 1 ? document.getElementById(decodeURIComponent(location.hash.slice(1))) : null;
    if (!destino) return;
    for (let p: HTMLElement | null = destino; p; p = p.parentElement) {
      if (p.getAttribute('role') !== 'tabpanel') continue;
      const tab = document.querySelector<HTMLButtonElement>(`[role="tab"][aria-controls="${p.id}"]`);
      if (tab) activar(tab);
    }
    // Un tema abre desde arriba, con las pestañas a la vista; lo demás, en su lugar
    destino.scrollIntoView();
  };
  desdeHash();
  window.addEventListener('hashchange', desdeHash);
}

/** Listas recortadas: <button data-ver-mas="id-de-la-tabla">. Las filas de más llevan la clase «extra» y la tabla, «recortada». */
export function iniciarVerMas() {
  document.querySelectorAll<HTMLButtonElement>('[data-ver-mas]').forEach((b) => {
    const tabla = document.getElementById(b.dataset.verMas!)!;
    const texto = b.textContent!.trim();
    b.addEventListener('click', () => {
      const abierta = !tabla.classList.toggle('recortada');
      b.setAttribute('aria-expanded', String(abierta));
      b.textContent = abierta ? 'Ver menos' : texto;
    });
  });
}
