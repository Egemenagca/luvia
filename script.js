// ============================================
// 🍫 ÇIKOLATA KIRILMA SESİ — Web Audio API
// ============================================

let audioCtx = null;

function getAudioContext() {
    if (!audioCtx) {
        audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    }
    return audioCtx;
}

function playChocolateCrack() {
    const ctx = getAudioContext();
    if (ctx.state === 'suspended') ctx.resume();
    const now = ctx.currentTime;
    const sr  = ctx.sampleRate;

    // ── Distortion (crunch texture) ───────────────────────────────────────
    function makeDistCurve(amount) {
        const n = 256, curve = new Float32Array(n);
        for (let i = 0; i < n; i++) {
            const x = (i * 2) / n - 1;
            curve[i] = ((Math.PI + amount) * x) / (Math.PI + amount * Math.abs(x));
        }
        return curve;
    }

    // ══════════════════════════════════════════════════════════════════════
    // LAYER 1 — KITIRTILI GRANÜLER GÜRÜLTÜ
    // Teknik: Rassal mikro-vuruş treni × hızlı decay = kıtırtı dokusu
    // ══════════════════════════════════════════════════════════════════════
    const crunchDur = 0.22;                        // 220ms toplam kıtırtı
    const crunchLen = Math.floor(sr * crunchDur);
    const crunchBuf = ctx.createBuffer(1, crunchLen, sr);
    const crunchD   = crunchBuf.getChannelData(0);

    // Genel zarf: hızlı çıkış, yavaş sönüm (bisküvi ısırma şekli)
    const attackSamples = Math.floor(sr * 0.004); // 4ms attack
    let   energy = 0;
    // Saniyede kaç tetik → ne kadar kıtır kıtır
    const trigsPerSec  = 260;                      // ↑ artırınca daha çok kıtırtı
    const trigProb     = trigsPerSec / sr;
    const energyDecay  = Math.exp(-1 / (sr * 0.0025)); // her mikro-vuruş 2.5ms'de söner

    for (let i = 0; i < crunchLen; i++) {
        const t = i / crunchLen;

        // Genel envelope: hızlı çıkış → üstel sönüm
        let env;
        if (i < attackSamples) {
            env = i / attackSamples;             // 0→1 (4ms)
        } else {
            env = Math.exp(-(t - 0.004 / crunchDur) * 7.5);
        }

        // Rassal tetik → anlık enerji ekle
        if (Math.random() < trigProb) {
            energy += 0.6 + Math.random() * 0.8; // her vuruş farklı şiddet
        }
        energy *= energyDecay;

        // Gürültü: r^3 → sivri uçlar → daha "kıtır"
        const r = Math.random() * 2 - 1;
        const peaky = r < 0 ? -Math.pow(-r, 1.5) : Math.pow(r, 1.5);
        crunchD[i] = peaky * energy * env * 3.5;
    }

    const crunchSrc = ctx.createBufferSource();
    crunchSrc.buffer = crunchBuf;

    // ── EQ zinciri: çırışma frekanslarını vurgula ─────────────────────────
    // 1) Düşük sisi temizle
    const hp1 = ctx.createBiquadFilter();
    hp1.type = 'highpass'; hp1.frequency.value = 800; hp1.Q.value = 0.6;

    // 2) 3–4 kHz "kıtır" presence
    const pres = ctx.createBiquadFilter();
    pres.type = 'peaking'; pres.frequency.value = 3500;
    pres.gain.value = 16; pres.Q.value = 1.0;

    // 3) 7 kHz "hava / çıtlak"
    const air = ctx.createBiquadFilter();
    air.type = 'peaking'; air.frequency.value = 7000;
    air.gain.value = 10; air.Q.value = 1.4;

    // 4) Distortion → kıtırtı dokusunu perçinle
    const ws = ctx.createWaveShaper();
    ws.curve = makeDistCurve(180);
    ws.oversample = '4x';

    const crunchGain = ctx.createGain();
    crunchGain.gain.setValueAtTime(1.8, now);

    // ══════════════════════════════════════════════════════════════════════
    // LAYER 2 — İLK ÇARPMA CRACK (sert giriş transient)
    // ══════════════════════════════════════════════════════════════════════
    const snapLen = Math.floor(sr * 0.018);
    const snapBuf = ctx.createBuffer(1, snapLen, sr);
    const snapD   = snapBuf.getChannelData(0);
    for (let i = 0; i < snapLen; i++) {
        const t = i / snapLen;
        snapD[i] = (Math.random() * 2 - 1) * Math.exp(-t * 60);
    }
    const snapSrc  = ctx.createBufferSource();
    snapSrc.buffer = snapBuf;

    const snapHP = ctx.createBiquadFilter();
    snapHP.type = 'highpass'; snapHP.frequency.value = 2000;

    const snapWs = ctx.createWaveShaper();
    snapWs.curve = makeDistCurve(500);  // sert distortion → çatlak netliği
    snapWs.oversample = '4x';

    const snapGain = ctx.createGain();
    snapGain.gain.setValueAtTime(0, now);
    snapGain.gain.linearRampToValueAtTime(4.5, now + 0.001);
    snapGain.gain.exponentialRampToValueAtTime(0.001, now + 0.018);

    // ══════════════════════════════════════════════════════════════════════
    // LAYER 3 — BODY THUMP (derinlik / ağırlık hissi)
    // ══════════════════════════════════════════════════════════════════════
    const bodyLen = Math.floor(sr * 0.035);
    const bodyBuf = ctx.createBuffer(1, bodyLen, sr);
    const bodyD   = bodyBuf.getChannelData(0);
    for (let i = 0; i < bodyLen; i++) {
        const t    = i / sr;
        const freq = 180 * Math.exp(-t * 30);       // pitch sweep down
        bodyD[i]   = Math.sin(2 * Math.PI * freq * t) * Math.exp(-t * 90);
    }
    const bodySrc  = ctx.createBufferSource();
    bodySrc.buffer = bodyBuf;
    const bodyGain = ctx.createGain();
    bodyGain.gain.setValueAtTime(0.9, now);

    // ── Master limiter ────────────────────────────────────────────────────
    const lim = ctx.createDynamicsCompressor();
    lim.threshold.value = -3;
    lim.knee.value      = 0;
    lim.ratio.value     = 20;
    lim.attack.value    = 0.0003;
    lim.release.value   = 0.06;

    // ── Routing ───────────────────────────────────────────────────────────
    crunchSrc.connect(hp1);
    hp1.connect(pres); pres.connect(air); air.connect(ws);
    ws.connect(crunchGain); crunchGain.connect(lim);

    snapSrc.connect(snapHP); snapHP.connect(snapWs);
    snapWs.connect(snapGain); snapGain.connect(lim);

    bodySrc.connect(bodyGain); bodyGain.connect(lim);
    lim.connect(ctx.destination);

    // ── Fire ──────────────────────────────────────────────────────────────
    crunchSrc.start(now);
    snapSrc.start(now);
    bodySrc.start(now);
}

