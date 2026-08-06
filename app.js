(function () {
    "use strict";

    /* ===== CONSTANTS ===== */
    const STORAGE_KEY = "fullModeOnState";
    const PLAYLISTS = {
        "Selenium with Java": "https://www.youtube.com/watch?v=8a8wjKKZhSI&list=PLUDwpEzHYYLtQzEEEldbjPAR-gnStv4sR&index=58",
        "Selenium with Cucumber": "https://www.youtube.com/watch?v=aFlAXLSHbCg&list=PLUDwpEzHYYLuOleK8iPl6kc2UbXGvllBY",
        "API Testing with Postman": "https://www.youtube.com/watch?v=vCJVFnepECc&list=PLUDwpEzHYYLs3DYFqm79fIj2QOzPke_fW",
        "API Testing with REST Assured": "https://www.youtube.com/playlist?list=PLUDwpEzHYYLvLZX_QEGTNolPvNADXid0I"
    };
    const COURSE_ORDER = [
        "Selenium with Java",
        "Selenium with Cucumber",
        "API Testing with Postman",
        "API Testing with REST Assured"
    ];
    const MOTIVATIONAL = [
        "You're on fire! Keep it up!",
        "Discipline beats motivation. You're proving it!",
        "Every session brings you closer to the offer letter!",
        "Your future self will thank you for this grind!",
        "Consistency is the key. You've got it!",
        "Legends aren't born, they're built â€” session by session.",
        "Job switch mode: ACTIVATED.",
        "Don't stop when you're tired, stop when you're done!",
    ];

    /* ===== GLOBAL STATE ===== */
    let SESSIONS = [];  // flat ordered queue
    let state = {
        startDate: null,            // "YYYY-MM-DD"
        inProgressId: null,         // global_index | null
        completed: [],              // [{ id, date }]
        snapshot: { date: null, ids: [] },
        offDays: [],                // ["YYYY-MM-DD", ...]
        notes: {}                   // { [id]: { text, w, c, g } }
    };

    /* ===== HELPERS ===== */
    function todayStr() {
        const d = new Date();
        return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
    }
    function dateToStr(d) {
        return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
    }
    function localDate(s) {
        // Parse "YYYY-MM-DD" as local, not UTC
        const [y, m, d] = s.split("-").map(Number);
        return new Date(y, m - 1, d);
    }
    function dayName(s) {
        return localDate(s).toLocaleDateString("en-US", { weekday: "long" });
    }
    function niceDate(s) {
        return localDate(s).toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" });
    }
    function capacity(dateStr, isStartDay) {
        if (isStartDay) return 2;
        const dow = localDate(dateStr).getDay(); // 0=Sun 6=Sat
        return dow === 6 ? 3 : 2;
    }
    function tsToSec(ts) {
        const p = ts.replace("@", "").trim().split(":").map(Number);
        if (p.length === 3) return p[0] * 3600 + p[1] * 60 + p[2];
        if (p.length === 2) return p[0] * 60 + p[1];
        return 0;
    }
    function randomMotivation() {
        return MOTIVATIONAL[Math.floor(Math.random() * MOTIVATIONAL.length)];
    }

    /* ===== STORAGE ===== */
    function load() {
        try {
            const raw = localStorage.getItem(STORAGE_KEY);
            if (raw) {
                state = { ...state, ...JSON.parse(raw) };
            }
            if (window.RECOVERY_DATA) {
                // Force merge custom courses and API key for recovery
                if (!state.customCourses) state.customCourses = {};
                for (const [key, val] of Object.entries(window.RECOVERY_DATA.customCourses || {})) {
                    state.customCourses[key] = val;
                }
                state.ytApiKey = window.RECOVERY_DATA.ytApiKey;
                save();
            }
            if (!state.recycleBin) state.recycleBin = {};
            if (!state.customCourses) state.customCourses = {};
            if (typeof state.xp === 'undefined') state.xp = 0;
            if (!state.defeatedBosses) state.defeatedBosses = [];
        } catch (e) { console.warn("State load error", e); }
    }
    function save() {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    }
    
    /* ===== XP & GAMIFICATION ===== */
    function calculateRank(xp) {
        return Math.floor(Math.sqrt(xp / 100)) + 1;
    }
    function xpForNextRank(rank) {
        return Math.pow(rank, 2) * 100;
    }
    function addXP(amount) {
        const oldRank = calculateRank(state.xp);
        state.xp += amount;
        const newRank = calculateRank(state.xp);
        save();
        if (newRank > oldRank) {
            playChime();
            startConfetti();
            setTimeout(() => alert(`Level Up! You are now Rank ${newRank}`), 500);
        }
        renderDashboard();
    }
    
    function checkBossFight(id) {
        const s = findSession(id);
        if (!s) return;
        const course = s.course;
        const courseSessions = SESSIONS.filter(x => x.course === course);
        const allDone = courseSessions.every(x => statusOf(x.global_index) === "completed");
        
        if (allDone && !state.defeatedBosses.includes(course)) {
            setTimeout(() => triggerBossFight(course), 2000);
        }
    }

    function triggerBossFight(course) {
        const modal = $("boss-fight-modal");
        const nameEl = $("boss-course-name");
        if (modal && nameEl) {
            nameEl.textContent = course;
            modal.style.opacity = '1';
            modal.style.pointerEvents = 'all';
            $("boss-card").style.transform = 'scale(1)';
            
            const btn = $("btn-defeat-boss");
            btn.onclick = () => {
                state.defeatedBosses.push(course);
                save();
                modal.style.opacity = '0';
                modal.style.pointerEvents = 'none';
                $("boss-card").style.transform = 'scale(0.9)';
                
                addXP(500);
                setTimeout(() => alert(`Boss Defeated! +500 XP granted. Legend rank approaches.`), 500);
            };
        }
    }

    /* ===== SESSION STATUS ===== */
    function statusOf(id) {
        if (state.completed.some(c => c.id === id)) return "completed";
        if (state.inProgressId === id) return "in-progress";
        return "not-started";
    }
    function markInProgress(id) {
        // Mutex: only 1 in progress ever
        state.inProgressId = id;
        // Remove from completed if somehow there
        state.completed = state.completed.filter(c => c.id !== id);
        save();
    }
    function markComplete(id) {
        if (state.inProgressId === id) state.inProgressId = null;
        if (!state.completed.some(c => c.id === id)) {
            state.completed.push({ id, date: todayStr() });
            playChime();
            startConfetti();
            addXP(50);
            checkBossFight(id);
        }
        save();
    }
    function markNotStarted(id) {
        if (state.inProgressId === id) state.inProgressId = null;
        state.completed = state.completed.filter(c => c.id !== id);
        save();
    }

    /* ===== THE ENGINE ===== */
    function buildSnapshot() {
        const today = todayStr();

        // If today is an off-day, empty snapshot
        if (state.offDays.includes(today)) {
            state.snapshot = { date: today, ids: [] };
            save();
            return;
        }

        const isStart = (today === state.startDate);
        const cap = capacity(today, isStart);

        // Collect next N not-started sessions (skip in-progress, skip completed)
        const planned = [];
        for (const s of SESSIONS) {
            if (planned.length >= cap) break;
            if (s.global_index === state.inProgressId) continue;
            if (state.completed.some(c => c.id === s.global_index)) continue;
            planned.push(s.global_index);
        }

        state.snapshot = { date: today, ids: planned };
        save();
    }

    function engine() {
        if (!state.startDate) {
            state.startDate = todayStr();
            save();
        }

        const today = todayStr();

        // Need new snapshot?
        if (state.snapshot.date !== today) {
            buildSnapshot();
        }

        renderAll();
    }

    /* ===== UI HELPERS ===== */
    function $(id) { 
        const el = document.getElementById(id); 
        if (!el) {
            console.warn('Missing element:', id); 
            // Return dummy to prevent fatal crashes
            return {
                addEventListener: () => {},
                classList: { add: () => {}, remove: () => {}, contains: () => false },
                setAttribute: () => {},
                getAttribute: () => null,
                style: {},
                textContent: '',
                innerHTML: '',
                value: ''
            };
        }
        return el; 
    }
    function hideEl(id) { const el = $(id); if (el) el.classList.add("modal-hidden"); }
    function showEl(id) { const el = $(id); if (el) el.classList.remove("modal-hidden"); }
    function findSession(id) { return SESSIONS.find(s => s.global_index === id); }

    function pillHTML(status) {
        if (status === "completed") return '<span class="pill pill-done">Done</span>';
        if (status === "in-progress") return '<span class="pill pill-ip">In Progress</span>';
        return '<span class="pill pill-ns">Not Started</span>';
    }

    function sessionItemHTML(s, clickable) {
        const st = statusOf(s.global_index);
        const onclick = clickable ? `onclick="window.APP.openDrawer(${s.global_index})"` : "";
        return `<div ${onclick} style="display:flex; align-items:center; gap:16px; padding:16px 0; border-bottom:1px solid var(--divider-soft); cursor:${clickable ? 'pointer' : 'default'}; opacity:${st === 'completed' ? 0.6 : 1}; transition: opacity 0.2s; text-align:left;">
            <img src="${s.thumbnail}" style="width:48px; height:48px; border-radius:8px; object-fit:cover;" alt="">
            <div style="flex:1;">
                <div style="font-size:17px; font-weight:600; color:var(--ink); line-height:1.2; margin-bottom:4px;">${s.title}</div>
                <div style="font-size:14px; color:var(--text-muted); display:flex; gap:12px; align-items:center;">
                    <span>${s.course}</span>
                    <span>#${s.session_num}</span>
                    <span>${Math.round(s.duration_minutes)} min</span>
                    ${st === 'completed' ? '<span style="color:var(--success);"><i class="fa-solid fa-check"></i></span>' : ''}
                </div>
            </div>
        </div>`;
    }

    /* ===== CELEBRATION CHIME & CONFETTI ===== */
    function playChime() {
        try {
            const audioCtx = new (window.AudioContext || window.webkitAudioContext)();
            const now = audioCtx.currentTime;
            const notes = [523.25, 659.25, 783.99, 1046.50]; // C5, E5, G5, C6 arpeggio
            notes.forEach((freq, index) => {
                const osc = audioCtx.createOscillator();
                const gainNode = audioCtx.createGain();
                
                osc.type = "sine";
                osc.frequency.value = freq;
                
                const startTime = now + index * 0.08;
                
                gainNode.gain.setValueAtTime(0, startTime);
                gainNode.gain.linearRampToValueAtTime(0.15, startTime + 0.02);
                gainNode.gain.exponentialRampToValueAtTime(0.0001, startTime + 0.3);
                
                osc.connect(gainNode);
                gainNode.connect(audioCtx.destination);
                
                osc.start(startTime);
                osc.stop(startTime + 0.4);
            });
        } catch (e) {
            console.warn("Audio Context failed", e);
        }
    }

    let confettiActive = false;
    let confettiParticles = [];
    function startConfetti() {
        const canvas = $("confetti-canvas");
        if (!canvas) return;
        const ctx = canvas.getContext("2d");
        canvas.width = window.innerWidth;
        canvas.height = window.innerHeight;
        
        confettiParticles = [];
        for (let i = 0; i < 120; i++) {
            confettiParticles.push({
                x: Math.random() * canvas.width,
                y: canvas.height + Math.random() * 50,
                vx: (Math.random() - 0.5) * 12,
                vy: -Math.random() * 18 - 12,
                r: Math.random() * 6 + 4,
                color: `hsl(${Math.random() * 360}, 90%, 60%)`
            });
        }
        
        if (!confettiActive) {
            confettiActive = true;
            requestAnimationFrame(updateConfetti);
        }
    }
    
    function updateConfetti() {
        const canvas = $("confetti-canvas");
        if (!canvas) return;
        const ctx = canvas.getContext("2d");
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        
        let alive = false;
        confettiParticles.forEach(p => {
            p.x += p.vx;
            p.y += p.vy;
            p.vy += 0.45; // gravity
            p.vx *= 0.985; // friction
            
            ctx.beginPath();
            ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
            ctx.fillStyle = p.color;
            ctx.fill();
            
            if (p.y < canvas.height + 20) {
                alive = true;
            }
        });
        
        if (alive) {
            requestAnimationFrame(updateConfetti);
        } else {
            confettiActive = false;
            ctx.clearRect(0, 0, canvas.width, canvas.height);
        }
    }

    /* ===== MODAL FUNCTIONS REMOVED â€” modals deleted from HTML ===== */

    /* ===== STREAK ===== */
    function calcStreak() {
        if (state.completed.length === 0) return 0;
        const dates = [...new Set(state.completed.map(c => c.date))].sort();
        const today = todayStr();
        let streak = 0;
        let check = new Date();

        // If nothing completed today, start checking from yesterday
        if (!dates.includes(today)) {
            check.setDate(check.getDate() - 1);
        }

        while (true) {
            const ds = dateToStr(check);
            if (dates.includes(ds)) {
                streak++;
                check.setDate(check.getDate() - 1);
            } else if (state.offDays.includes(ds)) {
                // Off days don't break streak
                check.setDate(check.getDate() - 1);
            } else {
                break;
            }
        }
        return streak;
    }

    /* ===== RENDER ALL ===== */
    function renderAll() {
        renderStreak();
        renderProgress();
        renderDashboard();
        renderCalendar();
        renderCourses();
        renderSettings();
        renderAnalytics();
    }

    function renderStreak() {
        const s = calcStreak();
        $("sidebar-streak-num").textContent = s;
        const f = $("sidebar-flame");
        if (s > 0) { f.classList.add("flame-on"); } else { f.classList.remove("flame-on"); }
    }

    function renderProgress() {
        const total = SESSIONS.length;
        const done = state.completed.length;
        const pct = total ? Math.round((done / total) * 100) : 0;
        $("global-pct").textContent = pct + "%";
        $("global-ring").setAttribute("stroke-dasharray", `${pct}, 100`);
    }

    function renderDashboard() {
        const today = todayStr();
        const done = state.completed.length;
        const left = SESSIONS.length - done;

        // Hours studied
        let hoursStudied = 0;
        state.completed.forEach(c => {
            const s = findSession(c.id);
            if (s) hoursStudied += s.duration_seconds;
        });
        hoursStudied = (hoursStudied / 3600).toFixed(1);

        // Est weeks
        const estWeeks = (left / 15).toFixed(1);

        $("stat-done").textContent = done;
        $("stat-left").textContent = left;
        $("stat-hours").textContent = hoursStudied;
        $("stat-weeks").textContent = estWeeks;

        // Hero greeting
        if (done === 0) {
            $("hero-greeting").textContent = "Your journey begins now!";
            $("hero-sub").textContent = "84 sessions stand between you and your new job. Let's crush them.";
        } else if (done < 20) {
            $("hero-greeting").textContent = "Great start! Keep building momentum.";
            $("hero-sub").textContent = `${done} sessions down. The foundation is being laid.`;
        } else if (done < 60) {
            $("hero-greeting").textContent = "You're in the zone!";
            $("hero-sub").textContent = `${done}/84 complete. Over halfway to mastery!`;
        } else if (done < 84) {
            $("hero-greeting").textContent = "The finish line is in sight!";
            $("hero-sub").textContent = `Only ${left} sessions left. You've got this!`;
        } else {
            $("hero-greeting").textContent = "ðŸŽ‰ You've completed everything!";
            $("hero-sub").textContent = "All 84 sessions done. Time to land that job!";
        }

        // XP Bar
        const rank = calculateRank(state.xp || 0);
        const nextXp = xpForNextRank(rank);
        const baseXp = rank === 1 ? 0 : xpForNextRank(rank - 1);
        const progress = Math.min(100, Math.max(0, ((state.xp || 0) - baseXp) / (nextXp - baseXp) * 100));
        
        const rankEl = $("dev-rank");
        const currEl = $("xp-current");
        const nextEl = $("xp-next");
        const fillEl = $("xp-fill");
        
        if (rankEl) rankEl.textContent = rank;
        if (currEl) currEl.textContent = state.xp || 0;
        if (nextEl) nextEl.textContent = nextXp;
        if (fillEl) fillEl.style.width = progress + "%";

        // Active session
        const activeBox = $("active-session-box");
        if (state.inProgressId) {
            const s = findSession(state.inProgressId);
            if (s) { 
                activeBox.innerHTML = `
                    <div style="margin-bottom: 32px;">
                        ${sessionItemHTML(s, true)}
                    </div>
                    <button id="btn-start-ambient" class="btn-primary" style="padding: 16px 32px; font-size: 18px; border-radius: 9999px; transition: transform 0.2s; box-shadow: 0 4px 14px rgba(0,0,0,0.1);"><i class="fa-solid fa-headphones"></i> Start Deep Work</button>
                `;
                setTimeout(() => {
                    const btnStartAmbient = $("btn-start-ambient");
                    if (btnStartAmbient) {
                        btnStartAmbient.addEventListener("click", () => window.APP.startAmbientFlow(s.title));
                    }
                }, 0);
            }
        } else {
            activeBox.innerHTML = `<p class="text-muted" style="padding:12px 0; font-size:18px;">No session in progress. Pick one from today's mission below!</p>
            <button id="btn-start-ambient" class="btn-primary" style="padding: 14px 28px; font-size: 16px; border-radius: 9999px; margin-top: 16px; opacity: 0.8;"><i class="fa-solid fa-headphones"></i> Quick Focus Session</button>`;
            setTimeout(() => {
                const btnStartAmbient = $("btn-start-ambient");
                if (btnStartAmbient) {
                    btnStartAmbient.addEventListener("click", () => window.APP.startAmbientFlow("Deep Work"));
                }
            }, 0);
        }

        // Today's mission
        $("dash-today-label").textContent = niceDate(today) + " â€” " + dayName(today);
        const todayList = $("dash-today-list");
        todayList.innerHTML = "";

        if (state.offDays.includes(today)) {
            todayList.innerHTML = '<p class="text-muted" style="padding:12px 0;">Off day. Recharge!</p>';
            $("overtime-box").style.display = "none";
        } else {
            let ids = [...state.snapshot.ids];
            if (state.inProgressId && !ids.includes(state.inProgressId)) {
                ids.unshift(state.inProgressId);
            }
            if (ids.length === 0) {
                todayList.innerHTML = '<p class="text-muted" style="padding:12px 0;">No sessions planned. Hit Load Next to start!</p>';
                $("overtime-box").style.display = "block";
            } else {
                ids.forEach(id => {
                    const s = findSession(id);
                    if (s) todayList.innerHTML += sessionItemHTML(s, true);
                });
                // Show overtime if ALL today's sessions are completed
                const allDone = ids.every(id => statusOf(id) === "completed");
                $("overtime-box").style.display = allDone ? "block" : "none";
            }
        }

        // Course progress
        const cpBox = $("course-progress-box");
        cpBox.innerHTML = "";
        const uniqueCourses = [...new Set(SESSIONS.map(s => s.course))];
        uniqueCourses.forEach(course => {
            const total = SESSIONS.filter(s => s.course === course).length;
            const comp = state.completed.filter(c => {
                const s = findSession(c.id);
                return s && s.course === course;
            }).length;
            const pct = total ? Math.round((comp / total) * 100) : 0;
            const pl = PLAYLISTS[course] || "#";

            cpBox.innerHTML += `<div style="padding:16px 0; border-bottom:1px solid var(--divider-soft);">
                <div style="display:flex; justify-content:space-between; align-items:baseline; margin-bottom:8px;">
                    <span style="font-size:17px; font-weight:600; color:var(--ink);">${course}</span>
                    <span style="font-size:14px; color:var(--text-muted);">${comp}/${total} (${pct}%)</span>
                </div>
                <div style="display:flex; align-items:center; gap:16px;">
                    <div style="flex:1; background:var(--surface-pearl); border-radius:999px; height:6px; overflow:hidden;">
                        <div style="width:${pct}%; background:var(--primary); height:100%; border-radius:999px;"></div>
                    </div>
                    <a href="${pl}" target="_blank" style="font-size:14px; color:var(--primary); text-decoration:none;"><i class="fa-solid fa-list"></i></a>
                </div>
            </div>`;
        });

        // Projected Timeline
        const timelineBox = $("timeline-estimations-box");
        if (timelineBox) {
            const est = calculateEstimations();
            timelineBox.innerHTML = "";
            
            // Per course estimations
            for (const [course, dateStr] of Object.entries(est.courses)) {
                timelineBox.innerHTML += `<div style="display:flex; justify-content:space-between; align-items:baseline; padding:16px 0; border-bottom:1px solid var(--divider-soft);">
                    <span style="font-size:17px; font-weight:600; color:var(--ink);">${course}</span>
                    <span style="font-size:14px; color:var(--text-muted);">${niceDate(dateStr)}</span>
                </div>`;
            }
            
            // Total estimation
            timelineBox.innerHTML += `<div style="display:flex; justify-content:space-between; align-items:baseline; padding:24px 0 0 0;">
                <span style="font-size:17px; font-weight:700; color:var(--ink);">Target Completion</span>
                <span style="font-size:17px; font-weight:700; color:var(--primary);">${niceDate(est.total)}</span>
            </div>`;
        }
    }

    function calculateEstimations() {
        const incomplete = [];
        SESSIONS.forEach(s => {
            if (statusOf(s.global_index) !== "completed") incomplete.push(s);
        });

        const estByCourse = {};
        if (incomplete.length === 0) {
            return { courses: estByCourse, total: todayStr() };
        }

        const leftPerCourse = {};
        incomplete.forEach(s => {
            leftPerCourse[s.course] = (leftPerCourse[s.course] || 0) + 1;
        });

        const simDate = localDate(todayStr());
        const completedToday = state.completed.filter(c => c.date === todayStr()).length;
        
        let simIndex = 0;
        let iterationGuard = 0;
        let isStartDaySim = (todayStr() === state.startDate);
        let totalDate = null;

        while (simIndex < incomplete.length && iterationGuard < 1000) {
            iterationGuard++;
            const ds = dateToStr(simDate);

            if (state.offDays.includes(ds)) {
                simDate.setDate(simDate.getDate() + 1);
                isStartDaySim = false;
                continue;
            }

            let cap = capacity(ds, isStartDaySim);
            if (ds === todayStr()) {
                cap = Math.max(0, cap - completedToday);
            }

            for (let i = 0; i < cap && simIndex < incomplete.length; i++) {
                const s = incomplete[simIndex];
                leftPerCourse[s.course]--;
                if (leftPerCourse[s.course] === 0) {
                    estByCourse[s.course] = ds;
                }
                simIndex++;
            }
            
            if (simIndex >= incomplete.length) {
                totalDate = ds;
                break;
            }

            simDate.setDate(simDate.getDate() + 1);
            isStartDaySim = false;
        }

        return { courses: estByCourse, total: totalDate || todayStr() };
    }

    /* ===== CALENDAR ===== */
    function renderCalendar() {
        const grid = $("calendar-grid");
        grid.innerHTML = "";
        const today = todayStr();

        // Build history by date
        const histByDate = {};
        state.completed.forEach(c => {
            if (!histByDate[c.date]) histByDate[c.date] = [];
            histByDate[c.date].push(c.id);
        });

        const days = []; // { dateStr, type, sessionIds, isOff }

        // Past days (startDate to yesterday)
        let cur = localDate(state.startDate);
        const todayDate = localDate(today);

        while (cur < todayDate) {
            const ds = dateToStr(cur);
            const isOff = state.offDays.includes(ds);
            days.push({ dateStr: ds, type: "past", sessionIds: histByDate[ds] || [], isOff });
            cur.setDate(cur.getDate() + 1);
        }

        // Today
        {
            const todayIds = [];
            if (state.inProgressId) todayIds.push(state.inProgressId);
            state.snapshot.ids.forEach(id => { if (!todayIds.includes(id)) todayIds.push(id); });
            // Also merge completed today
            (histByDate[today] || []).forEach(id => { if (!todayIds.includes(id)) todayIds.push(id); });
            days.push({ dateStr: today, type: "today", sessionIds: todayIds, isOff: state.offDays.includes(today) });
        }

        // Future: distribute remaining not-started sessions
        const remaining = [];
        SESSIONS.forEach(s => {
            const st = statusOf(s.global_index);
            if (st === "not-started" && !state.snapshot.ids.includes(s.global_index)) {
                remaining.push(s.global_index);
            }
        });

        let rIdx = 0;
        let futureDate = localDate(today);
        futureDate.setDate(futureDate.getDate() + 1);
        let safetyLimit = 120;

        while (rIdx < remaining.length && safetyLimit-- > 0) {
            const ds = dateToStr(futureDate);
            const isOff = state.offDays.includes(ds);
            if (isOff) {
                days.push({ dateStr: ds, type: "future", sessionIds: [], isOff: true });
            } else {
                const cap = capacity(ds, false);
                const slice = remaining.slice(rIdx, rIdx + cap);
                rIdx += slice.length;
                days.push({ dateStr: ds, type: "future", sessionIds: slice, isOff: false });
            }
            futureDate.setDate(futureDate.getDate() + 1);
        }

        // Render
        days.forEach(day => {
            let labelClass = "past-label";
            let labelText = "";
            let cardClass = "cal-day";

            if (day.type === "today") { labelClass = "today-label"; labelText = "Today"; cardClass += " cal-today"; }
            else if (day.type === "future") { labelClass = "future-label"; labelText = "Upcoming"; cardClass += " cal-future"; }
            if (day.isOff) { labelClass = "off-label"; labelText = "Off Day"; cardClass += " cal-off"; }

            let sessionsHTML = "";
            if (day.isOff) {
                sessionsHTML = '<div class="text-muted text-sm" style="padding:8px 0;">Rest day</div>';
            } else if (day.sessionIds.length === 0) {
                sessionsHTML = '<div class="text-muted text-sm" style="padding:8px 0;">â€”</div>';
            } else {
                day.sessionIds.forEach(id => {
                    const s = findSession(id);
                    if (!s) return;
                    const st = statusOf(id);
                    const icon = st === "completed" ? '<i class="fa-solid fa-circle-check cal-check"></i>' : '<i class="fa-regular fa-circle cal-pending"></i>';
                    sessionsHTML += `<div class="cal-session" onclick="window.APP.openDrawer(${id})" style="cursor:pointer">${icon} <span style="flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${s.title}</span></div>`;
                });
            }

            const clickHandler = day.type === "future" || (day.type === "today")
                ? `onclick="window.APP.toggleOffDay('${day.dateStr}','${day.type}')"`
                : "";

            grid.innerHTML += `<div class="${cardClass}" ${clickHandler}>
                <div class="cal-day-header">
                    <strong>${niceDate(day.dateStr)}</strong>
                    ${labelText ? `<span class="cal-day-label ${labelClass}">${labelText}</span>` : ""}
                </div>
                ${sessionsHTML}
            </div>`;
        });
    }

    /* ===== COURSES ===== */
    function renderCourses() {
        const grid = $("courses-grid");
        // Remove flat grid styling from the main container so we can nest grouped grids
        grid.className = "mt-24";
        const filterEl = $("filter-course");
        const filterText = $("filter-search").value.toLowerCase();

        // Dynamically populate course filter dropdown
        const currentVal = filterEl.value;
        const uniqueCourses = [...new Set(SESSIONS.map(s => s.course))];
        filterEl.innerHTML = '<option value="all">All Learning Tracks</option>';
        uniqueCourses.forEach(c => {
            filterEl.innerHTML += `<option value="${c}"${c === currentVal ? ' selected' : ''}>${c}</option>`;
        });

        const filterCourse = filterEl.value;
        grid.innerHTML = "";

        // Update toggle icon
        const btnToggle = $("btn-toggle-view");
        if (state.courseViewMode === 'list') {
            btnToggle.innerHTML = '<i class="fa-solid fa-border-all"></i>';
        } else {
            btnToggle.innerHTML = '<i class="fa-solid fa-list"></i>';
        }

        // Group sessions by course
        const grouped = {};
        SESSIONS.forEach(s => {
            if (filterCourse !== "all" && s.course !== filterCourse) return;
            if (filterText && !s.title.toLowerCase().includes(filterText) && !s.course.toLowerCase().includes(filterText)) return;
            if (!grouped[s.course]) grouped[s.course] = [];
            grouped[s.course].push(s);
        });

        const viewClass = state.courseViewMode === 'list' ? 'courses-list' : 'courses-grid';

        // Render each group
        for (const [courseName, sessionsList] of Object.entries(grouped)) {
            let html = `<div style="margin-bottom: 40px;">
                <h3 style="margin-bottom: 16px; font-size: 1.25rem; font-weight: 600; color: var(--ink); border-bottom: 1px solid var(--divider-soft); padding-bottom: 8px;">
                    <i class="fa-solid fa-layer-group text-primary" style="margin-right: 8px;"></i>${courseName}
                    <span style="float:right; font-size: 0.9rem; font-weight: 400; color: var(--ink-muted-80); margin-top:4px;">${sessionsList.length} Sessions</span>
                </h3>
                <div class="${viewClass}">`;
                
            sessionsList.forEach(s => {
                const st = statusOf(s.global_index);
                html += `<div class="c-card" onclick="window.APP.openDrawer(${s.global_index})">
                    <img src="${s.thumbnail}" alt="">
                    <div class="c-card-body">
                        <div class="c-card-meta" style="margin-bottom:6px">
                            <span>#${s.session_num}</span>
                            <span>${Math.round(s.duration_minutes)} min</span>
                            ${pillHTML(st)}
                        </div>
                        <div class="c-card-title">${s.title}</div>
                    </div>
                </div>`;
            });
            
            html += `</div></div>`;
            grid.innerHTML += html;
        }

        if (Object.keys(grouped).length === 0) {
            grid.innerHTML = `<div class="text-muted" style="text-align:center; padding: 40px;">No sessions found matching your filters.</div>`;
        }
    }

    /* ===== ANALYTICS ===== */
    function renderAnalytics() {
        const chartEl = $("analytics-chart");
        const labelsEl = $("analytics-chart-labels");
        const highEl = $("analytics-highlights");
        if (!chartEl || !labelsEl || !highEl) return;

        // Build last 14 days history
        const hist = {};
        state.completed.forEach(c => {
            hist[c.date] = (hist[c.date] || 0) + 1;
        });

        const today = localDate(todayStr());
        const days = [];
        let maxCount = 0;
        
        for (let i = 13; i >= 0; i--) {
            const d = new Date(today);
            d.setDate(d.getDate() - i);
            const ds = dateToStr(d);
            const count = hist[ds] || 0;
            if (count > maxCount) maxCount = count;
            // Use just the first letter of the day (S, M, T, W, T, F, S) for a clean 14-day chart
            days.push({ ds, count, name: dayName(ds).charAt(0) });
        }

        chartEl.innerHTML = "";
        labelsEl.innerHTML = "";

        days.forEach(d => {
            const hPct = maxCount === 0 ? 0 : Math.max(5, (d.count / maxCount) * 100);
            const isToday = d.ds === todayStr();
            const color = d.count > 0 ? (isToday ? "var(--accent)" : "var(--primary)") : "var(--divider-soft)";
            
            chartEl.innerHTML += `<div style="flex:1; height:100%; display:flex; flex-direction:column; justify-content:flex-end; align-items:center;">
                <span style="font-size:0.75rem; font-weight:600; color:var(--text-muted); margin-bottom:6px;">${d.count > 0 ? d.count : ""}</span>
                <div style="width:100%; max-width:28px; height:${hPct}%; background:${color}; border-radius:6px 6px 0 0; transition: height 0.5s ease, background 0.3s ease;"></div>
            </div>`;
            
            labelsEl.innerHTML += `<div style="flex:1; overflow:hidden; text-overflow:ellipsis; font-weight:500; color:var(--ink);">${d.name}</div>`;
        });

        // Highlights
        let totalSecs = 0;
        state.completed.forEach(c => {
            const s = findSession(c.id);
            if (s) totalSecs += s.duration_seconds;
        });
        const hrs = (totalSecs / 3600).toFixed(1);
        const streak = calcStreak();
        
        highEl.innerHTML = `
            <div style="background:rgba(255,255,255,0.02); padding:16px; border-radius:8px; border:1px solid var(--border);">
                <div style="color:var(--text-muted); font-size:0.85rem;">Current Streak</div>
                <div style="font-size:1.5rem; color:var(--accent); font-weight:700;">${streak} Days <i class="fa-solid fa-fire"></i></div>
            </div>
            <div style="background:rgba(255,255,255,0.02); padding:16px; border-radius:8px; border:1px solid var(--border);">
                <div style="color:var(--text-muted); font-size:0.85rem;">Total Study Time</div>
                <div style="font-size:1.5rem; color:var(--primary); font-weight:700;">${hrs} Hours <i class="fa-solid fa-clock"></i></div>
            </div>
            <div style="background:rgba(255,255,255,0.02); padding:16px; border-radius:8px; border:1px solid var(--border);">
                <div style="color:var(--text-muted); font-size:0.85rem;">Most Productive Day</div>
                <div style="font-size:1.5rem; color:var(--ink); font-weight:700;">${maxCount} Sessions</div>
            </div>
        `;

        // Deep Work History Log
        const logEl = $("focus-history-log");
        if (logEl) {
            const logs = state.questLog || [];
            if (logs.length === 0) {
                logEl.innerHTML = `<p class="text-muted text-sm" style="padding:12px 0;">No deep focus sessions completed yet. Start your first session to build your log!</p>`;
            } else {
                let html = '<div style="display:flex; flex-direction:column; gap:8px;">';
                [...logs].reverse().forEach(log => {
                    const mins = Math.round(log.duration / 60);
                    const dumpCount = (log.brainDump && log.brainDump.length) || 0;
                    const dumpText = dumpCount > 0 ? `<span style="font-size:0.75rem; color:var(--warning); background:rgba(251,191,36,0.1); padding:2px 6px; border-radius:4px; margin-left:8px;" title="Distractions logged: ${log.brainDump.join(', ')}">${dumpCount} distractions</span>` : '';
                    
                    html += `
                        <div style="display:flex; justify-content:space-between; align-items:center; padding:12px 16px; background:rgba(255,255,255,0.02); border:1px solid var(--border); border-radius:8px;">
                            <div>
                                <span style="font-weight:600; color:var(--ink);">${log.mission}</span>
                                ${dumpText}
                                <div style="font-size:0.8rem; color:var(--text-muted); margin-top:2px;">${log.date}</div>
                            </div>
                            <span style="font-size:0.85rem; font-weight:600; color:var(--primary); font-family:var(--font-mono);">${mins} mins</span>
                        </div>
                    `;
                });
                html += '</div>';
                logEl.innerHTML = html;
            }
        }
    }

    /* ===== SETTINGS (MANAGE COURSES) ===== */
    function renderSettings() {
        const listEl = $("manage-courses-list");
        const binEl = $("recycle-bin-list");
        if (!listEl || !binEl) return;

        listEl.innerHTML = "";
        binEl.innerHTML = "";

        // Custom Courses
        const customNames = Object.keys(state.customCourses || {});
        if (customNames.length === 0) {
            listEl.innerHTML = '<p class="text-muted text-sm">No custom courses added yet.</p>';
        } else {
            customNames.forEach(name => {
                const count = state.customCourses[name].sessions.length;
                listEl.innerHTML += `<div style="display:flex; justify-content:space-between; align-items:center; padding:12px; background:rgba(255,255,255,0.02); border:1px solid var(--border); border-radius:var(--radius-sm);">
                    <div>
                        <div style="font-weight:600;">${name}</div>
                        <div class="text-muted text-sm">${count} sessions</div>
                    </div>
                    <button class="btn-danger" onclick="window.APP.deleteCourse('${name}')"><i class="fa-solid fa-trash"></i></button>
                </div>`;
            });
        }

        // Recycle Bin
        const binNames = Object.keys(state.recycleBin || {});
        if (binNames.length === 0) {
            binEl.innerHTML = '<p class="text-muted text-sm">Recycle bin is empty.</p>';
        } else {
            binNames.forEach(name => {
                const count = state.recycleBin[name].sessions.length;
                binEl.innerHTML += `<div style="display:flex; justify-content:space-between; align-items:center; padding:12px; background:rgba(255,255,255,0.02); border:1px dashed var(--danger); border-radius:var(--radius-sm);">
                    <div>
                        <div style="font-weight:600;">${name}</div>
                        <div class="text-muted text-sm">${count} sessions</div>
                    </div>
                    <div style="display:flex; gap:8px;">
                        <button class="btn-success" onclick="window.APP.restoreCourse('${name}')" title="Restore"><i class="fa-solid fa-trash-can-arrow-up"></i></button>
                        <button class="btn-danger" onclick="window.APP.permanentDeleteCourse('${name}')" title="Permanently Delete"><i class="fa-solid fa-fire"></i></button>
                    </div>
                </div>`;
            });
        }
    }

    // Expose API for inline onclick handlers (must be before course management assignments)
    window.APP = { openDrawer, toggleOffDay };

    // Expose Course Management API
    window.APP.deleteCourse = (name) => {
        if (!confirm(`Are you sure you want to delete "${name}"? You can restore it later from the Recycle Bin.`)) return;
        state.recycleBin[name] = state.customCourses[name];
        delete state.customCourses[name];
        
        // Remove from SESSIONS
        SESSIONS = SESSIONS.filter(s => s.course !== name);
        delete PLAYLISTS[name];
        
        save();
        buildSnapshot(); // ensure it's removed from today's mission
        renderAll();
    };

    window.APP.restoreCourse = (name) => {
        state.customCourses[name] = state.recycleBin[name];
        delete state.recycleBin[name];
        
        // Re-inject to SESSIONS
        SESSIONS = SESSIONS.concat(state.customCourses[name].sessions);
        SESSIONS.sort((a, b) => a.global_index - b.global_index);
        
        if (state.customCourses[name].playlistUrl) {
            PLAYLISTS[name] = state.customCourses[name].playlistUrl;
        }
        
        save();
        buildSnapshot();
        renderAll();
    };

    window.APP.permanentDeleteCourse = (name) => {
        if (!confirm(`WARNING: Permanently delete "${name}"? This cannot be undone.`)) return;
        delete state.recycleBin[name];
        save();
        renderSettings();
    };

    /* ===== DRAWER ===== */
    function openDrawer(id) {
        const s = findSession(id);
        if (!s) return;

        $("drawer-title").textContent = `${s.course} â€” Session ${s.session_num}`;
        $("drawer-thumbnail").src = s.thumbnail;
        $("drawer-video-link").href = s.video_url;
        $("drawer-course").textContent = s.course;
        $("drawer-duration").textContent = s.duration_text;

        // Status pill
        const st = statusOf(id);
        $("drawer-status-pill").innerHTML = pillHTML(st).replace(/<\/?span[^>]*>/g, "");
        $("drawer-status-pill").className = "pill " + (st === "completed" ? "pill-done" : st === "in-progress" ? "pill-ip" : "pill-ns");
        $("drawer-status-pill").textContent = st === "completed" ? "DONE" : st === "in-progress" ? "IN PROGRESS" : "NOT STARTED";

        // Buttons
        const btnS = $("drawer-btn-start");
        const btnC = $("drawer-btn-complete");
        btnS.setAttribute("data-id", id);
        btnC.setAttribute("data-id", id);

        if (st === "not-started") {
            btnS.innerHTML = '<i class="fa-solid fa-play"></i> Start Session';
            btnS.className = "btn-primary";
            btnC.style.display = "";
            btnC.innerHTML = '<i class="fa-solid fa-check"></i> Mark Complete';
            btnC.className = "btn-success";
        } else if (st === "in-progress") {
            btnS.innerHTML = '<i class="fa-solid fa-rotate-left"></i> Undo Start';
            btnS.className = "btn-outline";
            btnC.style.display = "";
            btnC.innerHTML = '<i class="fa-solid fa-check"></i> Mark Complete';
            btnC.className = "btn-success";
        } else {
            btnS.innerHTML = '<i class="fa-solid fa-rotate-left"></i> Restart';
            btnS.className = "btn-outline";
            btnC.style.display = "";
            btnC.innerHTML = '<i class="fa-solid fa-xmark"></i> Undo Complete';
            btnC.className = "btn-danger";
        }

        // Topics
        const topicsEl = $("drawer-topics");
        topicsEl.innerHTML = "";
        if (s.topics && s.topics.length) {
            s.topics.forEach(t => { topicsEl.innerHTML += `<li><i class="fa-solid fa-check-circle"></i> ${t}</li>`; });
        } else {
            topicsEl.innerHTML = '<li class="text-muted">No topics listed for this session.</li>';
        }

        // Chapters
        const chapEl = $("drawer-chapters");
        chapEl.innerHTML = "";
        if (s.chapters && s.chapters.length) {
            s.chapters.forEach(ch => {
                const sec = tsToSec(ch.timestamp);
                const url = s.video_url + (s.video_url.includes("?") ? "&" : "?") + "t=" + sec + "s";
                chapEl.innerHTML += `<a href="${url}" target="_blank" class="ch-link"><span class="ch-time">${ch.timestamp}</span><span>${ch.title}</span></a>`;
            });
        } else {
            chapEl.innerHTML = '<p class="text-muted">No chapters available.</p>';
        }

        // Notes
        const n = state.notes[id] || { text: "", w: false, c: false, g: false };
        $("drawer-notes-input").value = n.text;
        $("chk-watched").checked = n.w;
        $("chk-coded").checked = n.c;
        $("chk-github").checked = n.g;
        $("notes-saved-indicator").classList.remove("visible");

        // Reset tabs
        document.querySelectorAll(".dtab").forEach(t => t.classList.remove("active"));
        document.querySelector('.dtab[data-tab="tab-topics"]').classList.add("active");
        $("tab-topics").classList.remove("panel-hidden");
        $("tab-notes").classList.add("panel-hidden");

        // Show
        $("session-drawer").classList.remove("drawer-closed");
        $("drawer-backdrop").classList.remove("drawer-closed");
    }

    function closeDrawer() {
        $("session-drawer").classList.add("drawer-closed");
        $("drawer-backdrop").classList.add("drawer-closed");
    }

    /* ===== TOGGLE OFF DAY ===== */
    function toggleOffDay(dateStr, type) {
        if (type === "past") { alert("Cannot modify past days."); return; }

        // Can't toggle if completed sessions exist on that date
        if (state.completed.some(c => c.date === dateStr)) {
            alert("You already completed sessions on this day. Cannot mark as off.");
            return;
        }

        if (state.offDays.includes(dateStr)) {
            state.offDays = state.offDays.filter(d => d !== dateStr);
        } else {
            state.offDays.push(dateStr);
        }

        // If toggling today, rebuild snapshot
        if (dateStr === todayStr()) {
            buildSnapshot();
        }

        save();
        renderAll();
    }

    /* ===== WIRE UP EVENTS ===== */
    function setupEvents() {
        // "Today's Quest" button â€” scroll to quest panel + highlight
        const btnShowToday = $("btn-show-today");
        if (btnShowToday) {
            btnShowToday.addEventListener("click", () => {
                // Switch to dashboard view
                document.querySelectorAll(".nav-link").forEach(l => l.classList.remove("active"));
                const dashLink = document.querySelector('.nav-link[data-view="dashboard"]');
                if (dashLink) dashLink.classList.add("active");
                document.querySelectorAll(".view").forEach(v => v.classList.add("view-hidden"));
                const dashView = $("view-dashboard");
                if (dashView) dashView.classList.remove("view-hidden");
                $("page-title").textContent = "Quest Board";

                // Scroll to the quest panel and highlight it
                const questPanel = $("dash-today-list");
                if (questPanel && questPanel.parentElement) {
                    const card = questPanel.closest(".card");
                    if (card) {
                        card.scrollIntoView({ behavior: "smooth", block: "center" });
                        card.classList.remove("quest-highlight");
                        void card.offsetWidth; // force reflow
                        card.classList.add("quest-highlight");
                        setTimeout(() => card.classList.remove("quest-highlight"), 1200);
                    }
                }
            });
        }

        // Overtime (Pull next session)
        $("btn-pull-next").addEventListener("click", () => {
            const nextIdx = SESSIONS.findIndex(s => statusOf(s.global_index) === "not-started" && !state.snapshot.ids.includes(s.global_index));
            if (nextIdx !== -1) {
                const nextSession = SESSIONS[nextIdx];
                state.snapshot.ids.push(nextSession.global_index);
                save();
                renderAll();
            } else {
                alert("Wow! You have literally completed every single session in the course!");
            }
        });

        // Nav
        document.querySelectorAll(".nav-link").forEach(link => {
            link.addEventListener("click", e => {
                e.preventDefault();
                document.querySelectorAll(".nav-link").forEach(l => l.classList.remove("active"));
                link.classList.add("active");
                const view = link.getAttribute("data-view");
                document.querySelectorAll(".view").forEach(v => v.classList.add("view-hidden"));
                $("view-" + view).classList.remove("view-hidden");
                $("page-title").textContent = view.charAt(0).toUpperCase() + view.slice(1);
            });
        });

        // View Toggle (List vs Grid)
        if (!state.courseViewMode) state.courseViewMode = 'grid'; // default
        $("btn-toggle-view").addEventListener("click", () => {
            state.courseViewMode = state.courseViewMode === 'grid' ? 'list' : 'grid';
            save();
            renderCourses();
        });

        // Drawer close
        $("close-drawer").addEventListener("click", closeDrawer);
        $("drawer-backdrop").addEventListener("click", closeDrawer);
        
        const btnDrawerAmbient = $("btn-drawer-ambient");
        if (btnDrawerAmbient) {
            btnDrawerAmbient.addEventListener("click", () => {
                const idEl = $("drawer-btn-start");
                if (!idEl) return;
                const id = parseInt(idEl.getAttribute("data-id"));
                const s = findSession(id);
                closeDrawer();
                if (s) {
                    if (window.APP && window.APP.startAmbientFlow) window.APP.startAmbientFlow(s.title);
                } else {
                    if (window.APP && window.APP.startAmbientFlow) window.APP.startAmbientFlow();
                }
            });
        }

        // Drawer tabs
        document.querySelectorAll(".dtab").forEach(tab => {
            tab.addEventListener("click", () => {
                document.querySelectorAll(".dtab").forEach(t => t.classList.remove("active"));
                tab.classList.add("active");
                document.querySelectorAll(".dtab-panel").forEach(p => p.classList.add("panel-hidden"));
                $(tab.getAttribute("data-tab")).classList.remove("panel-hidden");
            });
        });

        // Drawer start button
        $("drawer-btn-start").addEventListener("click", () => {
            const id = parseInt($("drawer-btn-start").getAttribute("data-id"));
            const st = statusOf(id);
            if (st === "in-progress") {
                markNotStarted(id);
            } else {
                markInProgress(id);
            }
            renderAll();
            openDrawer(id);
        });

        // Drawer complete button
        // IMPORTANT: Do NOT call buildSnapshot() here!
        // The daily snapshot is LOCKED once generated for the day.
        // Completing a session just checks it off in the locked list.
        // This prevents the "Endless Refill Loop" where completing
        // a session would feed you new sessions infinitely.
        $("drawer-btn-complete").addEventListener("click", () => {
            const id = parseInt($("drawer-btn-complete").getAttribute("data-id"));
            const st = statusOf(id);
            if (st === "completed") {
                markNotStarted(id);
            } else {
                markComplete(id);
            }
            renderAll();
            openDrawer(id);
        });

        // Notes autosave
        const saveNotes = () => {
            const id = parseInt($("drawer-btn-start").getAttribute("data-id"));
            if (!id) return;
            state.notes[id] = {
                text: $("drawer-notes-input").value,
                w: $("chk-watched").checked,
                c: $("chk-coded").checked,
                g: $("chk-github").checked
            };
            save();
            const indicator = $("notes-saved-indicator");
            indicator.classList.add("visible");
            setTimeout(() => indicator.classList.remove("visible"), 2000);
        };
        $("drawer-notes-input").addEventListener("input", saveNotes);
        $("chk-watched").addEventListener("change", saveNotes);
        $("chk-coded").addEventListener("change", saveNotes);
        $("chk-github").addEventListener("change", saveNotes);

        // Filter
        $("filter-course").addEventListener("change", renderCourses);
        $("filter-search").addEventListener("input", renderCourses);

        // Export
        $("btn-export").addEventListener("click", () => {
            const dataStr = "data:text/json;charset=utf-8," + encodeURIComponent(JSON.stringify(state));
            const node = document.createElement('a');
            node.setAttribute("href", dataStr);
            node.setAttribute("download", `study_tracker_backup_${todayStr()}.json`);
            document.body.appendChild(node);
            node.click();
            node.remove();
        });

        // Import
        $("file-import").addEventListener("change", e => {
            const file = e.target.files[0];
            if (!file) return;
            const reader = new FileReader();
            reader.onload = ev => {
                try {
                    const parsed = JSON.parse(ev.target.result);
                    state = { ...state, ...parsed };
                    save();
                    alert("Backup restored!");
                    engine();
                } catch (err) {
                    alert("Invalid backup file.");
                }
            };
            reader.readAsText(file);
        });

        // Reset
        $("btn-reset").addEventListener("click", () => {
            if (confirm("Are you absolutely sure? This erases ALL progress permanently!")) {
                localStorage.removeItem(STORAGE_KEY);
                location.reload();
            }
        });

        // Midnight check â€” when user refocuses the tab
        document.addEventListener("visibilitychange", () => {
            if (!document.hidden && state.startDate) {
                if (state.snapshot.date !== todayStr()) {
                    buildSnapshot();
                    renderAll();
                }
            }
        });

        // Ambient Flow Events are now handled by _wireAmbientButtons()

        // Side Quest Modal
        const btnSideQuest = $("btn-side-quest");
        if (btnSideQuest) {
            btnSideQuest.addEventListener("click", () => {
                $("side-quest-modal").style.opacity = '1';
                $("side-quest-modal").style.pointerEvents = 'all';
                $("side-quest-input").focus();
            });
        }
        const btnSqCancel = $("btn-sq-cancel");
        if (btnSqCancel) {
            btnSqCancel.addEventListener("click", () => {
                $("side-quest-modal").style.opacity = '0';
                $("side-quest-modal").style.pointerEvents = 'none';
            });
        }
        const btnSqStart = $("btn-sq-start");
        if (btnSqStart) {
            btnSqStart.addEventListener("click", () => {
                const mission = $("side-quest-input").value.trim() || "Deep Work";
                $("side-quest-modal").style.opacity = '0';
                $("side-quest-modal").style.pointerEvents = 'none';
                $("side-quest-input").value = "";
                if (window.APP && window.APP.startAmbientFlow) window.APP.startAmbientFlow(mission);
            });
        }
        
        // Enter key to start Side Quest
        const sqInput = $("side-quest-input");
        if (sqInput) {
            sqInput.addEventListener("keydown", (e) => {
                if (e.key === "Enter") {
                    e.preventDefault();
                    $("btn-sq-start").click();
                }
            });
        }
        
        // Duration picker buttons
        const durBtns = document.querySelectorAll(".sq-duration-btn");
        durBtns.forEach(btn => {
            btn.addEventListener("click", () => {
                durBtns.forEach(b => {
                    b.classList.remove("active");
                    b.style.background = "transparent";
                    b.style.color = "rgba(255,255,255,0.5)";
                });
                btn.classList.add("active");
                btn.style.background = "rgba(255,255,255,0.1)";
                btn.style.color = "white";
                selectedDuration = parseInt(btn.getAttribute("data-dur"));
            });
        });
        
        // Global keyboard shortcuts
        document.addEventListener("keydown", (e) => {
            // Escape to close modals
            if (e.key === "Escape") {
                const sqModal = $("side-quest-modal");
                if (sqModal && sqModal.style.opacity === '1') {
                    sqModal.style.opacity = '0';
                    sqModal.style.pointerEvents = 'none';
                }
            }
        });
        
        // Brain Dump is now handled by _wireAmbientButtons()
        // Audio station and play/pause toggles are now handled by _wireAmbientButtons()

        const btnLofiEquip = $("btn-loot-equip");
        if (btnLofiEquip) {
            btnLofiEquip.addEventListener("click", () => {
                $("loot-drop-modal").classList.remove("active");
                if (typeof renderAll === 'function') renderAll();
            });
        }

        // ===== YOUTUBE API SETUP =====
        const keyInput = $("yt-api-key");
        
        // API Key is loaded from state, or user must enter it manually.
        if (state.ytApiKey) {
            keyInput.value = state.ytApiKey;
            $("api-key-status").textContent = "âœ… API Key is saved.";
        }
        
        $("btn-save-api-key").addEventListener("click", () => {
            const val = keyInput.value.trim();
            if (val) {
                state.ytApiKey = val;
                save();
                $("api-key-status").textContent = "âœ… API Key saved successfully!";
            } else {
                state.ytApiKey = null;
                save();
                $("api-key-status").textContent = "API Key removed.";
            }
        });

        // ===== 1-CLICK COURSE IMPORT (NATIVE API) =====
        let pendingNewSessions = []; // temp buffer before confirm

        $("btn-fetch-playlist").addEventListener("click", async () => {
            if (!state.ytApiKey) {
                alert("Please enter your YouTube API Key above first!");
                $("yt-api-key").focus();
                return;
            }

            const url = $("new-course-playlist").value.trim();
            if (!url) {
                alert("Please paste a YouTube Playlist URL.");
                return;
            }

            // Extract Playlist ID
            const match = url.match(/[?&]list=([^&]+)/);
            if (!match) {
                alert("Invalid URL. Must contain ?list=...");
                return;
            }
            const playlistId = match[1];

            $("add-course-status").textContent = "Fetching playlist details from YouTube...";
            $("btn-fetch-playlist").disabled = true;

            try {
                // 1. Get playlist details (Title & Channel)
                const plRes = await fetch(`https://www.googleapis.com/youtube/v3/playlists?part=snippet&id=${playlistId}&key=${state.ytApiKey}`);
                if (!plRes.ok) throw new Error("API Error: " + (await plRes.text()));
                const plData = await plRes.json();
                
                if (!plData.items || plData.items.length === 0) {
                    throw new Error("Playlist not found or is private.");
                }

                const playlistTitle = plData.items[0].snippet.title;
                const channelName = plData.items[0].snippet.channelTitle;

                // 2. Get all videos in playlist
                $("add-course-status").textContent = `Fetching videos for "${playlistTitle}"...`;
                let videoItems = [];
                let pageToken = "";
                
                do {
                    const vRes = await fetch(`https://www.googleapis.com/youtube/v3/playlistItems?part=snippet,contentDetails&maxResults=50&playlistId=${playlistId}&key=${state.ytApiKey}${pageToken ? "&pageToken=" + pageToken : ""}`);
                    if (!vRes.ok) throw new Error("Failed to fetch videos.");
                    const vData = await vRes.json();
                    videoItems = videoItems.concat(vData.items);
                    pageToken = vData.nextPageToken;
                } while (pageToken);

                if (videoItems.length === 0) throw new Error("Playlist is empty.");

                // 3. Get durations for all videos (max 50 per request)
                $("add-course-status").textContent = `Fetching durations for ${videoItems.length} videos...`;
                const videoIds = videoItems.map(item => item.contentDetails.videoId);
                const durationsMap = {};
                
                for (let i = 0; i < videoIds.length; i += 50) {
                    const chunk = videoIds.slice(i, i + 50).join(",");
                    const dRes = await fetch(`https://www.googleapis.com/youtube/v3/videos?part=contentDetails,statistics&id=${chunk}&key=${state.ytApiKey}`);
                    if (!dRes.ok) throw new Error("Failed to fetch video details.");
                    const dData = await dRes.json();
                    dData.items.forEach(v => {
                        durationsMap[v.id] = {
                            duration: v.contentDetails.duration,
                            views: v.statistics.viewCount || 0,
                            likes: v.statistics.likeCount || 0,
                            comments: v.statistics.commentCount || 0
                        };
                    });
                }

                // Helper to parse ISO 8601 duration (e.g. PT1H2M10S) to minutes
                const parseDuration = (iso) => {
                    const match = iso.match(/PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?/);
                    if (!match) return 0;
                    const h = parseInt(match[1]) || 0;
                    const m = parseInt(match[2]) || 0;
                    const s = parseInt(match[3]) || 0;
                    return h * 60 + m + (s / 60);
                };

                // 4. Build sessions
                pendingNewSessions = videoItems.map((item, idx) => {
                    const vid = item.contentDetails.videoId;
                    const stats = durationsMap[vid] || { duration: "PT0M0S", views: 0, likes: 0, comments: 0 };
                    const durationMins = parseDuration(stats.duration);
                    
                    // Best thumbnail
                    const thumbs = item.snippet.thumbnails || {};
                    const thumbUrl = thumbs.maxres?.url || thumbs.high?.url || thumbs.medium?.url || thumbs.default?.url || "";

                    return {
                        title: item.snippet.title,
                        thumbnail: thumbUrl,
                        channel: item.snippet.videoOwnerChannelTitle || channelName,
                        views: parseInt(stats.views),
                        likes: parseInt(stats.likes),
                        comments: parseInt(stats.comments),
                        duration_seconds: Math.round(durationMins * 60),
                        duration_minutes: durationMins,
                        duration_timestamp: "",
                        duration_text: `${Math.round(durationMins)} min`,
                        uploaded: item.snippet.publishedAt,
                        video_url: `https://www.youtube.com/watch?v=${vid}`,
                        tags: [], tags_desc: [],
                        description: item.snippet.description || "",
                        topics: [], chapters: [],
                        course: playlistTitle,
                        session_num: 0,
                        global_index: 0
                    };
                });

                // Set course name input to the playlist title
                $("new-course-name").value = playlistTitle;

                // Show preview
                const totalMin = pendingNewSessions.reduce((s, p) => s + p.duration_minutes, 0);
                const totalHrs = (totalMin / 60).toFixed(1);
                $("preview-title").textContent = `${pendingNewSessions.length} sessions detected`;
                $("preview-stats").textContent = `Total duration: ${totalHrs} hours | Will be appended to study plan.`;

                let listHTML = "";
                pendingNewSessions.forEach((s, i) => {
                    listHTML += `<div style="display:flex;gap:10px;align-items:center;padding:6px 0;border-bottom:1px solid var(--border)">
                        <img src="${s.thumbnail}" style="width:60px;height:34px;border-radius:4px;object-fit:cover">
                        <div style="flex:1;overflow:hidden">
                            <div style="font-size:0.85rem;font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">#${i + 1} ${s.title}</div>
                            <div style="font-size:0.75rem;color:var(--text2)">${Math.round(s.duration_minutes)} min</div>
                        </div>
                    </div>`;
                });
                $("preview-list").innerHTML = listHTML;
                $("add-course-preview").style.display = "block";
                $("add-course-status").textContent = `âœ… API Fetch successful! Review and confirm.`;

            } catch (err) {
                console.error(err);
                $("add-course-status").textContent = "âŒ Error: " + err.message;
            } finally {
                $("btn-fetch-playlist").disabled = false;
            }
        });

        $("btn-confirm-add-course").addEventListener("click", () => {
            if (pendingNewSessions.length === 0) return;

            let courseName = $("new-course-name").value.trim();
            if (!courseName) courseName = pendingNewSessions[0].course; // fallback
            
            // Update course name on sessions just in case the user edited it
            pendingNewSessions.forEach(s => s.course = courseName);

            // Check for duplicate course name
            if (SESSIONS.some(s => s.course === courseName)) {
                alert("A course with this name already exists! Please edit the name.");
                $("new-course-name").focus();
                return;
            }

            const playlistUrl = $("new-course-playlist").value.trim();

            // Assign global_index continuing from current max
            const maxIdx = SESSIONS.length > 0 ? Math.max(...SESSIONS.map(s => s.global_index)) : 0;
            pendingNewSessions.forEach((s, i) => {
                s.global_index = maxIdx + i + 1;
                s.session_num = i + 1;
            });

            // Add to SESSIONS array
            SESSIONS = SESSIONS.concat(pendingNewSessions);

            // Store custom course in state so it persists across reloads
            if (!state.customCourses) state.customCourses = {};
            state.customCourses[courseName] = {
                sessions: pendingNewSessions,
                playlistUrl: playlistUrl || null
            };

            // Add playlist URL
            if (playlistUrl) {
                PLAYLISTS[courseName] = playlistUrl;
            }

            save();

            // Reset form
            $("new-course-name").value = "";
            $("new-course-playlist").value = "";
            $("add-course-preview").style.display = "none";
            $("add-course-status").textContent = `âœ… "${courseName}" added! ${pendingNewSessions.length} sessions appended to study plan.`;
            pendingNewSessions = [];

            // Rebuild snapshot (to pick up new sessions if today's plan is empty)
            buildSnapshot();
            renderAll();
        });
    }

    /* ===== TXT FILE PARSER ===== */
    // Parses the exact format from export-youtube-playlist.vercel.app
    function parseTxtExport(text, courseName) {
        const sessions = [];
        // Split by the separator lines (rows of ####)
        const blocks = text.split(/#{10,}\s*\n#{10,}/);

        for (const block of blocks) {
            const trimmed = block.trim();
            if (!trimmed) continue;

            const get = (key) => {
                const m = trimmed.match(new RegExp("^" + key.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + ":\\s*(.*)$", "m"));
                return m ? m[1].trim() : "";
            };

            const title = get("Title");
            if (!title) continue;

            const thumbnail = get("Thumbnail url");
            const views = parseInt(get("Views")) || 0;
            const likes = parseInt(get("Likes")) || 0;
            const comments = parseInt(get("Comments")) || 0;
            const durationSeconds = parseInt(get("Duration in seconds")) || 0;
            const durationMinutes = parseFloat(get("Duration in minutes")) || 0;
            const durationTimestamp = get("Duration in timestamp");
            const durationText = get("Duration");
            const uploaded = get("Uploaded Time");
            const videoUrl = get("Video url");
            const channel = get("Channel name");

            // Parse description â€” grab text between "Description:" and the Udemy block or hashtags
            let description = "";
            const descMatch = trimmed.match(/^Description:\s*([\s\S]*?)(?=\n#{5,}|\n#[A-Z]|$)/m);
            if (descMatch) {
                description = descMatch[1].trim();
                // Remove Udemy promotions block
                const udemyIdx = description.indexOf("Udemy Courses");
                if (udemyIdx >= 0) {
                    const hashBefore = description.lastIndexOf("###", udemyIdx);
                    description = description.substring(0, hashBefore >= 0 ? hashBefore : udemyIdx).trim();
                }
            }

            // Extract topics
            const topics = [];
            const topicsMatch = description.match(/Topics\s*(?:Covered)?[:\s\-]*\n[\-=]*\s*\n?([\s\S]*?)(?=\n\n|\n@|$)/i);
            if (topicsMatch) {
                topicsMatch[1].split("\n").forEach(line => {
                    const clean = line.replace(/^\d+[\).\-\s]+/, "").trim();
                    if (clean) topics.push(clean);
                });
            }

            // Extract chapters (timestamps)
            const chapters = [];
            const tsMatches = description.matchAll(/(?:@|^|\s)(\d{1,2}:\d{2}(?::\d{2})?)\s+(.*?)$/gm);
            for (const m of tsMatches) {
                const label = m[2].trim();
                if (label && !label.startsWith("http")) {
                    chapters.push({ timestamp: m[1], title: label });
                }
            }

            sessions.push({
                title, thumbnail, channel, views, likes, comments,
                duration_seconds: durationSeconds,
                duration_minutes: durationMinutes,
                duration_timestamp: durationTimestamp,
                duration_text: durationText || `${Math.round(durationMinutes)} min`,
                uploaded, video_url: videoUrl,
                tags: [], tags_desc: [],
                description, topics, chapters,
                course: courseName,
                session_num: 0,  // assigned on confirm
                global_index: 0  // assigned on confirm
            });
        }

        return sessions;
    }


    /* ===== AMBIENT FLOW — FRESH REWRITE ===== */
    (function () {
        // --- State ---
        var _timer       = null;
        var _timeLeft    = 1500;
        var _paused      = false;
        var _audio       = null;
        var _audioOn     = false;
        var _mission     = "Deep Work";
        var _brainDump   = [];
        var _duration    = 1500;

        var STATIONS = [
            { key: "lofi",   url: "https://streams.ilovemusic.de/iloveradio17.mp3", label: "Lofi Study", color: "#34d399", icon: "fa-book-open"     },
            { key: "synth",  url: "https://radio.plaza.one/mp3",                    label: "Synth Work", color: "#22d3ee", icon: "fa-brain"         },
            { key: "drone",  url: "https://ice1.somafm.com/deepspaceone-128-mp3",   label: "Interstellar", color: "#818cf8", icon: "fa-meteor"        },
            { key: "rain",   url: "https://actions.google.com/sounds/v1/weather/rain_on_roof.ogg", label: "Deep Rain", color: "#a78bfa", icon: "fa-cloud-rain" }
        ];
        var _stationIdx = 0;

        // --- Helpers ---
        function el(id) { return document.getElementById(id); }

        function fmtTime(sec) {
            var m = Math.floor(sec / 60).toString().padStart(2, "0");
            var s = (sec % 60).toString().padStart(2, "0");
            return m + ":" + s;
        }

        function tickDisplay() {
            var d = el("ambient-timer-display");
            if (d) d.textContent = fmtTime(_timeLeft);
        }

        // --- Audio ---
        function audioPlay() {
            if (!_audio) {
                _audio = new Audio();
                _audio.loop = true;
                _audio.volume = 0.7;
            }
            var url = STATIONS[_stationIdx].url;
            if (_audio.src !== url) {
                _audio.src = url;
                _audio.load();
            }
            _audio.play().catch(function(e) {
                console.warn("Audio play blocked:", e.message);
            });
            _audioOn = true;
            var btn = el("btn-deck-playpause");
            if (btn) btn.innerHTML = '<i class="fa-solid fa-pause"></i>';
        }

        function audioPause() {
            if (_audio) _audio.pause();
            _audioOn = false;
            var btn = el("btn-deck-playpause");
            if (btn) btn.innerHTML = '<i class="fa-solid fa-play"></i>';
        }

        function audioStop() {
            if (_audio) { _audio.pause(); _audio.src = ""; }
            _audioOn = false;
        }

        function updateCanvasBackground() {
            var currentId = STATIONS[_stationIdx].key;
            if (window.APP && window.APP.setVibe) {
                window.APP.setVibe(currentId);
            }
        }

        function nextStation() {
            _stationIdx = (_stationIdx + 1) % STATIONS.length;
            var s = STATIONS[_stationIdx];
            var stBtn = el("btn-audio-station");
            if (stBtn) stBtn.innerHTML = '<i class="fa-solid ' + s.icon + '" style="color:' + s.color + '"></i> ' + s.label;
            
            updateCanvasBackground();
            
            if (_audioOn) {
                audioStop();
                audioPlay();
            }
        }

        // --- Timer ---
        function startTick() {
            if (_timer) clearInterval(_timer);
            _timer = setInterval(function () {
                if (_paused) return;
                _timeLeft--;
                tickDisplay();
                if (_timeLeft <= 0) {
                    clearInterval(_timer);
                    _timer = null;
                    onComplete();
                }
            }, 1000);
        }

        function onComplete() {
            end(true);
        }

        // --- Public: start ---
        function start(missionName) {
            _mission    = (typeof missionName === "string" && missionName.trim()) ? missionName.trim() : "Deep Work";
            _timeLeft   = _duration;
            _paused     = false;
            _brainDump  = [];
            window.APP.ambientPaused = false;

            var overlay = el("ambient-flow-overlay");
            if (!overlay) { console.error("Overlay element #ambient-flow-overlay not found"); return; }

            // Set text
            var titleEl = el("ambient-mission-title");
            if (titleEl) titleEl.textContent = _mission;
            var pauseBtn = el("btn-ambient-pause");
            if (pauseBtn) pauseBtn.textContent = "Pause Timer";
            var dumpIn = el("brain-dump-input");
            if (dumpIn) dumpIn.value = "";

            // Show overlay
            overlay.classList.add("active");
            
            // Initialize video background
            updateCanvasBackground();

            // Update display immediately
            tickDisplay();

            // Start audio
            audioPlay();

            // Start countdown
            startTick();
        }

        // --- Public: end ---
        function end(completed) {
            if (_timer) { clearInterval(_timer); _timer = null; }
            audioStop();
            var overlay = el("ambient-flow-overlay");
            if (overlay) overlay.classList.remove("active");
            if (completed) {
                playChime();
                startConfetti();
                addXP(200); // Base session XP
                
                // Log completed quest to state
                if (!state.questLog) state.questLog = [];
                state.questLog.push({
                    mission: _mission,
                    duration: _duration,
                    date: todayStr(),
                    brainDump: [..._brainDump]
                });
                save();
                
                setTimeout(triggerLootDrop, 1500);
            }
        }

        function triggerLootDrop() {
            var bdReview = el("brain-dump-review");
            var bdList = el("brain-dump-list");
            if (bdReview && bdList) {
                if (_brainDump.length > 0) {
                    bdList.innerHTML = _brainDump.map(function(t) {
                        return '<li><i class="fa-solid fa-angle-right" style="color:var(--primary); margin-right:8px;"></i> ' + t + '</li>';
                    }).join('');
                    bdReview.style.display = "block";
                } else {
                    bdReview.style.display = "none";
                }
            }
            
            var modal = el("loot-drop-modal");
            if (modal) modal.classList.add("active");
        }

        // --- Wire up buttons (called after DOM ready) ---
        function wireButtons() {
            // Pause / Resume
            var pauseBtn = el("btn-ambient-pause");
            if (pauseBtn) {
                pauseBtn.addEventListener("click", function () {
                    _paused = !_paused;
                    window.APP.ambientPaused = _paused;
                    pauseBtn.textContent = _paused ? "Resume Timer" : "Pause Timer";
                    if (_paused) audioPause(); else audioPlay();
                });
            }

            // End session
            var endBtn = el("btn-ambient-end");
            if (endBtn) {
                endBtn.addEventListener("click", function () {
                    if (confirm("End session early? You won't earn focus rewards.")) {
                        end(false);
                    }
                });
            }

            // Play / Pause audio toggle
            var deckBtn = el("btn-deck-playpause");
            if (deckBtn) {
                deckBtn.addEventListener("click", function () {
                    if (_audioOn) audioPause(); else audioPlay();
                });
            }

            // Station switcher
            var stBtn = el("btn-audio-station");
            if (stBtn) {
                stBtn.addEventListener("click", function () {
                    nextStation();
                });
            }

            // Duration picker
            var durBtns = document.querySelectorAll(".sq-duration-btn");
            durBtns.forEach(function (btn) {
                btn.addEventListener("click", function () {
                    durBtns.forEach(function (b) {
                        b.classList.remove("active");
                        b.style.background = "transparent";
                        b.style.color = "rgba(255,255,255,0.5)";
                    });
                    btn.classList.add("active");
                    btn.style.background = "rgba(255,255,255,0.1)";
                    btn.style.color = "white";
                    _duration = parseInt(btn.getAttribute("data-dur"), 10) || 1500;
                });
            });

            // Brain dump
            var dumpIn = el("brain-dump-input");
            if (dumpIn) {
                dumpIn.addEventListener("keydown", function (e) {
                    if (e.key === "Enter" && dumpIn.value.trim()) {
                        _brainDump.push(dumpIn.value.trim());
                        dumpIn.value = "";
                        
                        // Visual feedback
                        var oldPlaceholder = dumpIn.placeholder;
                        dumpIn.placeholder = "Thought captured!";
                        setTimeout(function() {
                            dumpIn.placeholder = oldPlaceholder;
                        }, 1500);
                    }
                });
            }

            // Space bar shortcut
            document.addEventListener("keydown", function (e) {
                if (e.code === "Space") {
                    var overlay = el("ambient-flow-overlay");
                    if (overlay && overlay.classList.contains("active")) {
                        if (e.target.tagName !== "INPUT" && e.target.tagName !== "TEXTAREA") {
                            e.preventDefault();
                            if (pauseBtn) pauseBtn.click();
                        }
                    }
                }
            });
        }

        // Expose to window.APP
        window.APP.startAmbientFlow = start;
        window.APP.endAmbientFlow   = end;
        window.APP.ambientPaused    = false;
        window.APP._wireAmbientButtons = wireButtons;

    })();

    function applyTheme(themeId) {
        document.body.className = "";
        if (themeId && themeId !== "default") {
            document.body.classList.add("theme-" + themeId);
        }
    }
    /* ===== INIT ===== */
    function init() {
        if (typeof SESSIONS_DATA === "undefined") {
            document.body.innerHTML = '<div style="padding:40px;color:#ef4444;font-size:1.2rem;">Error: sessions_data.js failed to load. Make sure the file exists next to index.html.</div>';
            return;
        }

        // Flatten sessions in course order
        COURSE_ORDER.forEach(course => {
            if (SESSIONS_DATA[course]) {
                SESSIONS = SESSIONS.concat(SESSIONS_DATA[course]);
            }
        });
        SESSIONS.sort((a, b) => a.global_index - b.global_index);

        load();

        // Restore custom courses from state
        if (state.customCourses) {
            for (const [name, data] of Object.entries(state.customCourses)) {
                SESSIONS = SESSIONS.concat(data.sessions);
                if (data.playlistUrl) PLAYLISTS[name] = data.playlistUrl;
            }
            SESSIONS.sort((a, b) => a.global_index - b.global_index);
        }

        // Apply user's current theme
        applyTheme(state.currentTheme || "default");

        setupEvents();
        // Wire ambient flow buttons after DOM is ready
        if (window.APP && window.APP._wireAmbientButtons) {
            window.APP._wireAmbientButtons();
        }
        engine();
    }

    // window.APP already created above course management section

    // Boot
    if (document.readyState === "loading") {
        document.addEventListener("DOMContentLoaded", init);
    } else {
        init();
    }
})();

