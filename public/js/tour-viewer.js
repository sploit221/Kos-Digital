(function () {
  'use strict';

  var modal = document.getElementById('tourModal');
  var viewerEl = document.getElementById('tourViewer');
  var emptyEl = document.getElementById('tourEmpty');
  var loadingEl = document.getElementById('tourLoading');
  var thumbsEl = document.getElementById('tourThumbnails');
  var titleEl = document.getElementById('tourModalTitle');
  if (!modal || !viewerEl || !thumbsEl) return;

  var viewer = null;
  var scenes = [];
  var activeIndex = 0;
  var currentRoomType = '';

  function setLoading(show) {
    if (loadingEl) loadingEl.classList.toggle('hidden', !show);
    if (loadingEl) loadingEl.classList.toggle('grid', show);
  }

  function setEmpty(show) {
    if (emptyEl) emptyEl.classList.toggle('hidden', !show);
    if (emptyEl) emptyEl.classList.toggle('grid', show);
    viewerEl.classList.toggle('hidden', show);
  }

  function openModal() {
    modal.classList.remove('hidden');
    modal.setAttribute('aria-hidden', 'false');
    document.body.style.overflow = 'hidden';
  }

  function closeModal() {
    modal.classList.add('hidden');
    modal.setAttribute('aria-hidden', 'true');
    document.body.style.overflow = '';
    destroyViewer();
    scenes = [];
    activeIndex = 0;
    thumbsEl.innerHTML = '';
  }

  function destroyViewer() {
    if (viewer && typeof viewer.destroy === 'function') {
      try { viewer.destroy(); } catch (e) { /* abaikan */ }
    }
    viewer = null;
    viewerEl.innerHTML = '';
  }

  function renderThumbnails() {
    thumbsEl.innerHTML = '';
    scenes.forEach(function (scene, index) {
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'group relative shrink-0 overflow-hidden rounded-xl border-2 transition ' +
        (index === activeIndex ? 'border-emerald-400 ring-2 ring-emerald-400/30' : 'border-white/10 hover:border-white/30');
      btn.setAttribute('data-scene-index', String(index));
      btn.setAttribute('aria-label', scene.area || scene.title || 'Scene');

      var img = document.createElement('img');
      img.src = scene.image_path;
      img.alt = scene.area || 'Area tur';
      img.className = 'h-16 w-28 object-cover sm:h-20 sm:w-32';
      img.loading = 'lazy';

      var label = document.createElement('span');
      label.className = 'absolute inset-x-0 bottom-0 bg-gradient-to-t from-slate-950/90 to-transparent px-2 py-1.5 text-left text-[10px] font-bold text-white';
      label.textContent = scene.area || scene.title || 'Scene';

      btn.appendChild(img);
      btn.appendChild(label);
      btn.addEventListener('click', function () {
        if (index === activeIndex) return;
        activeIndex = index;
        renderThumbnails();
        loadScene(index);
      });
      thumbsEl.appendChild(btn);
    });
  }

  function loadScene(index) {
    var scene = scenes[index];
    if (!scene) return;
    setEmpty(false);
    destroyViewer();

    if (titleEl) {
      var label = scene.title || scene.area || 'Tur Virtual';
      titleEl.textContent = currentRoomType ? label + ' — ' + currentRoomType : label;
    }

    if (typeof pannellum === 'undefined' || !pannellum.viewer) {
      setEmpty(true);
      if (titleEl) titleEl.textContent = 'Viewer tidak tersedia';
      return;
    }

    // Inisialisasi Pannellum equirectangular 360
    viewer = pannellum.viewer(viewerEl, {
      type: 'equirectangular',
      panorama: scene.image_path,
      autoLoad: true,
      compass: false,
      showFullscreenCtrl: true,
      showZoomCtrl: true,
      mouseZoom: true,
      draggable: true,
      hfov: 110,
      minHfov: 50,
      maxHfov: 120,
      backgroundColor: [15, 23, 42],
      strings: {
        loadButtonLabel: 'Klik untuk\nMemuat\nPanorama',
        loadingLabel: 'Memuat...',
        bylineLabel: '',
        noPanoramaError: 'Panorama tidak ditemukan.',
        fileAccessError: 'File panorama tidak dapat diakses.',
        malformedURLError: 'URL panorama tidak valid.',
        iOS8WebGLError: 'Browser Anda tidak mendukung WebGL untuk panorama.',
        genericWebGLError: 'Browser Anda tidak mendukung WebGL untuk panorama.',
        textureSizeError: 'Gambar panorama terlalu besar untuk perangkat ini.'
      }
    });
  }

  async function openTour(roomType) {
    currentRoomType = roomType || '';
    openModal();
    setLoading(true);
    setEmpty(false);
    destroyViewer();
    thumbsEl.innerHTML = '';
    if (titleEl) titleEl.textContent = currentRoomType ? 'Tur 360° — ' + currentRoomType : 'Tur Virtual 360°';

    try {
      var url = '/api/public/tours?room_type=' + encodeURIComponent(currentRoomType);
      var res = await fetch(url, { headers: { Accept: 'application/json' }, cache: 'no-store' });
      if (!res.ok) throw new Error('HTTP ' + res.status);
      var json = await res.json();
      scenes = (json && json.scenes) ? json.scenes : [];
      activeIndex = 0;

      if (!scenes.length) {
        setEmpty(true);
        return;
      }

      renderThumbnails();
      loadScene(0);
    } catch (error) {
      setEmpty(true);
      if (titleEl) titleEl.textContent = 'Gagal memuat tur';
    } finally {
      setLoading(false);
    }
  }

  document.querySelectorAll('[data-tour-trigger]').forEach(function (btn) {
    btn.addEventListener('click', function () {
      openTour(btn.getAttribute('data-room-type') || '');
    });
  });

  modal.querySelectorAll('[data-tour-close]').forEach(function (el) {
    el.addEventListener('click', closeModal);
  });

  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && !modal.classList.contains('hidden')) closeModal();
  });
})();