// 🎯 Tıklama efekti: çatlak halkası + çikolata parçacıkları
function spawnCrackEffect(x, y) {
    // Ripple halkası
    const ripple = document.createElement('div');
    ripple.className = 'choc-ripple';
    ripple.style.cssText = `left:${x}px; top:${y}px;`;
    document.body.appendChild(ripple);
    ripple.addEventListener('animationend', () => ripple.remove());

    // Parçacıklar
    const colors = ['#5C2D0E','#8B4513','#D2691E','#FFD700','#C0392B'];
    const count = 6;
    for (let i = 0; i < count; i++) {
        const p = document.createElement('div');
        p.className = 'choc-particle';
        const angle = (360 / count) * i + Math.random() * 30;
        const dist  = 40 + Math.random() * 50;
        const rad   = angle * Math.PI / 180;
        const tx    = Math.cos(rad) * dist;
        const ty    = Math.sin(rad) * dist;
        const size  = 6 + Math.random() * 8;
        p.style.cssText = `
            left:${x}px; top:${y}px;
            width:${size}px; height:${size * 0.6}px;
            background:${colors[Math.floor(Math.random() * colors.length)]};
            --tx:${tx}px; --ty:${ty}px;
            transform: rotate(${angle}deg);
        `;
        document.body.appendChild(p);
        p.addEventListener('animationend', () => p.remove());
    }
}

document.addEventListener('click', (e) => {
    playChocolateCrack();
    spawnCrackEffect(e.clientX, e.clientY);
});

