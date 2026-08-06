/**
 * High-Performance Premium Canvas Motion Graphics + Image Backgrounds
 * Handles 4 distinct vibes: Lofi (Ghibli Dust), Synth (Cyber Grid), Drone (Starfield), Rain (Ghibli Rain)
 */
(function() {
    let canvas, ctx;
    let particles = [];
    let currentVibe = 'lofi';
    let animationFrame;
    let width, height;

    // Preload Images
    const images = {
        lofi: new Image(),
        synth: new Image(),
        rain: new Image()
    };
    images.lofi.src = 'lofi_bg.jpg';
    images.synth.src = 'synth_bg.jpg';
    images.rain.src = 'ghibli_rain.jpg';

    function init() {
        canvas = document.getElementById('zenith-canvas');
        if (!canvas) return;
        ctx = canvas.getContext('2d', { alpha: false }); // Optimize
        resize();
        window.addEventListener('resize', resize);
        
        // Expose to global APP
        window.APP = window.APP || {};
        window.APP.setVibe = setVibe;
        
        startAnimation();
    }

    function resize() {
        width = window.innerWidth;
        height = window.innerHeight;
        canvas.width = width;
        canvas.height = height;
        initParticles();
    }

    function setVibe(vibeId) {
        if (currentVibe !== vibeId) {
            currentVibe = vibeId;
            initParticles();
        }
    }

    function initParticles() {
        particles = [];
        if (currentVibe === 'lofi') {
            // Ghibli Dust / Embers
            for (let i = 0; i < 150; i++) {
                particles.push({
                    x: Math.random() * width,
                    y: Math.random() * height,
                    r: Math.random() * 2 + 0.5,
                    vx: (Math.random() - 0.5) * 0.5,
                    vy: -Math.random() * 0.5 - 0.2,
                    alpha: Math.random() * 0.5 + 0.1,
                    pulse: Math.random() * 0.02
                });
            }
        } else if (currentVibe === 'drone') {
            // Parallax Starfield
            for (let i = 0; i < 300; i++) {
                particles.push({
                    x: Math.random() * width,
                    y: Math.random() * height,
                    r: Math.random() * 1.5,
                    speed: Math.random() * 0.5 + 0.1,
                    alpha: Math.random()
                });
            }
        } else if (currentVibe === 'rain') {
            // Ghibli Rain & Splashes
            for (let i = 0; i < 400; i++) {
                particles.push({
                    x: Math.random() * width,
                    y: Math.random() * height,
                    len: Math.random() * 20 + 10,
                    vx: -2 + Math.random() * 1, // Angled rain
                    vy: Math.random() * 15 + 15,
                    alpha: Math.random() * 0.4 + 0.1
                });
            }
        } else if (currentVibe === 'synth') {
            // Cyber Grid Floaters
            for (let i = 0; i < 50; i++) {
                particles.push({
                    x: Math.random() * width,
                    y: Math.random() * height,
                    speed: Math.random() * 2 + 1,
                    size: Math.random() * 2 + 1
                });
            }
        }
    }

    let gridOffset = 0;

    // Helper to draw background image cover-style
    function drawBgImage(img) {
        if (!img.complete || img.naturalWidth === 0) return;
        const scale = Math.max(width / img.width, height / img.height);
        const x = (width / 2) - (img.width / 2) * scale;
        const y = (height / 2) - (img.height / 2) * scale;
        ctx.drawImage(img, x, y, img.width * scale, img.height * scale);
        
        // Add a slight dark overlay to ensure timer text remains highly readable
        ctx.fillStyle = "rgba(0, 0, 0, 0.4)";
        ctx.fillRect(0, 0, width, height);
    }

    function render() {
        if (!ctx) return;

        // Clear & Draw Backgrounds
        if (currentVibe === 'lofi') {
            if (images.lofi.complete) drawBgImage(images.lofi);
            else {
                ctx.fillStyle = "#1c1427";
                ctx.fillRect(0, 0, width, height);
            }

            // Draw Dust/Embers
            particles.forEach(p => {
                p.x += p.vx;
                p.y += p.vy;
                p.alpha += p.pulse;
                if (p.alpha > 0.8 || p.alpha < 0.1) p.pulse *= -1;

                if (p.y < -10) p.y = height + 10;
                if (p.x < -10) p.x = width + 10;
                if (p.x > width + 10) p.x = -10;

                ctx.beginPath();
                ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
                ctx.fillStyle = `rgba(255, 180, 100, ${p.alpha})`;
                ctx.fill();
            });

        } else if (currentVibe === 'synth') {
            if (images.synth.complete) drawBgImage(images.synth);
            else {
                ctx.fillStyle = "#0b0024";
                ctx.fillRect(0, 0, width, height);
            }

            // Glowing Horizon
            let horizonY = height * 0.4;
            ctx.shadowBlur = 40;
            ctx.shadowColor = "#ff007f";
            ctx.fillStyle = "#ff007f";
            ctx.fillRect(0, horizonY - 2, width, 4);
            ctx.shadowBlur = 0;

            // 3D Moving Perspective Grid
            ctx.strokeStyle = "rgba(0, 255, 255, 0.3)";
            ctx.lineWidth = 1;
            
            let vanishingPointX = width / 2;
            let spacing = 80;
            for (let i = -20; i < 20; i++) {
                ctx.beginPath();
                let startX = vanishingPointX + (i * spacing * 0.2);
                let endX = vanishingPointX + (i * spacing * 3);
                ctx.moveTo(startX, horizonY);
                ctx.lineTo(endX, height);
                ctx.stroke();
            }

            gridOffset += 1.5;
            if (gridOffset > 40) gridOffset = 0;
            
            for (let i = 0; i < 25; i++) {
                let y = horizonY + Math.pow(i, 1.8) + gridOffset * (i * 0.1);
                if (y > height) continue;
                
                let opacity = Math.min(1, (y - horizonY) / 100);
                ctx.strokeStyle = `rgba(0, 255, 255, ${opacity * 0.5})`;
                ctx.beginPath();
                ctx.moveTo(0, y);
                ctx.lineTo(width, y);
                ctx.stroke();
            }

            // Floaters
            ctx.fillStyle = "rgba(0, 255, 255, 0.4)";
            particles.forEach(p => {
                p.y -= p.speed;
                if (p.y < 0) {
                    p.y = height;
                    p.x = Math.random() * width;
                }
                ctx.fillRect(p.x, p.y, p.size, p.size * 3);
            });

        } else if (currentVibe === 'drone') {
            // Space Parallax & Nebula
            let grad = ctx.createRadialGradient(width/2, height/2, 0, width/2, height/2, width);
            grad.addColorStop(0, "#10101e");
            grad.addColorStop(1, "#020205");
            ctx.fillStyle = grad;
            ctx.fillRect(0, 0, width, height);

            particles.forEach(p => {
                p.y -= p.speed;
                if (p.y < 0) {
                    p.y = height;
                    p.x = Math.random() * width;
                }
                ctx.beginPath();
                ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
                ctx.fillStyle = `rgba(255, 255, 255, ${p.alpha})`;
                ctx.fill();
            });

        } else if (currentVibe === 'rain') {
            if (images.rain.complete) drawBgImage(images.rain);
            else {
                ctx.fillStyle = "#0f172a";
                ctx.fillRect(0, 0, width, height);
            }

            ctx.strokeStyle = "rgba(180, 200, 230, 0.4)";
            ctx.lineCap = "round";
            
            particles.forEach(p => {
                ctx.lineWidth = p.len / 10;
                ctx.beginPath();
                ctx.moveTo(p.x, p.y);
                ctx.lineTo(p.x + p.vx, p.y + p.vy);
                ctx.stroke();

                p.x += p.vx;
                p.y += p.vy;

                if (p.y > height) {
                    ctx.beginPath();
                    ctx.ellipse(p.x, height, p.len/4, p.len/8, 0, 0, Math.PI*2);
                    ctx.strokeStyle = "rgba(180, 200, 230, 0.2)";
                    ctx.stroke();

                    p.y = -Math.random() * 100;
                    p.x = Math.random() * width;
                }
            });
        } else {
            // Fallback
            ctx.fillStyle = "#0a0a0a";
            ctx.fillRect(0, 0, width, height);
        }

        animationFrame = requestAnimationFrame(render);
    }

    function startAnimation() {
        if (animationFrame) cancelAnimationFrame(animationFrame);
        render();
    }

    // Wait for DOM
    document.addEventListener("DOMContentLoaded", init);
})();