document.addEventListener('DOMContentLoaded', () => {
    // Smooth scrolling for anchor links
    document.querySelectorAll('a[href^="#"]').forEach(anchor => {
        anchor.addEventListener('click', function (e) {
            e.preventDefault();
            const target = document.querySelector(this.getAttribute('href'));
            if (target) {
                target.scrollIntoView({
                    behavior: 'smooth'
                });
            }
        });
    });

    // Add some intersection observer animations
    const observerOptions = {
        threshold: 0.1,
        rootMargin: "0px 0px -50px 0px"
    };

    const observer = new IntersectionObserver((entries) => {
        entries.forEach(entry => {
            if (entry.isIntersecting) {
                entry.target.style.opacity = "1";
                entry.target.style.transform = "translateY(0)";
            }
        });
    }, observerOptions);

    // Apply fade-in animation to product cards
    document.querySelectorAll('.product-card').forEach((card, index) => {
        card.style.opacity = "0";
        card.style.transform = "translateY(50px)";
        card.style.transition = `all 0.6s cubic-bezier(0.175, 0.885, 0.32, 1.275) ${index * 0.1}s`;
        observer.observe(card);
    });

    // Apply fade-in animation to value items
    document.querySelectorAll('.value-item').forEach((item, index) => {
        item.style.opacity = "0";
        item.style.transform = "translateY(30px)";
        item.style.transition = `all 0.5s ease ${index * 0.15}s`;
        observer.observe(item);
    });
    
    // Parallax effect on hero section
    window.addEventListener('scroll', () => {
        const scrolled = window.scrollY;
        const splashImg = document.querySelector('.splash-img');
        if (splashImg) {
            splashImg.style.transform = `translateY(${scrolled * 0.3}px)`;
        }
    });

    // ============================================
    // THEME SWITCHER
    // ============================================
    const themes = {
        cherry: {
            primary:       '#E30613',
            primaryDark:   '#b80510',
            primaryShadow: 'rgba(227, 6, 19, 0.45)',
            accent:        '#FFD027',
            accentShadow:  'rgba(255, 208, 39, 0.4)',
            accentHover:   'rgba(255, 208, 39, 0.6)',
            subtitle:      '#00B7FF',
        },
        ocean: {
            primary:       '#0057FF',
            primaryDark:   '#003fbb',
            primaryShadow: 'rgba(0, 87, 255, 0.45)',
            accent:        '#FFD027',
            accentShadow:  'rgba(255, 208, 39, 0.4)',
            accentHover:   'rgba(255, 208, 39, 0.6)',
            subtitle:      '#00E5FF',
        },
        forest: {
            primary:       '#16a34a',
            primaryDark:   '#0f7a37',
            primaryShadow: 'rgba(22, 163, 74, 0.45)',
            accent:        '#FDE047',
            accentShadow:  'rgba(253, 224, 71, 0.4)',
            accentHover:   'rgba(253, 224, 71, 0.6)',
            subtitle:      '#86efac',
        },
        sunset: {
            primary:       '#FF6B00',
            primaryDark:   '#cc5500',
            primaryShadow: 'rgba(255, 107, 0, 0.45)',
            accent:        '#FFD027',
            accentShadow:  'rgba(255, 208, 39, 0.4)',
            accentHover:   'rgba(255, 208, 39, 0.6)',
            subtitle:      '#FF3366',
        },
        violet: {
            primary:       '#7C3AED',
            primaryDark:   '#5b21b6',
            primaryShadow: 'rgba(124, 58, 237, 0.45)',
            accent:        '#F0ABFC',
            accentShadow:  'rgba(240, 171, 252, 0.4)',
            accentHover:   'rgba(240, 171, 252, 0.6)',
            subtitle:      '#C4B5FD',
        },
        rose: {
            primary:       '#e91e8c',
            primaryDark:   '#b8166e',
            primaryShadow: 'rgba(233, 30, 140, 0.45)',
            accent:        '#FFD027',
            accentShadow:  'rgba(255, 208, 39, 0.4)',
            accentHover:   'rgba(255, 208, 39, 0.6)',
            subtitle:      '#ff6eb4',
        },
    };

    const root = document.documentElement;

    function applyTheme(themeName) {
        const t = themes[themeName];
        if (!t) return;

        root.style.setProperty('--theme-primary',       t.primary);
        root.style.setProperty('--theme-primary-dark',  t.primaryDark);
        root.style.setProperty('--theme-primary-shadow',t.primaryShadow);
        root.style.setProperty('--theme-accent',        t.accent);
        root.style.setProperty('--theme-accent-shadow', t.accentShadow);
        root.style.setProperty('--theme-accent-hover',  t.accentHover);
        root.style.setProperty('--theme-subtitle',      t.subtitle);

        // Update active state on buttons
        document.querySelectorAll('.theme-option').forEach(btn => {
            btn.classList.toggle('active', btn.dataset.theme === themeName);
        });

        // Persist choice
        localStorage.setItem('luvia-theme', themeName);
    }

    // Panel open/close
    const themePanel    = document.getElementById('themePanel');
    const themeToggleTab = document.getElementById('themeToggleTab');
    const themeClose    = document.getElementById('themeClose');

    themeToggleTab.addEventListener('click', () => {
        themePanel.classList.toggle('open');
    });

    themeClose.addEventListener('click', () => {
        themePanel.classList.remove('open');
    });

    // Theme option clicks
    document.querySelectorAll('.theme-option').forEach(btn => {
        btn.addEventListener('click', () => {
            applyTheme(btn.dataset.theme);
        });
    });

    // Restore saved theme
    const saved = localStorage.getItem('luvia-theme') || 'cherry';
    applyTheme(saved);
});
